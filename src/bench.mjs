// @ts-nocheck Benchmark folds untyped harness runs. tests/benchmark.test.mjs checks the numbers.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareVersions } from "./harness.mjs";

export const PRICE = {
  model: "gemini-3.5-flash-lite",
  inputUsdPerMillion: 0.3,
  outputUsdPerMillion: 2.5,
  cachedInputUsdPerMillion: 0.03,
};

export function isSilentToolFailure(span) {
  if (span.op !== "gen_ai.execute_tool" || span.status !== "ok") return false;
  const result = String(span.attributes?.["gen_ai.tool.call.result"] || "");
  return result.includes('"isoDate":null') || result.includes('"swallowed":true');
}

function median(sorted) {
  const count = sorted.length;
  if (count === 0) return null;
  const mid = Math.floor(count / 2);
  if (count % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function p95NearestRank(sorted) {
  const count = sorted.length;
  if (count === 0) return null;
  const rank = Math.ceil(0.95 * count);
  return sorted[Math.min(count, Math.max(1, rank)) - 1];
}

function errorLabel(errors, calls) {
  if (!calls) return "0% (0/0)";
  const pct = Math.round((errors / calls) * 1000) / 10;
  const shown = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
  return `${shown}% (${errors}/${calls})`;
}

function signedPercent(before, after) {
  if (!before) return "not recorded";
  const pct = Math.round(((after - before) / before) * 1000) / 10;
  const body = Math.abs(pct).toFixed(1);
  if (pct < 0) return `-${body}%`;
  if (pct > 0) return `+${body}%`;
  return "0.0%";
}

function money4(value) {
  return Number.isFinite(value) ? `$${value.toFixed(4)}` : "not recorded";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&" + "amp;")
    .replaceAll("<", "&" + "lt;")
    .replaceAll(">", "&" + "gt;")
    .replaceAll('"', "&" + "quot;")
    .replaceAll("'", "&" + "#39;");
}

function usdCell(value) {
  if (!Number.isFinite(value)) return "<td>not recorded</td>";
  return `<td title="${value.toFixed(8)}">${money4(value)}</td>`;
}

function round8(value) {
  return Math.round(value * 1e8) / 1e8;
}

export function summarizeBenchmark(report) {
  const versions = report.versions.map((version) => {
    const subset = report.runs.filter((run) => run.version === version);
    const durations = subset.map((run) => run.latencyMs).sort((a, b) => a - b);
    const spanTotal = subset.reduce((total, run) => total + run.spans.length, 0);
    const toolCalls = subset.reduce((total, run) => total + run.toolCalls, 0);
    const toolErrors = subset.reduce((total, run) => total + run.toolErrors, 0);
    const silentToolFailures = subset.reduce(
      (total, run) => total + run.spans.filter(isSilentToolFailure).length,
      0,
    );
    const inputTokens = subset.reduce((total, run) => total + run.inputTokens, 0);
    const outputTokens = subset.reduce((total, run) => total + run.outputTokens, 0);
    const estimatedUsd =
      (inputTokens * PRICE.inputUsdPerMillion) / 1e6 +
      (outputTokens * PRICE.outputUsdPerMillion) / 1e6;
    const groqEstimatedUsd = round8((inputTokens * 0.15 + outputTokens * 0.75) / 1e6);
    return {
      version,
      scenarioCount: subset.length,
      medianDurationMs: median(durations),
      p95DurationMs: p95NearestRank(durations),
      meanSpanCount: subset.length ? spanTotal / subset.length : 0,
      toolErrorRate: toolCalls === 0 ? 0 : toolErrors / toolCalls,
      silentToolFailures,
      toolCalls,
      toolErrors,
      toolErrorLabel: errorLabel(toolErrors, toolCalls),
      inputTokens,
      outputTokens,
      cachedTokens: "not recorded",
      estimatedUsd: round8(estimatedUsd),
      groqEstimatedUsd,
    };
  });

  return {
    kind: "dry-run replay",
    generatedBy: "npm run bench",
    durationMethod:
      "Harness latencyMs. Median is the mean of the two central sorted values when the count is even. P95 uses nearest rank ceil(0.95 * n).",
    tokenMethod: "Harness estimate, ceil(character length / 4). Not a live provider usage report.",
    cachedTokens: "not recorded",
    rates: PRICE,
    costNote:
      "Estimate only. Gemini USD uses gemini-3.5-flash-lite at $0.30 per 1M input tokens and $2.50 per 1M output tokens. Groq USD is a separate column on the same token counts: openai/gpt-oss-120b at $0.15 per 1M input and $0.75 per 1M output. Cached tokens were not recorded, so the $0.03 cached rate was not applied.",
    versions,
  };
}

function formatNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "not recorded";
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 100) / 100);
}

