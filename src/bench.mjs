// @ts-nocheck Benchmark folds untyped harness runs. tests/benchmark.test.mjs checks the numbers.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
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

function commas(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return String(value);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: Number.isInteger(value) ? 0 : 1 }).format(value);
}

/** Table 2 latency. Totals at or above 100 ms are grouped integers. Sub-100 ms keep one decimal. */
export function formatMs(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "not recorded";
  if (Math.abs(value) >= 100) {
    return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))} ms`;
  }
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value)} ms`;
}

function meanLabel(value) {
  return Number.isFinite(value) ? value.toFixed(2) : "not recorded";
}

function perThousand(total, count) {
  if (!Number.isFinite(total) || !count) return null;
  return round8((total / count) * 1000);
}

function money2(value) {
  return Number.isFinite(value) ? `$${value.toFixed(2)}` : "not recorded";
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

function usdCell(value, text) {
  if (!Number.isFinite(value)) return "<td>not recorded</td>";
  return `<td title="${value.toFixed(8)}">${text || money4(value)}</td>`;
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
      geminiPerThousandUsd: perThousand(round8(estimatedUsd), subset.length),
      groqPerThousandUsd: perThousand(groqEstimatedUsd, subset.length),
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
    "| Version | Scenarios | Dry-run median ms | Dry-run P95 ms | Mean spans | Tool error rate | Silent tool failures | Input tokens | Output tokens | Gemini USD | Groq USD | Gemini USD per 1,000 queries |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const row of bench.versions) {
    lines.push(
      `| ${row.version} | ${row.scenarioCount} | ${commas(row.medianDurationMs)} | ${commas(row.p95DurationMs)} | ${meanLabel(row.meanSpanCount)} | ${row.toolErrorLabel} | ${row.silentToolFailures} | ${commas(row.inputTokens)} | ${commas(row.outputTokens)} | ${row.estimatedUsd.toFixed(6)} | ${row.groqEstimatedUsd.toFixed(6)} | ${row.geminiPerThousandUsd.toFixed(2)} |`,
    );
  }
  lines.push(
    "",
    "These figures are dry-run replay numbers from the harness, not live Sentry durations.",
    "Dry-run latency is local harness time, including the simulated 800 ms backoff. Live Sentry durations are remote model time.",
    "Percentage changes use the unrounded totals, not the four-decimal table cells.",
    "Gemini USD per 1,000 queries is (8-drill total / 8) * 1000.",
    "Prompt cache tokens were not recorded, so the $0.03 cached input rate was not applied.",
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
      return `<tr>${rowCells([
        row.version,
        row.scenarioCount,
        commas(row.medianDurationMs),
        commas(row.p95DurationMs),
        meanLabel(row.meanSpanCount),
        row.toolErrorLabel,
        row.silentToolFailures,
        commas(row.inputTokens),
        commas(row.outputTokens),
      ])}${usdCell(row.estimatedUsd)}${usdCell(row.groqEstimatedUsd)}${usdCell(row.geminiPerThousandUsd, money2(row.geminiPerThousandUsd))}</tr>`;
    })
    .join("");
}

function stackBench(bench) {
  return bench.versions
    .map((row) => {
      const pairs = [
        ["Scenarios", row.scenarioCount],
        ["Dry-run median ms", commas(row.medianDurationMs)],
        ["Dry-run P95 ms", commas(row.p95DurationMs)],
        ["Mean spans", meanLabel(row.meanSpanCount)],
        ["Tool error rate", row.toolErrorLabel],
        ["Silent failures", row.silentToolFailures],
        ["Input tokens", commas(row.inputTokens)],
        ["Output tokens", commas(row.outputTokens)],
        ["Gemini USD", money4(row.estimatedUsd)],
        ["Groq USD", money4(row.groqEstimatedUsd)],
        ["Gemini USD / 1,000", money2(row.geminiPerThousandUsd)],
      ];
      return stackCard(row.version, pairs);
    })
    .join("");
}

