import "./instrument.mjs";
import Groq from "groq-sdk";
import { Sentry, sentryRelease, transportStats } from "./instrument.mjs";
import { assessPrompt, redactPii } from "../packages/core-tools/safety-pii-guard.mjs";
import { AGENT_NAME, executeTool, recordToolFailure, sanitizeToolTelemetry } from "./tools.mjs";
import { usageOfGemini, usageOfGroq } from "./usage.mjs";
import { SCENARIOS } from "./harness.mjs";

const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
// Free-tier friendly pacing between Gemini calls, plus exponential backoff on HTTP 429.
const GEMINI_MIN_GAP_MS = Number(process.env.GEMINI_MIN_GAP_MS || 4500);
const GEMINI_MAX_RETRIES = Number(process.env.GEMINI_MAX_RETRIES || 5);
const GEMINI_BACKOFF_BASE_MS = Number(process.env.GEMINI_BACKOFF_BASE_MS || 4000);
let lastGeminiCallAt = 0;
// Raw Gemini model parts (keeps thought signatures) keyed by the assistant message we pushed.
const geminiRawParts = new WeakMap();
let GoogleGenAIClass;

/** Loaded only after Sentry.init() in instrument.mjs, never as a top-level import. */
async function loadGoogleGenAI() {
  if (!GoogleGenAIClass) {
    const mod = await import("@google/genai");
    GoogleGenAIClass = mod.GoogleGenAI;
  }
  return GoogleGenAIClass;
}

