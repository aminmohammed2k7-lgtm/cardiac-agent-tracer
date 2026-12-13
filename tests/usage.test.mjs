import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { applyUsageAttributes, usageOfGemini, usageOfGroq } from "../src/usage.mjs";

describe("provider usage", () => {
  it("reads Groq tokens and cached tokens without adding reasoning twice", () => {
    const usage = usageOfGroq({
      usage: {
        prompt_tokens: 120,
        completion_tokens: 30,
        total_tokens: 150,
        prompt_tokens_details: { cached_tokens: 40 },
      },
    });
    assert.deepEqual(usage, { input: 120, output: 30, total: 150, cached: 40 });
  });

  it("reads Gemini tokens and leaves cached unset when the field is absent", () => {
    const usage = usageOfGemini({
      usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 10, thoughtsTokenCount: 5, totalTokenCount: 95 },
    });
    assert.equal(usage.input, 80);
    assert.equal(usage.output, 15);
    assert.equal(usage.total, 95);
    assert.equal(usage.cached, null);
  });

  it("writes v11 usage attributes and skips a missing cache field", () => {
    const attrs = {};
    applyUsageAttributes(
      { setAttribute(key, value) { attrs[key] = value; } },
      { input: 11, output: 4, total: 15, cached: null },
    );
    assert.deepEqual(attrs, {
      "gen_ai.usage.input_tokens": 11,
      "gen_ai.usage.output_tokens": 4,
    });
  });

  it("keeps conversation id and response model on the live agent span", () => {
    const source = readFileSync(new URL("../src/agent.mjs", import.meta.url), "utf8");
    assert.equal(source.includes('"gen_ai.conversation.id"'), true);
    assert.equal(source.includes('"gen_ai.response.model"'), true);
    assert.equal(source.includes('"gen_ai.usage.input_tokens"'), true);
  });
});
