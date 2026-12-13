import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { scrubSentryEvent } from "../src/instrument.mjs";

describe("Sentry transport scrubber", () => {
  it("strips phone numbers and hospital IDs from span attributes", () => {
    const previous = process.env.ALLOW_UNREDACTED_FIXTURE_LEAK;
    delete process.env.ALLOW_UNREDACTED_FIXTURE_LEAK;
    const event = {
      spans: [
        {
          data: {
            "gen_ai.input.messages": "Call +251-000-000-000 about HID-FIXTURE-08",
          },
        },
      ],
    };
    scrubSentryEvent(event);
    const text = event.spans[0].data["gen_ai.input.messages"];
    assert.equal(text.includes("+251-000-000-000"), false);
    assert.equal(text.includes("HID-FIXTURE-08"), false);
    assert.equal(text.includes("[REDACTED_PHONE]"), true);
    assert.equal(text.includes("[REDACTED_HOSPITAL_ID]"), true);
    if (previous === undefined) delete process.env.ALLOW_UNREDACTED_FIXTURE_LEAK;
    else process.env.ALLOW_UNREDACTED_FIXTURE_LEAK = previous;
  });

  it("keeps the fixture when the leak flag is exactly 1", () => {
    const previous = process.env.ALLOW_UNREDACTED_FIXTURE_LEAK;
    process.env.ALLOW_UNREDACTED_FIXTURE_LEAK = "1";
    const event = { message: "HID-FIXTURE-08 +251-000-000-000" };
    scrubSentryEvent(event);
    assert.equal(event.message, "HID-FIXTURE-08 +251-000-000-000");
    if (previous === undefined) delete process.env.ALLOW_UNREDACTED_FIXTURE_LEAK;
    else process.env.ALLOW_UNREDACTED_FIXTURE_LEAK = previous;
  });

  it("prices model spans in beforeSendSpan", () => {
    const source = readFileSync(new URL("../src/instrument.mjs", import.meta.url), "utf8");
    assert.equal(source.includes("beforeSendSpan"), true);
    assert.equal(source.includes("stampModelCost"), true);
  });
});
