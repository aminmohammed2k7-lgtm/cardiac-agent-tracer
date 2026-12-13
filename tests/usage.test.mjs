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
      "gen_ai.usage.total_tokens": 15,
    });
  });

  it("skips a zero cache field and keeps a real cache hit", () => {
    const attrs = {};
    const span = { setAttribute(key, value) { attrs[key] = value; } };
    applyUsageAttributes(span, { input: 8, output: 2, total: 10, cached: 0 });
    assert.equal(attrs["gen_ai.usage.cache_read.input_tokens"], undefined);
    applyUsageAttributes(span, { input: 8, output: 2, total: 10, cached: 3 });
    assert.equal(attrs["gen_ai.usage.cache_read.input_tokens"], 3);
  });

  it("does not invent Gemini input tokens when promptTokenCount is missing", () => {
    assert.equal(
      usageOfGemini({ usageMetadata: { totalTokenCount: 95, candidatesTokenCount: 15 } }),
      null,
    );
  });

  it("adds thoughts to candidates only when Gemini omits totalTokenCount", () => {
    const usage = usageOfGemini({
      usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 10, thoughtsTokenCount: 5 },
    });
    assert.equal(usage.input, 80);
    assert.equal(usage.output, 15);
    assert.equal(usage.total, 95);
  });

  it("keeps Groq prompt tokens when completion_tokens is missing", () => {
    const usage = usageOfGroq({ usage: { prompt_tokens: 40, total_tokens: 40 } });
    assert.equal(usage.input, 40);
    assert.equal(usage.output, null);
    assert.equal(usage.total, 40);
  });

  it("keeps conversation id and response model on the live agent span", () => {
    const source = readFileSync(new URL("../src/agent.mjs", import.meta.url), "utf8");
    assert.equal(source.includes('"gen_ai.conversation.id"'), true);
    assert.equal(source.includes('"gen_ai.response.model"'), true);
    assert.equal(source.includes('"gen_ai.usage.input_tokens"'), true);
  });
});
