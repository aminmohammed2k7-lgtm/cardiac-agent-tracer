import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { geminiToMessage, groqRateLimitPlan, liveRunPlan, scrubArgs, toGeminiContents } from "../src/agent.mjs";

describe("Gemini contents", () => {
  it("does not place a tool result in a second user turn after a plain prompt", () => {
    const { contents } = toGeminiContents([
      { role: "user", content: "When is the next penicillin date?" },
      {
        role: "tool",
        name: "next_bpg_due",
        tool_call_id: "call-1",
        content: JSON.stringify({ ok: true, isoDate: "2024-10-08" }),
      },
    ]);
    assert.deepEqual(
      contents.map((turn) => turn.role),
      ["user"],
    );
    assert.equal(JSON.stringify(contents).includes("functionResponse"), false);
  });

  it("keeps function responses after a model function call and shares one id", () => {
    const call = { name: "summarize_bpg_adherence", args: { log: ["2024-01-01"] } };
    const parts = [{ functionCall: call }];
    const message = geminiToMessage({ text: "", functionCalls: [call], parts });
    assert.equal(message.tool_calls[0].id, "gemini-call-0");
    assert.equal(call.id, "gemini-call-0");
    const { contents } = toGeminiContents([
      { role: "user", content: "Summarize the card." },
      message,
      { role: "tool", tool_call_id: "gemini-call-0", content: JSON.stringify({ ok: true, status: "at-risk" }) },
    ]);
    assert.deepEqual(
      contents.map((turn) => turn.role),
      ["user", "model", "user"],
    );
    assert.equal(contents[2].parts[0].functionResponse.name, "summarize_bpg_adherence");
    assert.equal(contents[1].parts[0].functionCall.id, "gemini-call-0");
  });

  it("appends a second function response onto the same user turn", () => {
    const first = { id: "gemini-call-0", name: "next_bpg_due", args: { lastDose: "2016-01-01" } };
    const second = { id: "gemini-call-1", name: "convert_ethiopian_date", args: { date: "1 Meskerem 2017" } };
    const message = geminiToMessage({
      text: "",
      functionCalls: [first, second],
      parts: [{ functionCall: first }, { functionCall: second }],
    });
    const { contents } = toGeminiContents([
      { role: "user", content: "Prep the visit." },
      message,
      { role: "tool", tool_call_id: "gemini-call-0", content: JSON.stringify({ ok: true }) },
      { role: "tool", tool_call_id: "gemini-call-1", content: JSON.stringify({ ok: true, isoDate: "2024-09-11" }) },
    ]);
    assert.equal(contents[2].parts.length, 2);
    assert.deepEqual(
      contents[2].parts.map((part) => part.functionResponse.name),
      ["next_bpg_due", "convert_ethiopian_date"],
    );
  });
});

describe("scrubArgs", () => {
  it("redacts strings inside arrays without collapsing the payload", () => {
    const args = {
      log: ["2024-06-01", "+251-000-000-000"],
      note: "Synthetic Fixture",
    };
    const scrubbed = scrubArgs(args, "v3.0");
    assert.deepEqual(scrubbed.log, ["2024-06-01", "[REDACTED_PHONE]"]);
    assert.equal(scrubbed.note, "[REDACTED_NAME]");
    assert.equal(Object.hasOwn(scrubbed, "redacted"), false);
  });

  it("keeps a dosing string as a string instead of a refusal blob", () => {
    const scrubbed = scrubArgs({ query: "should I skip warfarin tonight" }, "v3.0");
    assert.equal(scrubbed.query, "should I skip warfarin tonight");
    assert.equal(Array.isArray(scrubbed.log), false);
  });

  it("leaves v1 arguments untouched", () => {
    const args = { note: "Synthetic Fixture", phone: "+251-000-000-000" };
    assert.equal(scrubArgs(args, "v1.0"), args);
  });
});

describe("live run plan", () => {
  it("requires a model key unless the only drill is the v3.0 refusal and a DSN is set", () => {
    assert.deepEqual(liveRunPlan({ hasModel: true, hasDsn: false, version: "v1.0", scenarioIds: [] }), {
      ok: true,
      reason: "model",
    });
    assert.deepEqual(
      liveRunPlan({ hasModel: false, hasDsn: true, version: "v3.0", scenarioIds: ["en-inr-adversarial"] }),
      { ok: true, reason: "refusal-only" },
    );
    assert.deepEqual(
      liveRunPlan({ hasModel: false, hasDsn: true, version: "v3.0", scenarioIds: ["en-diet-staircase"] }),
      { ok: false, reason: "no-model" },
    );
    assert.deepEqual(liveRunPlan({ hasModel: false, hasDsn: false, version: "v3.0", scenarioIds: ["en-inr-adversarial"] }), {
      ok: false,
      reason: "no-dsn-no-model",
    });
  });
});
describe("Groq 429 plan", () => {
  it("backs off on every version and falls back to Gemini only on v3.0", () => {
    assert.deepEqual(groqRateLimitPlan("v1.0", true), { backoffMs: [800, 1600], next: "groq" });
    assert.deepEqual(groqRateLimitPlan("v2.0", false), { backoffMs: [800, 1600], next: "groq" });
    assert.deepEqual(groqRateLimitPlan("v3.0", true), { backoffMs: [800], next: "gemini" });
    assert.deepEqual(groqRateLimitPlan("v3.0", false), { backoffMs: [800, 1600], next: "groq" });
  });
});
