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
    const rate = Number.isFinite(row.toolErrorRate)
      ? `${(row.toolErrorRate * 100).toFixed(2)}%`
      : "not recorded";
    lines.push(
      `| ${row.version} | ${row.scenarioCount} | ${formatNumber(row.medianDurationMs)} | ${formatNumber(row.p95DurationMs)} | ${formatNumber(row.meanSpanCount)} | ${rate} | ${row.silentToolFailures} | ${row.inputTokens} | ${row.outputTokens} | not recorded | ${row.estimatedUsd.toFixed(6)} | ${row.groqEstimatedUsd.toFixed(6)} |`,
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

function writeBenchmarkFiles(bench, report) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  mkdirSync(path.join(root, "demo"), { recursive: true });
  mkdirSync(path.join(root, "public"), { recursive: true });
  const pretty = `${JSON.stringify(bench, null, 2)}\n`;
  writeFileSync(path.join(root, "demo", "benchmark.json"), pretty);
  writeFileSync(path.join(root, "demo", "benchmark.md"), benchmarkMarkdown(bench));
  writeFileSync(path.join(root, "public", "benchmark.json"), pretty);
  const templatePath = path.join(root, "replay", "console.html");
  const template = readFileSync(templatePath, "utf8");
  if (!template.includes("__BENCHMARK_JSON__") || !template.includes("__SNAPSHOT_JSON__")) {
    throw new Error("replay/console.html is missing JSON placeholders.");
  }
  const html = template
    .replace("__BENCHMARK_JSON__", JSON.stringify(bench).replace(/</g, "\\u003c"))
    .replace("__SNAPSHOT_JSON__", JSON.stringify(slimSnapshot(report)).replace(/</g, "\\u003c"));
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