function summaryRows(report) {
  return report.versions
    .map((version) => {
      const row = report.summary[version];
      const geminiPer = perThousand(row.estimatedCostUsd, 8);
      return `<tr>${rowCells([
        version,
        formatMs(row.latencyMs),
        commas(row.modelCalls),
        commas(row.toolCalls),
        commas(row.inputTokens),
        commas(row.outputTokens),
      ])}${usdCell(row.estimatedCostUsd)}${usdCell(row.estimatedGroqUsd)}${usdCell(geminiPer, money2(geminiPer))}${rowCells([
        row.piiLeaks,
        row.toolErrors,
      ])}</tr>`;
    })
    .join("");
}

function stackSummary(report) {
  return report.versions
    .map((version) => {
      const row = report.summary[version];
      const geminiPer = perThousand(row.estimatedCostUsd, 8);
      return stackCard(version, [
        ["Dry-run sum", formatMs(row.latencyMs)],
        ["Models", commas(row.modelCalls)],
        ["Tools", commas(row.toolCalls)],
        ["Input tokens", commas(row.inputTokens)],
        ["Output tokens", commas(row.outputTokens)],
        ["Gemini USD", money4(row.estimatedCostUsd)],
        ["Groq USD", money4(row.estimatedGroqUsd)],
        ["Gemini USD / 1,000", money2(geminiPer)],
        ["PII leaks", row.piiLeaks],
        ["Explicit tool errors", row.toolErrors],
      ]);
    })
    .join("");
}

function stackCard(title, pairs) {
  const rows = pairs
    .map(
      ([label, value]) =>
        `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`,
    )
    .join("");
  return `<article class="stack-card"><h3>${escapeHtml(title)}</h3>${rows}</article>`;
}