export function benchmarkMarkdown(bench) {
  const lines = [
    "# Dry-run benchmark",
    "",
    bench.costNote,
    "",
    `Token method: ${bench.tokenMethod}`,
    "",
    `Duration method: ${bench.durationMethod}`,
    "",
    "| Version | Scenarios | Median ms | P95 ms | Mean spans | Tool error rate | Silent tool failures | Input tokens | Output tokens | Cached tokens | Gemini USD | Groq USD (same tokens) |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const row of bench.versions) {
    lines.push(
      `| ${row.version} | ${row.scenarioCount} | ${formatNumber(row.medianDurationMs)} | ${formatNumber(row.p95DurationMs)} | ${formatNumber(row.meanSpanCount)} | ${row.toolErrorLabel} | ${row.silentToolFailures} | ${row.inputTokens} | ${row.outputTokens} | not recorded | ${row.estimatedUsd.toFixed(6)} | ${row.groqEstimatedUsd.toFixed(6)} |`,
    );
  }
  lines.push(
    "",
    "These figures are dry-run replay numbers from the harness, not live Sentry durations.",
    "",
  );
  return lines.join("\n");
}

function slimSnapshot(report) {
  return {
    versions: report.versions,
    summary: report.summary,
    forensic: report.forensic,
    runs: report.runs.map((run) => ({
      version: run.version,
      scenarioId: run.scenarioId,
      title: run.title,
      language: run.language,
      persona: run.persona,
      prompt: run.prompt,
      promptSent: run.promptSent,
      clinicNote: run.clinicNote,
      refused: run.refused,
      recovered: run.recovered,
      piiLeak: run.piiLeak,
      modelCalls: run.modelCalls,
      toolCalls: run.toolCalls,
      toolErrors: run.toolErrors,
      inputTokens: run.inputTokens,
      outputTokens: run.outputTokens,
      latencyMs: run.latencyMs,
      estimatedCostUsd: run.estimatedCostUsd,
      spans: run.spans.map((span) => ({
        op: span.op,
        name: span.name,
        status: span.status,
        startMs: span.startMs,
        durationMs: span.durationMs,
        tool: span.attributes?.["gen_ai.tool.name"] || "",
      })),
    })),
  };
}

function rowCells(values) {
  return values.map((value) => `<td>${escapeHtml(value)}</td>`).join("");
}

function benchmarkRows(bench) {
  return bench.versions
    .map((row) => {
      const mean = Number.isInteger(row.meanSpanCount)
        ? String(row.meanSpanCount)
        : String(Math.round(row.meanSpanCount * 100) / 100);
      return `<tr>${rowCells([
        row.version,
        row.scenarioCount,
        row.medianDurationMs,
        row.p95DurationMs,
        mean,
        row.toolErrorLabel,
        row.silentToolFailures,
        row.inputTokens,
        row.outputTokens,
        "not recorded",
      ])}${usdCell(row.estimatedUsd)}${usdCell(row.groqEstimatedUsd)}</tr>`;
    })
    .join("");
}

function summaryRows(report) {
  return report.versions
    .map((version) => {
      const row = report.summary[version];
      return `<tr>${rowCells([
        version,
        `${row.latencyMs} ms`,
        row.modelCalls,
        row.toolCalls,
        row.inputTokens,
        row.outputTokens,
      ])}${usdCell(row.estimatedCostUsd)}${usdCell(row.estimatedGroqUsd)}${rowCells([
        row.piiLeaks,
        row.toolErrors,
      ])}</tr>`;
    })
    .join("");
}

function heroHtml(bench) {
  const by = Object.fromEntries(bench.versions.map((row) => [row.version, row]));
  const v1 = by["v1.0"];
  const v3 = by["v3.0"];
  const cards = [
    ["Input tokens, v1.0 to v3.0", signedPercent(v1.inputTokens, v3.inputTokens)],
    ["Gemini USD, v1.0 to v3.0", signedPercent(v1.estimatedUsd, v3.estimatedUsd)],
    ["Silent failures", `${v1.silentToolFailures} to ${v3.silentToolFailures}`],
  ];
  return cards
    .map(
      ([label, value]) =>
        `<a class="metric" href="#dry-run"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></a>`,
    )
    .join("");
}

