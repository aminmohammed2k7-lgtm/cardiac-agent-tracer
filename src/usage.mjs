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
