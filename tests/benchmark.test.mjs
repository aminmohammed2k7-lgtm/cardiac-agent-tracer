import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { summarizeBenchmark } from "../src/bench.mjs";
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
    const saved = JSON.parse(readFileSync(new URL("../demo/benchmark.json", import.meta.url), "utf8"));
    const fresh = summarizeBenchmark(compareVersions());
    assert.deepEqual(saved.versions, fresh.versions);
  });
});

describe("dash characters", () => {
  it("keeps replay.html and the Care Desk free of em and en dashes", () => {
    const files = ["public/replay.html", "src/components/care-desk.tsx"];
    for (const file of files) {
      const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.equal(text.includes("\u2014"), false, `${file} has an em dash`);
      assert.equal(text.includes("\u2013"), false, `${file} has an en dash`);
    }
  });
});