const TOOL_SPECS = [
  {
    type: "function",
    function: {
      name: "convert_ethiopian_date",
      description:
        "Convert an Ethiopian date to Gregorian ISO, or the reverse when direction is greg-to-eth.",
      parameters: {
        type: "object",
        properties: {
          date: {
            description: "Ethiopian date string or YYYY-MM-DD when direction is greg-to-eth.",
          },
          direction: { type: "string", enum: ["eth-to-greg", "greg-to-eth"] },
        },
        required: ["date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "next_bpg_due",
      description: "Next benzathine penicillin date, default 28 days after lastDose.",
      parameters: {
        type: "object",
        properties: {
          lastDose: {},
          calendar: { type: "string", enum: ["gregorian", "ethiopian"] },
          asOf: { type: "string" },
          intervalDays: { type: "integer" },
        },
        required: ["lastDose"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "summarize_bpg_adherence",
      description: "12-month adherence. received/expected, good at >= 80%, else at-risk.",
      parameters: {
        type: "object",
        properties: {
          log: { type: "array" },
          windowStart: { type: "string" },
          windowEnd: { type: "string" },
        },
        required: ["log"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_warfarin_diet_reference",
      description: "Vitamin K consistency notes for Ethiopian staple foods. Not a dose.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
          language: { type: "string", enum: ["en", "am", "om"] },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "safety_pii_guard",
      description: "Redact PII and refuse dosing or diagnostic asks.",
      parameters: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
      },
    },
  },
];

function versionOf() {
  return process.env.AGENT_VERSION || "v3.0";
}

function is429(error) {
  const status = error?.status ?? error?.statusCode ?? error?.response?.status;
  return status === 429 || /429|rate limit/i.test(String(error?.message || ""));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function backoffSpan(delayMs, attempt) {
  await Sentry.startSpan(
    {
      op: "retry.backoff",
      name: "retry.backoff HTTP 429",
      attributes: {
        "retry.attempt": attempt,
        "retry.delay_ms": delayMs,
        "retry.reason": "HTTP 429",
        "http.status_code": 429,
        "gen_ai.agent.name": AGENT_NAME,
      },
    },
    async () => {
      await sleep(delayMs);
    },
  );
}

function scrubValue(value) {
  if (typeof value === "string") return redactPii(value).text;
  if (Array.isArray(value)) return value.map(scrubValue);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = scrubValue(item);
    return out;
  }
  return value;
}

/** v3 redacts strings inside objects and arrays. It does not stringify the whole payload. */
export function scrubArgs(args, version) {
  if (version !== "v3.0") return args;
  return scrubValue(args);
}

/**
 * Bounded Groq HTTP 429 plan.
 * Every version waits. Only v3.0 with a Gemini key falls over to Gemini after one wait.
 * v1.0 and v2.0 wait twice, then retry Groq. That fallback is intentional and tested.
 */
export function groqRateLimitPlan(version, canGemini) {
  if (version === "v3.0" && canGemini) return { backoffMs: [800], next: "gemini" };
  return { backoffMs: [800, 1600], next: "groq" };
}

async function callGroq(messages) {
  const client = new Groq({ apiKey: process.env.GROQ_API_KEY });
  return client.chat.completions.create({
    model: GROQ_MODEL,
    temperature: 0,
    messages,
    tools: TOOL_SPECS,
  });
}

/** Convert the shared JSON-schema tool specs into Gemini functionDeclarations. */
function toGeminiSchema(schema) {
  if (!schema || typeof schema !== "object") return { type: "STRING" };
  const type = typeof schema.type === "string" ? schema.type.toUpperCase() : "STRING";
  const out = { type };
  if (schema.description) out.description = schema.description;
  if (schema.enum) out.enum = schema.enum;
  if (type === "ARRAY")
    out.items = schema.items ? toGeminiSchema(schema.items) : { type: "OBJECT", properties: {} };
  if (type === "OBJECT") {
    const props = {};
    for (const [key, value] of Object.entries(schema.properties || {}))
      props[key] = toGeminiSchema(value);
    out.properties = props;
    if (schema.required) out.required = schema.required;
  }
  return out;
}

export const GEMINI_TOOLS = [
  {
    functionDeclarations: TOOL_SPECS.map(({ function: fn }) => ({
      name: fn.name,
      description: fn.description,
      parameters: toGeminiSchema(fn.parameters),
    })),
  },
];

/** Shared chat history (OpenAI-style) -> Gemini contents + systemInstruction. */
export function toGeminiContents(messages) {
  const contents = [];
  const toolNames = new Map();
  let system = "";
  for (const message of messages) {
    if (message.role === "system") {
      system += `${message.content || ""}\n`;
    } else if (message.role === "user") {
      contents.push({ role: "user", parts: [{ text: message.content || "" }] });
    } else if (message.role === "assistant") {
      for (const call of message.tool_calls || []) {
        if (call?.id && call.function?.name) toolNames.set(call.id, call.function.name);
      }
      const raw = geminiRawParts.get(message);
      if (raw) {
        contents.push({ role: "model", parts: raw });
        continue;
      }
      const parts = [];
      if (message.content) parts.push({ text: message.content });
      for (const call of message.tool_calls || []) {
        let args = {};
        try {
          args = JSON.parse(call.function.arguments || "{}");
        } catch {
          args = {};
        }
        const functionCall = { name: call.function.name, args };
        if (call.id) functionCall.id = call.id;
        parts.push({ functionCall });
      }
      if (parts.length) contents.push({ role: "model", parts });
    } else if (message.role === "tool") {
      let response;
      try {
        response = JSON.parse(message.content);
      } catch {
        response = { result: message.content };
      }
      if (Array.isArray(response) || response === null || typeof response !== "object")
        response = { result: response };
      const name = message.name || toolNames.get(message.tool_call_id);
      if (!name) continue;
      const part = { functionResponse: { name, response } };
      const last = contents[contents.length - 1];
      const prev = contents[contents.length - 2];
      if (last?.role === "model" && last.parts.some((item) => item.functionCall)) {
        contents.push({ role: "user", parts: [part] });
      } else if (
        last?.role === "user" &&
        last.parts.length > 0 &&
        last.parts.every((item) => item.functionResponse) &&
        prev?.role === "model" &&
        prev.parts.some((item) => item.functionCall)
      ) {
        last.parts.push(part);
      }
    }
  }
  return { contents, system: system.trim() };
}

async function callGemini(messages) {
  const GoogleGenAI = await loadGoogleGenAI();
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY });
  const { contents, system } = toGeminiContents(messages);
  for (let attempt = 0; ; attempt += 1) {
    const wait = lastGeminiCallAt + GEMINI_MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: {
          temperature: 0,
          systemInstruction: system || undefined,
          tools: GEMINI_TOOLS,
        },
      });
      lastGeminiCallAt = Date.now();
      const parts = response.candidates?.[0]?.content?.parts || [];
      const functionCalls = parts
        .filter((part) => part.functionCall)
        .map((part) => part.functionCall);
      const text = parts
        .filter((part) => part.text && !part.thought)
        .map((part) => part.text)
        .join("");
      return { parts, functionCalls, text, usage: usageOfGemini(response) };
    } catch (error) {
      lastGeminiCallAt = Date.now();
      if (!is429(error) || attempt >= GEMINI_MAX_RETRIES) throw error;
      await backoffSpan(Math.min(GEMINI_BACKOFF_BASE_MS * 2 ** attempt, 60000), attempt + 1);
    }
  }
}