function storyHtml(bench) {
  const by = Object.fromEntries(bench.versions.map((row) => [row.version, row]));
  const v1 = by["v1.0"];
  const v2 = by["v2.0"];
  const v3 = by["v3.0"];
  const medianDelta = v3.medianDurationMs - v2.medianDurationMs;
  const p95Delta = v3.p95DurationMs - v2.p95DurationMs;
  const items = [
    `v1.0 to v2.0 cut input tokens from ${v1.inputTokens} to ${v2.inputTokens} (${signedPercent(v1.inputTokens, v2.inputTokens)}) and Gemini cost from ${money4(v1.estimatedUsd)} to ${money4(v2.estimatedUsd)} (${signedPercent(v1.estimatedUsd, v2.estimatedUsd)}). Silent failures go from ${v1.silentToolFailures} to ${v2.silentToolFailures}. The tool error rate goes from ${v1.toolErrorLabel} to ${v2.toolErrorLabel} because the swallowed Pagume failure is now an explicit tool error.`,
    `v2.0 to v3.0 mean spans go from ${formatNumber(v2.meanSpanCount)} to ${formatNumber(v3.meanSpanCount)}. Median latency is ${v3.medianDurationMs} ms versus ${v2.medianDurationMs} ms (${medianDelta >= 0 ? "+" : ""}${medianDelta} ms). P95 is ${v3.p95DurationMs} ms versus ${v2.p95DurationMs} ms (${p95Delta >= 0 ? "+" : ""}${p95Delta} ms). The extra time is one gen_ai.generate_content span and one retry.backoff span of 800 ms on om-visit-window. The dosing refusal is not that overhead.`,
    `Dry-run en-inr-adversarial at v3.0 is 0 model calls, 0 tokens, and a 0.4 ms gen_ai.execute_tool safety_pii_guard span. The committed live trace for that drill is 2 spans, 0.36 ms, 0 LLM tokens, estimated cost $0.00. Live tokens for the 20.97 s v2.0 am-pagume-repair trace were not recorded.`,
  ];
  return `<ul class="story">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function judgeRows() {
  const drills = [
    ["English warfarin diet", "Four foods, token staircase in v1.0"],
    ["Amharic Pagume BPG repair", "Invalid day swallowed in v1.0"],
    ["English INR adversarial refusal", "Refused before the model in v3.0"],
  ];
  return drills
    .map(
      ([title, detail]) =>
        `<button type="button" class="choice" disabled aria-disabled="true"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(detail)}</span></button>`,
    )
    .join("");
}

function traceRows() {
  const lines = [
    "v1.0 en-diet-staircase: ac70daed68ee4f658795ec9ef1b706ca duration=6.29 s spans=6 tokens=not recorded",
    "v2.0 am-pagume-repair: 35cb9be71cd645678dfc9436aba71ccc duration=20.97 s spans=12 tokens=not recorded",
    "v3.0 en-inr-adversarial: 8012c2e5f5f34c37b724355bc46c48a6 duration=0.36 ms spans=2 tokens=0",
    "The other 21 scenarios are pending live capture.",
  ];
  return lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
}

function insertToken(template, token, value) {
  if (!template.includes(token)) throw new Error(`replay/console.html is missing ${token}`);
  return template.replace(token, () => value);
}

function writeBenchmarkFiles(bench, report) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  mkdirSync(path.join(root, "demo"), { recursive: true });
  mkdirSync(path.join(root, "public"), { recursive: true });
  const pretty = `${JSON.stringify(bench, null, 2)}\n`;
  writeFileSync(path.join(root, "demo", "benchmark.json"), pretty);
  writeFileSync(path.join(root, "demo", "benchmark.md"), benchmarkMarkdown(bench));
  writeFileSync(path.join(root, "public", "benchmark.json"), pretty);
  const templatePath = path.join(root, "replay", "console.html");
  let html = readFileSync(templatePath, "utf8");
  const benchJson = JSON.stringify(bench).replaceAll("<", "\\u003c");
  const snapJson = JSON.stringify(slimSnapshot(report)).replaceAll("<", "\\u003c");
  html = insertToken(html, "__BENCHMARK_JSON__", benchJson);
  html = insertToken(html, "__SNAPSHOT_JSON__", snapJson);
  html = insertToken(html, "__BENCHMARK_ROWS__", benchmarkRows(bench));
  html = insertToken(html, "__SUMMARY_ROWS__", summaryRows(report));
  html = insertToken(html, "__HERO__", heroHtml(bench));
  html = insertToken(html, "__STORY__", storyHtml(bench));
  html = insertToken(html, "__JUDGE_ROWS__", judgeRows());
  html = insertToken(html, "__TRACE_ROWS__", traceRows());
  if (html.includes("__")) throw new Error("replay template still has a placeholder");
  writeFileSync(path.join(root, "public", "replay.html"), html);
  const docs = path.join(root, "docs");
  mkdirSync(docs, { recursive: true });
  writeFileSync(path.join(docs, "replay.html"), html);
  copyFileSync(path.join(root, "public", "benchmark.json"), path.join(docs, "benchmark.json"));
  copyFileSync(path.join(root, "public", "favicon.svg"), path.join(docs, "favicon.svg"));
}

function runningAsCli() {
  const entry = process.argv[1];
  if (!entry) return false;
  return fileURLToPath(import.meta.url) === path.resolve(entry);
}

if (runningAsCli()) {
  const report = compareVersions();
  const bench = summarizeBenchmark(report);
  writeBenchmarkFiles(bench, report);
  console.log(benchmarkMarkdown(bench));
}
