// @ts-nocheck Provider usage payloads are untyped JSON. tests/usage.test.mjs checks the shapes.
export function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Groq chat.completions usage. Cached tokens are recorded only when the payload has them. */
export function usageOfGroq(completion) {
  const usage = completion?.usage;
  if (!usage) return null;
  const input = finiteNumber(usage.prompt_tokens);
  const output = finiteNumber(usage.completion_tokens);
  if (input === null || output === null) return null;
  const reported = finiteNumber(usage.total_tokens);
  const cached = finiteNumber(usage.prompt_tokens_details?.cached_tokens ?? usage.cached_tokens);
  return {
    input,
    output,
    total: reported === null ? input + output : reported,
    cached,
  };
}

/** Gemini usageMetadata. thoughts are already inside totalTokenCount, so they are not added again. */
export function usageOfGemini(response) {
  const usage = response?.usageMetadata;
  if (!usage) return null;
  const input = finiteNumber(usage.promptTokenCount);
  const candidates = finiteNumber(usage.candidatesTokenCount);
  const thoughts = finiteNumber(usage.thoughtsTokenCount) ?? 0;
  const reported = finiteNumber(usage.totalTokenCount);
  if (input === null && reported === null) return null;
  const inputTokens = input ?? 0;
  const output = reported === null ? (candidates ?? 0) + thoughts : Math.max(0, reported - inputTokens);
  const total = reported === null ? inputTokens + output : reported;
  return {
    input: inputTokens,
    output,
    total,
    cached: finiteNumber(usage.cachedContentTokenCount),
  };
}

export function applyUsageAttributes(span, usage) {
  if (!span || typeof span.setAttribute !== "function" || !usage) return;
  if (typeof usage.input === "number") span.setAttribute("gen_ai.usage.input_tokens", usage.input);
  if (typeof usage.output === "number") span.setAttribute("gen_ai.usage.output_tokens", usage.output);
  if (typeof usage.cached === "number") {
    span.setAttribute("gen_ai.usage.cache_read.input_tokens", usage.cached);
  }
}