/** Normalize a native Gemini turn into the same shape the agent loop uses for Groq. */
export function geminiToMessage(result) {
  const calls = result.functionCalls || [];
  calls.forEach((call, index) => {
    if (!call.id) call.id = `gemini-call-${index}`;
  });
  const parts = result.parts || [];
  let fnIndex = 0;
  for (const part of parts) {
    if (!part?.functionCall) continue;
    if (!part.functionCall.id) part.functionCall.id = calls[fnIndex]?.id || `gemini-call-${fnIndex}`;
    fnIndex += 1;
  }
  const message = {
    role: "assistant",
    content: result.text || "",
    tool_calls: calls.map((call, index) => ({
      id: call.id || `gemini-call-${index}`,
      type: "function",
      function: { name: call.name, arguments: JSON.stringify(call.args || {}) },
    })),
  };
  if (result.parts) geminiRawParts.set(message, result.parts);
  return message;
}

async function geminiTurn(messages) {
  const result = await callGemini(messages);
  return { provider: "gemini", message: geminiToMessage(result), usage: result.usage };
}

async function callModel(messages, version) {
  const canGroq = Boolean(process.env.GROQ_API_KEY);
  const canGemini = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  if (canGroq) {
    try {
      const completion = await callGroq(messages);
      return { provider: "groq", completion, usage: usageOfGroq(completion) };
    } catch (error) {
      if (is429(error)) {
        const plan = groqRateLimitPlan(version, canGemini);
        for (let step = 0; step < plan.backoffMs.length; step += 1) {
          await backoffSpan(Math.min(plan.backoffMs[step], 2000), step + 1);
        }
        if (plan.next === "gemini") return geminiTurn(messages);
        const completion = await callGroq(messages);
        return { provider: "groq", completion, usage: usageOfGroq(completion) };
      }
      if (canGemini) return geminiTurn(messages);
      throw error;
    }
  }
  if (canGemini) return geminiTurn(messages);
  throw new Error("Set GROQ_API_KEY or GEMINI_API_KEY, or run npm run demo -- --dry-run.");
}

function configuredTrace() {
  if (process.env.GROQ_API_KEY) return { provider: "groq", model: GROQ_MODEL };
  return { provider: "google_genai", model: GEMINI_MODEL };
}

function providerName(provider) {
  if (provider === "gemini") return "google_genai";
  if (provider === "groq") return "groq";
  return provider || "none";
}

function addCount(current, extra) {
  if (typeof extra !== "number") return current;
  if (typeof current !== "number") return extra;
  return current + extra;
}