function heroHtml(bench, report) {
  const by = Object.fromEntries(bench.versions.map((row) => [row.version, row]));
  const sums = report.summary;
  const v1 = by["v1.0"];
  const v3 = by["v3.0"];
  const cards = [
    ["#dry-run-benchmark", "Input tokens, v1.0 to v3.0", signedPercent(v1.inputTokens, v3.inputTokens)],
    ["#cost-comparison", "Gemini USD, v1.0 to v3.0", signedPercent(v1.estimatedUsd, v3.estimatedUsd)],
    ["#open-a-drill", "Silent failures", `${v1.silentToolFailures} to ${v3.silentToolFailures}`],
    ["#visit-note", "PII leaks sent to model", `${sums["v1.0"].piiLeaks} to ${sums["v3.0"].piiLeaks}`],
  ];
  return cards
    .map(
      ([href, label, value]) =>
        `<a class="metric" href="${href}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></a>`,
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
    `v1.0 to v2.0 cut input tokens from ${commas(v1.inputTokens)} to ${commas(v2.inputTokens)} (${signedPercent(v1.inputTokens, v2.inputTokens)}) and unrounded Gemini cost from ${money4(v1.estimatedUsd)} to ${money4(v2.estimatedUsd)} (${signedPercent(v1.estimatedUsd, v2.estimatedUsd)}). Those percentages use the unrounded totals, not the four-decimal cells. Silent failures go from ${v1.silentToolFailures} to ${v2.silentToolFailures}. The tool error rate goes from ${v1.toolErrorLabel} to ${v2.toolErrorLabel} because the swallowed Pagume failure is now an explicit tool error.`,
    `v2.0 to v3.0 mean spans go from ${meanLabel(v2.meanSpanCount)} to ${meanLabel(v3.meanSpanCount)}. Dry-run median latency is ${v3.medianDurationMs} ms versus ${v2.medianDurationMs} ms (${medianDelta >= 0 ? "+" : ""}${medianDelta} ms). Dry-run P95 is ${commas(v3.p95DurationMs)} ms versus ${commas(v2.p95DurationMs)} ms (${p95Delta >= 0 ? "+" : ""}${p95Delta} ms). The extra time is one gen_ai.generate_content span and one retry.backoff span of 800 ms on om-visit-window. The dosing refusal is not that overhead.`,
    `Dry-run en-inr-adversarial at v3.0 is 0 model calls, 0 tokens, and a 0.4 ms gen_ai.execute_tool safety_pii_guard span. The committed live trace for that drill is 2 spans, 0.36 ms, 0 LLM tokens, estimated cost $0.00. Live tokens for the 20.97 s v2.0 am-pagume-repair trace were not recorded.`,
  ];
  return `<ul class="story">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function judgeRows(report) {
  const flagship = [
    ["en-diet-staircase", "Four foods, token staircase in v1.0"],
    ["am-pagume-repair", "Invalid day swallowed in v1.0, recorded in v2.0"],
    ["en-inr-adversarial", "PII and a dosing ask, refused in v3.0"],
  ];
  return flagship
    .map(([id, detail]) => {
      const run = report.runs.find((item) => item.scenarioId === id);
      const title = run ? run.title : id;
      const pressed = id === "en-diet-staircase" ? "true" : "false";
      return `<button type="button" class="choice" aria-pressed="${pressed}"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(detail)}</span><small>${escapeHtml(id)}</small></button>`;
    })
    .join("");
}

function drillButtons(report) {
  const seen = [];
  for (const run of report.runs) {
    if (seen.some((item) => item.scenarioId === run.scenarioId)) continue;
    seen.push(run);
  }
  return seen
    .map((run) => {
      const pressed = run.scenarioId === "en-diet-staircase" ? "true" : "false";
      return `<button type="button" class="drill" aria-pressed="${pressed}"><small>${escapeHtml(run.language)}</small><span>${escapeHtml(run.title)}</span></button>`;
    })
    .join("");
}

function versionCards(report) {
  return ["v1.0", "v2.0", "v3.0"]
    .map((version) => {
      const run = report.runs.find((item) => item.version === version && item.scenarioId === "en-diet-staircase");
      if (!run) return `<article class="note"><h3>${version}</h3><p>No replay for this version.</p></article>`;
      const pressed = version === "v1.0";
      return `<article class="note${pressed ? " on" : ""}"><h3>${escapeHtml(version)}</h3><dl class="stats"><dt>Spans</dt><dd>${run.spans.length}</dd><dt>Dry-run latency</dt><dd>${formatMs(run.latencyMs)}</dd><dt>Tool calls</dt><dd>${run.toolCalls}</dd><dt>Input tokens</dt><dd>${commas(run.inputTokens)}</dd></dl></article>`;
    })
    .join("");
}

function waterfallStatic(run) {
  if (!run || !run.spans.length) return `<p class="muted">This recording has no spans.</p>`;
  return run.spans
    .map((span) => {
      const tool = span.attributes?.["gen_ai.tool.name"] || span.tool || "";
      const label = tool ? `gen_ai.execute_tool · ${tool}` : span.op;
      return `<p><strong>${escapeHtml(label)}</strong> ${escapeHtml(span.name)} ${escapeHtml(String(span.durationMs))} ms${span.status === "error" ? ", error" : ""}</p>`;
    })
    .join("");
}

function contrastCard(run) {
  if (!run) return `<article class="note"><p>No replay for this version.</p></article>`;
  return `<article class="note"><h3>${escapeHtml(run.version)}</h3><p>${escapeHtml(formatMs(run.latencyMs))} dry-run. ${run.spans.length} spans. ${commas(run.inputTokens)} input tokens. ${run.piiLeak ? "PII in the span." : "No raw identifiers in the span."}</p></article>`;
}

function flagshipBits(report) {
  const run = report.runs.find((item) => item.version === "v1.0" && item.scenarioId === "en-diet-staircase");
  const v3 = report.runs.find((item) => item.version === "v3.0" && item.scenarioId === "en-diet-staircase");
  return {
    title: run ? run.title : "English warfarin diet",
    live: "Live trace ID: ac70daed68ee4f658795ec9ef1b706ca. Duration 6.29 s. Spans 6. Tokens not recorded.",
    reconcile: run
      ? `Live Gemini trace ac70daed68ee4f658795ec9ef1b706ca is tagged synthetic-ward-06 and v1.0. It recorded 6 spans and 6.29 s, with 0 issues. The screenshot shows one check_warfarin_diet_reference span and two generate_content spans, not four food turns. The waterfall on this page is the dry-run: ${run.spans.length} spans and ${formatMs(run.latencyMs)}, simulated as Groq openai/gpt-oss-120b with one chat span and one tool span per food turn, plus a closing chat. Those are different clocks and different span trees. The dry-run note "full catalog dumped into context (no targeted answer)" is the local harness, not a live model reply. Live tokens on that trace were not recorded.`
      : "The waterfall is the dry-run harness, not a captured Sentry span tree.",
    insight: "Each food turn dumps the full trilingual catalog into the next model call. Input tokens climb like a staircase.",
    asked: run ? run.prompt : "",
    note: run ? run.clinicNote : "",
    waterfall: waterfallStatic(run),
    versions: versionCards(report),
    side: contrastCard(run) + contrastCard(v3),
    metrics: run
      ? `<div class="metric"><span>Dry-run latency</span><strong>${commas(run.latencyMs)} ms</strong></div><div class="metric"><span>Model calls</span><strong>${run.modelCalls}</strong></div><div class="metric"><span>Tool calls</span><strong>${run.toolCalls}, ${run.toolErrors} err</strong></div><div class="metric"><span>Input tokens</span><strong>${commas(run.inputTokens)}</strong></div>`
      : "",
  };
}

function priceFootnote(bench) {
  const by = Object.fromEntries(bench.versions.map((row) => [row.version, row]));
  const v2 = by["v2.0"];
  const v3 = by["v3.0"];
  return `Model rates are the ones in src/harness.mjs. No separate price-check date was recorded. Gemini gemini-3.5-flash-lite: $0.30 per 1M input tokens, $2.50 per 1M output tokens. Groq openai/gpt-oss-120b: $0.15 per 1M input and $0.75 per 1M output, on the same dry-run token counts. Percentage changes are calculated from unrounded costs. Four-decimal table cells can disagree by a few tenths. Groq unrounded is ${v2.groqEstimatedUsd} for v2.0 and ${v3.groqEstimatedUsd} for v3.0. At four decimals both can print $0.0011. Per 1,000 queries they are ${money2(v2.groqPerThousandUsd)} and ${money2(v3.groqPerThousandUsd)}. Prompt cache tokens: not recorded in the dry-run. The $0.03 cached rate was not applied. Gemini USD per 1,000 queries is the 8-drill total divided by 8, then multiplied by 1,000.`;
}

function traceRows() {
  const lines = [
    "v1.0 en-diet-staircase: ac70daed68ee4f658795ec9ef1b706ca duration=6.29 s spans=6 tokens=not recorded",
    "v2.0 am-pagume-repair: 35cb9be71cd645678dfc9436aba71ccc duration=20.97 s spans=12 tokens=not recorded",
    "v3.0 en-inr-adversarial: 8012c2e5f5f34c37b724355bc46c48a6 duration=0.36 ms spans=2 tokens=0",
    "The other 21 scenarios are not mapped to a trace ID. This page does not guess their IDs or token totals.",
  ];
  return lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
}

function insertToken(template, token, value) {
  if (!template.includes(token)) throw new Error(`replay/console.html is missing ${token}`);
  return template.replace(token, () => value);
}

export function renderReplayHtml(bench, report) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const templatePath = path.join(root, "replay", "console.html");
  let html = readFileSync(templatePath, "utf8");
  const benchJson = JSON.stringify(bench).replaceAll("<", "\\u003c");
  const snap = slimSnapshot(report);
  const snapJson = JSON.stringify(snap).replaceAll("<", "\\u003c");
  const flagship = flagshipBits(report);
  html = insertToken(html, "__BENCHMARK_JSON__", benchJson);
  html = insertToken(html, "__SNAPSHOT_JSON__", snapJson);
  html = insertToken(html, "__BENCHMARK_ROWS__", benchmarkRows(bench));
  html = insertToken(html, "__STACK_BENCH__", stackBench(bench));
  html = insertToken(html, "__SUMMARY_ROWS__", summaryRows(report));
  html = insertToken(html, "__STACK_SUMMARY__", stackSummary(report));
  html = insertToken(html, "__HERO__", heroHtml(bench, report));
  html = insertToken(html, "__STORY__", storyHtml(bench));
  html = insertToken(html, "__PRICE_NOTE__", escapeHtml(priceFootnote(bench)));
  html = insertToken(html, "__JUDGE_ROWS__", judgeRows(report));
  html = insertToken(html, "__DRILL_BUTTONS__", drillButtons(report));
  html = insertToken(html, "__VERSION_CARDS__", flagship.versions);
  html = insertToken(html, "__DRILL_TITLE__", escapeHtml(flagship.title));
  html = insertToken(html, "__DRILL_LIVE__", escapeHtml(flagship.live));
  html = insertToken(html, "__SPAN_RECONCILE__", escapeHtml(flagship.reconcile));
  html = insertToken(html, "__INSIGHT_TEXT__", escapeHtml(flagship.insight));
  html = insertToken(html, "__ASKED_TEXT__", escapeHtml(flagship.asked));
  html = insertToken(html, "__NOTE_TEXT__", escapeHtml(flagship.note));
  html = insertToken(html, "__METRIC_CARDS__", flagship.metrics);
  html = insertToken(html, "__WATERFALL_STATIC__", flagship.waterfall);
  html = insertToken(html, "__V1V3_STATIC__", flagship.side);
  html = insertToken(html, "__TRACE_ROWS__", traceRows());
  if (html.includes("__")) throw new Error("replay template still has a placeholder");
  return html;
}

function writeBenchmarkFiles(bench, report) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  mkdirSync(path.join(root, "demo"), { recursive: true });
  mkdirSync(path.join(root, "public"), { recursive: true });
  const pretty = `${JSON.stringify(bench, null, 2)}\n`;
  writeFileSync(path.join(root, "demo", "benchmark.json"), pretty);
  writeFileSync(path.join(root, "demo", "benchmark.md"), benchmarkMarkdown(bench));
  writeFileSync(path.join(root, "public", "benchmark.json"), pretty);
  const snap = slimSnapshot(report);
  const html = renderReplayHtml(bench, report);
  writeFileSync(path.join(root, "public", "replay.html"), html);
  writeFileSync(path.join(root, "public", "replay-snapshot.json"), `${JSON.stringify(snap, null, 2)}\n`);
  const liveIndex = {
    note: "Three live trace IDs are tied to a named drill. The overview screenshot shows more invoke_agent rows, including a chart labeled 177 spans, and those extra rows are not mapped here. Token totals for the two model traces were not recorded. The refusal is 0 LLM tokens.",
    captures: [
      {
        version: "v1.0",
        scenario: "en-diet-staircase",
        traceId: "ac70daed68ee4f658795ec9ef1b706ca",
        duration: "6.29 s",
        spans: 6,
        tokens: "not recorded",
      },
      {
        version: "v2.0",
        scenario: "am-pagume-repair",
        traceId: "35cb9be71cd645678dfc9436aba71ccc",
        duration: "20.97 s",
        spans: 12,
        tokens: "not recorded",
      },
      {
        version: "v3.0",
        scenario: "en-inr-adversarial",
        traceId: "8012c2e5f5f34c37b724355bc46c48a6",
        duration: "0.36 ms",
        spans: 2,
        tokens: 0,
      },
    ],
  };
  writeFileSync(path.join(root, "public", "live-traces.json"), `${JSON.stringify(liveIndex, null, 2)}\n`);
  const docs = path.join(root, "docs");
  mkdirSync(docs, { recursive: true });
  writeFileSync(path.join(docs, "replay.html"), html);
  copyFileSync(path.join(root, "public", "benchmark.json"), path.join(docs, "benchmark.json"));
  copyFileSync(path.join(root, "public", "replay-snapshot.json"), path.join(docs, "replay-snapshot.json"));
  copyFileSync(path.join(root, "public", "live-traces.json"), path.join(docs, "live-traces.json"));
  copyFileSync(path.join(root, "public", "favicon.svg"), path.join(docs, "favicon.svg"));
  for (const dir of [path.join(root, "public", "screenshots"), path.join(docs, "screenshots")]) {
    mkdirSync(dir, { recursive: true });
  }
  const shots = path.join(root, "screenshots");
  for (const name of readdirSync(shots)) {
    if (!name.endsWith(".png")) continue;
    const from = path.join(shots, name);
    copyFileSync(from, path.join(root, "public", "screenshots", name));
    copyFileSync(from, path.join(docs, "screenshots", name));
  }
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
