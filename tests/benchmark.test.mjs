import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { summarizeBenchmark } from "../src/bench.mjs";
import { recordToolFailure } from "../src/tools.mjs";
import { compareVersions } from "../src/harness.mjs";

const NUMERIC = [
  "scenarioCount",
  "medianDurationMs",
  "p95DurationMs",
  "meanSpanCount",
  "toolErrorRate",
  "silentToolFailures",
  "inputTokens",
  "outputTokens",
  "estimatedUsd",
];

describe("dry-run benchmark", () => {
  it("has one finite row per version and does not invent cached tokens", () => {
    const bench = summarizeBenchmark(compareVersions());
    assert.deepEqual(
      bench.versions.map((row) => row.version),
      ["v1.0", "v2.0", "v3.0"],
    );
    for (const row of bench.versions) {
      for (const key of NUMERIC) {
        assert.equal(Number.isFinite(row[key]), true, `${row.version} ${key}`);
      }
      assert.equal(row.cachedTokens, "not recorded");
      assert.equal(row.scenarioCount, 8);
    }
    assert.equal(bench.cachedTokens, "not recorded");
    assert.equal(bench.rates.inputUsdPerMillion, 0.3);
    assert.equal(bench.rates.outputUsdPerMillion, 2.5);
    assert.equal(bench.rates.cachedInputUsdPerMillion, 0.03);
  });

  it("keeps the committed benchmark file aligned with the harness", () => {
    const saved = JSON.parse(
      readFileSync(new URL("../demo/benchmark.json", import.meta.url), "utf8"),
    );
    const fresh = summarizeBenchmark(compareVersions());
    assert.deepEqual(saved.versions, fresh.versions);
  });
});

describe("tool failures", () => {
  it("marks the span as an error and reports the exception", () => {
    const span = {
      status: null,
      attributes: {},
      setStatus(value) {
        this.status = value;
      },
      setAttribute(key, value) {
        this.attributes[key] = value;
      },
    };
    const seen = [];
    const error = new Error("Pagume 6 is not a valid day");
    error.name = "InvalidEthiopianDateError";
    const payload = recordToolFailure(span, error, (err) => seen.push(err));
    assert.deepEqual(span.status, { code: 2, message: "internal_error" });
    assert.equal(span.attributes["error.type"], "InvalidEthiopianDateError");
    assert.equal(seen.length, 1);
    assert.equal(payload.ok, false);
    assert.equal(payload.error.name, "InvalidEthiopianDateError");
  });
});
describe("replay copies", () => {
  it("keeps public and docs replay identical and parses both JSON blocks", () => {
    const pub = readFileSync(new URL("../public/replay.html", import.meta.url), "utf8");
    const docs = readFileSync(new URL("../docs/replay.html", import.meta.url), "utf8");
    assert.equal(pub, docs);
    for (const html of [pub, docs]) {
      const blocks = html.matchAll(
        /<script type="application\/json" id="([^"]+)">([\s\S]*?)<\/script>/g,
      );
      let count = 0;
      for (const match of blocks) {
        JSON.parse(match[2]);
        count += 1;
      }
      assert.equal(count, 2);
      assert.equal(html.includes("$0.30"), true);
      assert.equal(html.includes("$2.50"), true);
      assert.equal(html.includes("gemini-3.5-flash-lite"), true);
      assert.equal(html.includes("openai/gpt-oss-120b"), true);
      assert.equal(html.includes("</script>.50"), false);
      assert.equal(html.includes("gen_ai.execute_tool"), true);
      assert.equal(html.includes("6.7% (1/15)"), true);
      assert.equal(html.includes("6.3% (1/16)"), true);
      assert.equal(html.includes("https://github.com/aminmohammed2k7-lgtm/cardiac-agent-tracer"), true);
      assert.equal(html.includes("Dry-run median ms"), true);
      assert.equal(html.includes("PII leaks"), true);
      assert.equal(html.includes("Dark theme"), true);
      assert.equal(html.includes('host !== "sentry.io" && !host.endsWith(".sentry.io")'), true);
      assert.equal(html.includes("en-diet-staircase"), true);
      assert.equal(html.includes("om-visit-window"), true);
      assert.equal(html.includes("screenshots/01-live-traces-overview.png"), true);
      assert.equal(html.includes("Gemini USD / 1,000"), true);
      assert.equal(html.includes("$1.95"), true);
      assert.equal(html.includes("ac70daed68ee4f658795ec9ef1b706ca"), true);
      assert.equal(html.includes("35cb9be71cd645678dfc9436aba71ccc"), true);
      assert.equal(html.includes("8012c2e5f5f34c37b724355bc46c48a6"), true);
    }
  });
});
describe("dash characters", () => {
  it("keeps replay.html and the Care Desk free of em and en dashes", () => {
    const files = [
      "public/replay.html",
      "docs/replay.html",
      "replay/console.html",
      "src/components/care-desk.tsx",
      "README.md",
      "docs/devto-draft.md",
      "docs/live-capture.md",
      "demo/sentry_traces.txt",
    ];
    for (const file of files) {
      const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.equal(text.includes("\u2014"), false, `${file} has an em dash`);
      assert.equal(text.includes("\u2013"), false, `${file} has an en dash`);
    }
  });
});
