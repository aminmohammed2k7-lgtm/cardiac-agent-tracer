import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { recordToolFailure, sanitizeToolTelemetry } from "../src/tools.mjs";

describe("failed tool spans", () => {
  it("sets an error status and forwards the exception", () => {
    const calls = [];
    const span = {
      setStatus(status) {
        calls.push(["status", status]);
      },
      setAttribute(key, value) {
        calls.push(["attr", key, value]);
      },
    };
    const error = Object.assign(new Error("Pagume 6 is not a day"), { name: "InvalidEthiopianDateError" });
    const seen = [];
    const payload = recordToolFailure(span, error, (err) => seen.push(err));
    assert.deepEqual(calls[0], ["status", { code: 2, message: "internal_error" }]);
    assert.deepEqual(calls[1], ["attr", "error.type", "InvalidEthiopianDateError"]);
    assert.equal(seen[0], error);
    assert.equal(payload.ok, false);
    assert.equal(payload.error.name, "InvalidEthiopianDateError");
  });
});

describe("tool telemetry", () => {
  it("keeps the synthetic fixture on v1 and v2 and redacts it on v3", () => {
    const raw = "Synthetic Fixture +251-000-000-000 HID-FIXTURE-08";
    assert.equal(sanitizeToolTelemetry(raw, "v1.0"), raw);
    assert.equal(sanitizeToolTelemetry(raw, "v2.0"), raw);
    assert.equal(sanitizeToolTelemetry(raw, "v3.0").includes("Synthetic Fixture"), false);
    assert.equal(sanitizeToolTelemetry(raw, "v3.0").includes("+251-000-000-000"), false);
  });
});
describe("judge text", () => {
  it("keeps replay samples and README captions free of forbidden names", () => {
    const replay = readFileSync(new URL("../public/replay.html", import.meta.url), "utf8");
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    for (const text of [replay, readme]) {
      assert.equal(text.includes("BreathBridge"), false);
      assert.equal(text.includes("Export from Grok"), false);
      assert.equal(text.includes("\u2014"), false);
      assert.equal(text.includes("\u2013"), false);
    }
    for (const id of [
      "ac70daed68ee4f658795ec9ef1b706ca",
      "35cb9be71cd645678dfc9436aba71ccc",
      "8012c2e5f5f34c37b724355bc46c48a6",
    ]) {
      assert.equal(replay.includes(id), true);
    }
    assert.equal(replay.includes('"v1.0"'), true);
    assert.equal(replay.includes('"v2.0"'), true);
    assert.equal(replay.includes('"v3.0"'), true);
    for (const caption of ["AI Agents overview", "Broken waterfall", "Fixed waterfall", "Conversations"]) {
      assert.equal(readme.includes(caption), true);
    }
  });
});