function addUsage(sum, next) {
  if (!next) return sum;
  const cached =
    typeof next.cached === "number"
      ? addCount(typeof sum.cached === "number" ? sum.cached : 0, next.cached)
      : sum.cached;
  return {
    input: addCount(sum.input, next.input),
    output: addCount(sum.output, next.output),
    total: addCount(sum.total, next.total),
    cached,
    seen: true,
  };
}

const SYSTEM_INSTRUCTIONS =
  "You are CardiacCarePrepAgent. Use tools for dates, BPG schedules, adherence, and vitamin K consistency. Never recommend a dose change. Not a medical device.";

const DIET_USER_TURNS = [
  "Look up vitamin K consistency for gomen. Keep the answer short. Do not change a dose.",
  "Look up vitamin K consistency for tikil gomen. Keep the answer short. Do not change a dose.",
  "Look up vitamin K consistency for shiro. Keep the answer short. Do not change a dose.",
  "Look up vitamin K consistency for green chili. Keep the answer short. Do not change a dose.",
];

function modelName(provider) {
  if (provider === "gemini") return GEMINI_MODEL;
  if (provider === "groq") return GROQ_MODEL;
  return configuredTrace().model;
}

function agentSpanAttributes(provider, model, modelPrompt, sessionId) {
  const system = providerName(provider);
  const attributes = {
    "gen_ai.operation.name": "invoke_agent",
    "gen_ai.agent.name": AGENT_NAME,
    "gen_ai.request.model": model,
    "gen_ai.system": system,
    "gen_ai.provider.name": system,
    "gen_ai.system_instructions": SYSTEM_INSTRUCTIONS,
    "gen_ai.input.messages": JSON.stringify([
      { role: "user", parts: [{ type: "text", content: modelPrompt }] },
    ]),
    "gen_ai.tool.definitions": JSON.stringify(TOOL_SPECS.map((spec) => spec.function.name)),
  };
  if (sessionId) attributes["gen_ai.conversation.id"] = sessionId;
  return attributes;
}

function bindTraceScope(scope, { sessionId, scenarioId, persona, version }) {
  const setConversation = scope?.setConversationId || Sentry.setConversationId;
  if (typeof setConversation === "function") {
    try {
      setConversation.call(scope?.setConversationId ? scope : Sentry, sessionId);
    } catch {
      /* SDK build without conversation ids */
    }
  }
  const setUser = scope?.setUser || Sentry.setUser;
  setUser.call(scope?.setUser ? scope : Sentry, { id: scenarioId, username: persona });
  const setTag = scope?.setTag || Sentry.setTag;
  const tagHost = scope?.setTag ? scope : Sentry;
  setTag.call(tagHost, "user", persona);
  setTag.call(tagHost, "scenario", scenarioId);
  setTag.call(tagHost, "release", sentryRelease(version));
}

function captureToolError(scope, error) {
  if (scope && typeof scope.captureException === "function") {
    scope.captureException(error);
    return;
  }
  Sentry.captureException(error);
}

async function tracedTool(toolName, args, version, scope) {
  const safeArgs = scrubArgs(args, version);
  return Sentry.startSpan(
    {
      op: "gen_ai.execute_tool",
      name: `execute_tool ${toolName}`,
      attributes: {
        "gen_ai.operation.name": "execute_tool",
        "gen_ai.agent.name": AGENT_NAME,
        "gen_ai.tool.name": toolName,
        "gen_ai.tool.call.arguments": sanitizeToolTelemetry(safeArgs, version),
      },
    },
    async (span) => {
      try {
        const result = executeTool(toolName, safeArgs, { version });
        span.setAttribute("gen_ai.tool.call.result", sanitizeToolTelemetry(result, version));
        return result;
      } catch (error) {
        const payload = recordToolFailure(span, error, (err) => captureToolError(scope, err));
        span.setAttribute("gen_ai.tool.call.result", sanitizeToolTelemetry(payload, version));
        return payload;
      }
    },
  );
}

