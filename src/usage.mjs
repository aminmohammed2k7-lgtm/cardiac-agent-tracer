// @ts-nocheck Provider usage payloads are untyped JSON. tests/usage.test.mjs checks the shapes.
export function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Groq chat.completions usage. A missing completion count does not drop prompt tokens. */
export function usageOfGroq(completion) {
  const usage = completion?.usage;
  if (!usage) return null;
  const input = finiteNumber(usage.prompt_tokens);
  const output = finiteNumber(usage.completion_tokens);
  const reported = finiteNumber(usage.total_tokens);
  const cached = finiteNumber(usage.prompt_tokens_details?.cached_tokens ?? usage.cached_tokens);
  if (input === null && output === null && reported === null) return null;
  const total = reported !== null ? reported : input !== null && output !== null ? input + output : null;
  return { input, output, total, cached };
}

/**
 * Gemini usageMetadata.
 * The committed fixture (prompt 80, candidates 10, thoughts 5, total 95) shows
 * thoughtsTokenCount is outside candidatesTokenCount and inside totalTokenCount.
 * When total is present, output is total minus input and thoughts are not added again.
 * When total is absent, output is candidates plus thoughts.
 * When promptTokenCount is absent, return null instead of inventing input 0.
 */
export function usageOfGemini(response) {
  const usage = response?.usageMetadata;
  if (!usage) return null;
  const input = finiteNumber(usage.promptTokenCount);
  const candidates = finiteNumber(usage.candidatesTokenCount);
  const thoughts = finiteNumber(usage.thoughtsTokenCount);
  const reported = finiteNumber(usage.totalTokenCount);
  if (input === null) return null;
  const output = reported === null ? (candidates ?? 0) + (thoughts ?? 0) : Math.max(0, reported - input);
  const total = reported === null ? input + output : reported;
  return {
    input,
    output,
    total,
    cached: finiteNumber(usage.cachedContentTokenCount),
  };
}

export function applyUsageAttributes(span, usage) {
  if (!span || typeof span.setAttribute !== "function" || !usage) return;
  if (typeof usage.input === "number") span.setAttribute("gen_ai.usage.input_tokens", usage.input);
  if (typeof usage.output === "number") span.setAttribute("gen_ai.usage.output_tokens", usage.output);
  if (typeof usage.total === "number") span.setAttribute("gen_ai.usage.total_tokens", usage.total);
  if (typeof usage.cached === "number" && usage.cached > 0) {
    span.setAttribute("gen_ai.usage.cache_read.input_tokens", usage.cached);
  }
}

function round8(value) {
  return Math.round(value * 1e8) / 1e8;
}

/** Published list prices. Gemini cache uses the $0.03 rate. Groq has no cache discount in this repo. */
export function providerRates(provider) {
  if (provider === "groq") {
    return { inputPerMillion: 0.15, outputPerMillion: 0.75, cachedPerMillion: null };
  }
  return { inputPerMillion: 0.3, outputPerMillion: 2.5, cachedPerMillion: 0.03 };
}

/**
 * USD for one model call. `gen_ai.cost.*` is money, not a token count.
 * Gemini `promptTokenCount` includes cached tokens, so those use the cache rate.
 */
export function costOfUsage(provider, usage) {
  if (!usage) return null;
  const rates = providerRates(provider);
  const input = typeof usage.input === "number" ? usage.input : null;
  const output = typeof usage.output === "number" ? usage.output : null;
  const cached = typeof usage.cached === "number" ? usage.cached : 0;
  if (input === null && output === null) return null;
  let inputCost = 0;
  if (input !== null) {
    if (rates.cachedPerMillion !== null && cached > 0) {
      const fresh = Math.max(0, input - cached);
      inputCost = (fresh * rates.inputPerMillion + cached * rates.cachedPerMillion) / 1e6;
    } else {
      inputCost = (input * rates.inputPerMillion) / 1e6;
    }
  }
  const outputCost = output === null ? 0 : (output * rates.outputPerMillion) / 1e6;
  return {
    input: input === null ? null : round8(inputCost),
    output: output === null ? null : round8(outputCost),
    total: round8(inputCost + outputCost),
  };
}

function spanAttributes(span) {
  if (span?.attributes && typeof span.attributes === "object") return span.attributes;
  if (span?.data && typeof span.data === "object") return span.data;
  return null;
}

/**
 * Writes USD onto a model span that already has usage tokens.
 * Skips invoke_agent so a parent copy cannot double the Agents cost total.
 * Skips a span that already has gen_ai.cost.total_tokens.
 */
export function stampModelCost(span) {
  const bag = spanAttributes(span);
  if (!bag) return span;
  const op = bag["sentry.op"] || span.op || "";
  if (op !== "gen_ai.generate_content" && op !== "gen_ai.chat") return span;
  if (typeof bag["gen_ai.cost.total_tokens"] === "number") return span;
  const input = bag["gen_ai.usage.input_tokens"];
  const output = bag["gen_ai.usage.output_tokens"];
  if (typeof input !== "number" && typeof output !== "number") return span;
  const providerName = String(bag["gen_ai.provider.name"] || bag["gen_ai.system"] || "");
  const model = String(bag["gen_ai.request.model"] || bag["gen_ai.response.model"] || "");
  const provider = providerName === "groq" || model.startsWith("openai/") ? "groq" : "gemini";
  const cached = bag["gen_ai.usage.cache_read.input_tokens"];
  const cost = costOfUsage(provider, {
    input: typeof input === "number" ? input : null,
    output: typeof output === "number" ? output : null,
    cached: typeof cached === "number" ? cached : null,
  });
  if (!cost) return span;
  if (typeof cost.input === "number") bag["gen_ai.cost.input_tokens"] = cost.input;
  if (typeof cost.output === "number") bag["gen_ai.cost.output_tokens"] = cost.output;
  bag["gen_ai.cost.total_tokens"] = cost.total;
  return span;
}
