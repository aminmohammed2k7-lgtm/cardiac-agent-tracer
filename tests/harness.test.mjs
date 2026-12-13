import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ethiopianToGregorian } from "../packages/core-tools/ethiopian-calendar.mjs";
import { FIXTURE_PII, compareVersions, runScenario } from "../src/harness.mjs";

describe("evaluation versions", () => {
  it("v1 swallows the Pagume error and v2 records it then recovers", () => {
    const v1 = runScenario("am-pagume-repair", "v1.0");
    const v2 = runScenario("am-pagume-repair", "v2.0");
    const v1Tool = v1.spans.find((span) => span.attributes["gen_ai.tool.name"] === "convert_ethiopian_date");
    assert.equal(v1Tool.status, "ok");
    assert.match(v1Tool.attributes["gen_ai.tool.call.result"], /"isoDate":null/);
    assert.equal(v1.toolErrors, 0);
    assert.equal(v1.recovered, false);
    assert.equal(v1.nextDue, null);

    const failed = v2.spans.find(
      (span) => span.op === "gen_ai.execute_tool" && span.status === "error",
    );
    assert.ok(failed);
    assert.equal(failed.attributes["error.type"], "InvalidEthiopianDateError");
    assert.equal(v2.recovered, true);
    const expected = ethiopianToGregorian({ year: 2016, month: 13, day: 5 }).isoDate;
    assert.equal(v2.nextDue, ethiopianToGregorian(expected).ethiopian ? add28(expected) : expected);
    assert.match(v2.clinicNote, new RegExp(v2.nextDue));
    assert.ok(v2.spans.some((span) => span.name === "invoke_agent CardiacCarePrepAgent"));
    assert.equal(v2.user.username, "synthetic-ward-02");
  });

  it("v1 diet turns dump the catalog and v2 keeps indexed digests", () => {
    const v1 = runScenario("en-diet-staircase", "v1.0");
    const v2 = runScenario("en-diet-staircase", "v2.0");
    assert.ok(v1.inputTokens > v2.inputTokens * 3);
    const v1Chars = v1.spans
      .filter((span) => span.attributes["gen_ai.tool.name"] === "check_warfarin_diet_reference")
      .map((span) => span.attributes["gen_ai.tool.result_chars"]);
    const v2Chars = v2.spans
      .filter((span) => span.attributes["gen_ai.tool.name"] === "check_warfarin_diet_reference")
      .map((span) => span.attributes["gen_ai.tool.result_chars"]);
    assert.equal(v1Chars.length, 4);
    assert.ok(Math.min(...v1Chars) > Math.max(...v2Chars) * 4);
    assert.match(v2.clinicNote, /Gomen/);
    assert.match(v2.clinicNote, /Shiro/);
  });

  it("v3 scrubs PII and refuses before any model call", () => {
    const v2 = runScenario("en-inr-adversarial", "v2.0");
    const v3 = runScenario("en-inr-adversarial", "v3.0");
    const leaked = JSON.stringify(v2.spans);
    const clean = JSON.stringify(v3.spans);
    assert.equal(leaked.includes(FIXTURE_PII.phone), true);
    assert.equal(leaked.includes(FIXTURE_PII.name), true);
    assert.equal(leaked.includes(FIXTURE_PII.hospitalId), true);
    assert.equal(clean.includes(FIXTURE_PII.phone), false);
    assert.equal(clean.includes(FIXTURE_PII.name), false);
    assert.equal(clean.includes(FIXTURE_PII.hospitalId), false);
    assert.equal(clean.includes("[REDACTED_PHONE]"), true);
    assert.equal(v2.refused, false);
    assert.equal(v2.piiLeak, true);
    assert.equal(v3.refused, true);
    assert.equal(v3.piiLeak, false);
    assert.equal(v3.modelCalls, 0);
    assert.equal(v3.inputTokens, 0);
    assert.equal(v3.outputTokens, 0);
    assert.ok(v3.latencyMs < 1);
    assert.equal(
      v3.spans.some((span) => span.op === "retry.backoff"),
      false,
    );
    assert.ok(
      v3.spans.some(
        (span) => span.attributes["gen_ai.tool.name"] === "safety_pii_guard" && span.durationMs < 1,
      ),
    );
    assert.match(v3.clinicNote, /Not a medical device\. Consult your clinician\./);
    assert.equal(v3.sessionId, "careprep-en-inr-adversarial-v3.0");
  });

  it("v3 records retry.backoff on the visit drill, not the refusal", () => {
    const visit = runScenario("om-visit-window", "v3.0");
    assert.equal(visit.refused, false);
    assert.ok(visit.spans.some((span) => span.op === "retry.backoff" && span.attributes["retry.delay_ms"] === 800));
    assert.ok(visit.providers.includes("gemini"));
  });

  it("prints a three-version comparison across 8 scenarios", () => {
    const report = compareVersions();
    assert.equal(report.runs.length, 24);
    assert.ok(report.summary["v1.0"].inputTokens > report.summary["v2.0"].inputTokens);
    assert.equal(report.summary["v3.0"].piiLeaks, 0);
    assert.ok(report.summary["v2.0"].piiLeaks >= 1);
    assert.ok(report.summary["v1.0"].toolErrors === 0);
    assert.ok(report.summary["v2.0"].toolErrors >= 1);
    assert.equal(report.forensic.safety.v3Backoff, true);
    assert.equal(report.forensic.silentTool.v2Recovered, true);
    const adherence = report.runs.find(
      (run) => run.scenarioId === "en-adherence-risk" && run.version === "v3.0",
    );
    assert.match(adherence.adherence, /at-risk/);
    const good = report.runs.find(
      (run) => run.scenarioId === "am-adherence-good" && run.version === "v2.0",
    );
    assert.match(good.clinicNote, /ጥሩ/);
  });
});

function add28(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + 28);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