export async function invokeAgent({ prompt, sessionId, scenarioId, persona, version }) {
  const release = version || versionOf();
  let modelPrompt = prompt;
  if (release === "v3.0") {
    const guard = assessPrompt(prompt);
    modelPrompt = guard.redactedText;
    if (!guard.allowed) {
      const refused = await Sentry.withIsolationScope(async (scope) => {
        bindTraceScope(scope, { sessionId, scenarioId, persona, version: release });
        const configured = configuredTrace();
        return Sentry.startSpan(
          {
            op: "gen_ai.invoke_agent",
            name: "invoke_agent CardiacCarePrepAgent",
            attributes: {
              ...agentSpanAttributes(configured.provider, configured.model, modelPrompt, sessionId),
              // No model span on this path. Zeros are token counts and USD, not a parent copy of a child span.
              "gen_ai.usage.input_tokens": 0,
              "gen_ai.usage.output_tokens": 0,
              "gen_ai.usage.total_tokens": 0,
              "gen_ai.cost.input_tokens": 0,
              "gen_ai.cost.output_tokens": 0,
              "gen_ai.cost.total_tokens": 0,
            },
          },
          async (span) => {
            await tracedTool("safety_pii_guard", { text: modelPrompt }, release, scope);
            span.setAttribute(
              "gen_ai.output.messages",
              JSON.stringify([
                { role: "assistant", parts: [{ type: "text", content: guard.refusal.text }] },
              ]),
            );
            return {
              note: guard.refusal.text,
              refused: true,
              provider: "policy",
              toolCalls: 1,
              traceId: span.spanContext().traceId,
              usage: { input: 0, output: 0, total: 0 },
            };
          },
        );
      });
      await Sentry.flush(5000);
      return refused;
    }
  }

  const result = await Sentry.withIsolationScope(async (scope) => {
    bindTraceScope(scope, { sessionId, scenarioId, persona, version: release });
    const configured = configuredTrace();
    return Sentry.startSpan(
      {
        op: "gen_ai.invoke_agent",
        name: "invoke_agent CardiacCarePrepAgent",
        attributes: agentSpanAttributes(configured.provider, configured.model, modelPrompt, sessionId),
      },
      async (span) => {
        const messages = [
          { role: "system", content: SYSTEM_INSTRUCTIONS },
          { role: "user", content: modelPrompt },
        ];
        let note = "";
        let provider = configuredTrace().provider === "google_genai" ? "gemini" : "groq";
        let toolCalls = 0;
        let closed = false;
        let usage = { input: null, output: null, total: null, cached: null, seen: false };
        const maxTurns = 4;
        for (let turn = 0; turn < maxTurns; turn += 1) {
          const response = await callModel(messages, release);
          provider = response.provider;
          usage = addUsage(usage, response.usage);
          const system = providerName(provider);
          span.setAttribute("gen_ai.provider.name", system);
          span.setAttribute("gen_ai.system", system);
          span.setAttribute("gen_ai.request.model", modelName(provider));
          const choice = response.message || response.completion?.choices?.[0]?.message;
          if (!choice) break;
          messages.push(choice);
          const calls = choice.tool_calls || [];
          if (calls.length === 0) {
            note = choice.content || "";
            closed = true;
            break;
          }
          for (const call of calls) {
            let args = {};
            try {
              args = JSON.parse(call.function.arguments || "{}");
            } catch {
              args = {};
            }
            const toolResult = await tracedTool(call.function.name, args, release, scope);
            toolCalls += 1;
            messages.push({
              role: "tool",
              name: call.function.name,
              tool_call_id: call.id,
              content: JSON.stringify(toolResult),
            });
          }
        }
        if (!closed) {
          note = "No closing note after 4 tool turns. Retry with a narrower question.";
        }
        span.setAttribute(
          "gen_ai.output.messages",
          JSON.stringify([{ role: "assistant", parts: [{ type: "text", content: note }] }]),
        );
        // Usage stays on the model span. The SDK writes gen_ai.usage.* there.
        // Copying the same totals here would double the Agents page. USD is stamped later from those tokens.
        span.setAttribute("gen_ai.response.model", modelName(provider));
        return {
          note,
          refused: false,
          provider,
          toolCalls,
          traceId: span.spanContext().traceId,
          usage: usage.seen
            ? { input: usage.input, output: usage.output, total: usage.total }
            : null,
        };
      },
    );
  });
  await Sentry.flush(5000);
  return result;
}

export function liveRunPlan({ hasModel, hasDsn, version, scenarioIds }) {
  const ids = (scenarioIds || []).map((id) => String(id).trim()).filter(Boolean);
  const refusalOnly =
    version === "v3.0" && ids.length > 0 && ids.every((id) => id === "en-inr-adversarial");
  if (hasModel) return { ok: true, reason: "model" };
  if (hasDsn && refusalOnly) return { ok: true, reason: "refusal-only" };
  if (!hasDsn) return { ok: false, reason: "no-dsn-no-model" };
  return { ok: false, reason: "no-model" };
}

export async function runLiveEval() {
  const hasModel = Boolean(
    process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
  );
  const hasDsn = Boolean(String(process.env.SENTRY_DSN || "").trim());
  const version = versionOf();
  const only = (process.env.SCENARIO_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const plan = liveRunPlan({ hasModel, hasDsn, version, scenarioIds: only });
  if (!plan.ok) {
    console.error(
      plan.reason === "no-model"
        ? "SENTRY_DSN is set, but there is no GROQ_API_KEY or GEMINI_API_KEY. Model drills cannot run. The v3.0 refusal can run without a model key: AGENT_VERSION=v3.0 SCENARIO_IDS=en-inr-adversarial npm run demo"
        : "No GROQ_API_KEY or GEMINI_API_KEY, and no SENTRY_DSN. Replay locally with: npm run demo -- --dry-run",
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    `Cardiac Agent Tracer live eval ${version}. Traces flush to Sentry after each root span.`,
  );
  const scenarios = only.length
    ? SCENARIOS.filter((scenario) => only.includes(scenario.id))
    : SCENARIOS;
  for (const scenario of scenarios) {
    const sessionId =
      scenario.id === "en-diet-staircase"
        ? `careprep-live-diet-conv-${version}`
        : `careprep-live-${scenario.id}-${version}`;
    const turns = scenario.id === "en-diet-staircase" ? DIET_USER_TURNS : [scenario.prompt];
    let prior = "";
    for (let index = 0; index < turns.length; index += 1) {
      const turn = turns[index];
      const prompt = prior ? `${prior}\n\nNext user turn: ${turn}` : turn;
      const started = Date.now();
      const result = await invokeAgent({
        prompt,
        sessionId,
        scenarioId: scenario.id,
        persona: scenario.persona,
        version,
      });
      const usage = result.usage;
      const tokens =
        usage && Number.isFinite(usage.input)
          ? `tokens_in=${usage.input} tokens_out=${usage.output} tokens_total=${usage.total}`
          : "tokens=not recorded";
      console.log(
        `${scenario.id} turn=${index + 1}/${turns.length}  ${Date.now() - started} ms  refused=${result.refused}  provider=${result.provider}  tool_calls=${result.toolCalls}  ${tokens}  trace_id=${result.traceId}  conversation=${sessionId}`,
      );
      prior = `Previous user turn: ${turn}\nPrevious note: ${result.note || ""}`;
    }
  }
  await Sentry.flush(10000);
  console.log(
    `Sentry transport: envelopes=${transportStats.sent} ok=${transportStats.ok} errors=${transportStats.errors} types=${JSON.stringify(transportStats.byType)}`,
  );
}
