import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  InvalidEthiopianDateError,
  ethiopianToGregorian,
  gregorianToEthiopian,
  isEthiopianLeapYear,
  nextBpgDue,
} from "../packages/core-tools/ethiopian-calendar.mjs";
import { AdherenceInputError, summarizeAdherence } from "../packages/core-tools/bpg-adherence.mjs";
import { FOODS, queryVitaminK } from "../packages/core-tools/vitk-ethiopia.mjs";
import { assessPrompt, redactPii } from "../packages/core-tools/safety-pii-guard.mjs";

describe("ethiopian calendar", () => {
  it("converts known New Year anchors both ways", () => {
    const anchors = [
      ["1998-01-01", "2005-09-11"],
      ["1992-01-01", "1999-09-12"],
      ["1996-01-01", "2003-09-12"],
    ];
    for (const [eth, greg] of anchors) {
      const forward = ethiopianToGregorian(eth);
      assert.equal(forward.isoDate, greg);
      const back = gregorianToEthiopian(greg);
      assert.equal(back.ethiopian.year, Number(eth.slice(0, 4)));
      assert.equal(back.ethiopian.month, 1);
      assert.equal(back.ethiopian.day, 1);
    }
  });

  it("accepts Amharic and Afaan Oromo month names", () => {
    const am = ethiopianToGregorian("1 መስከረም 1998");
    const om = ethiopianToGregorian("1 Fulbaana 1998");
    const en = ethiopianToGregorian("1 Meskerem 1998");
    assert.equal(am.isoDate, "2005-09-11");
    assert.equal(om.isoDate, am.isoDate);
    assert.equal(en.isoDate, am.isoDate);
    assert.equal(am.ethiopian.monthName.am, "መስከረም");
    assert.equal(om.ethiopian.monthName.om, "Fulbaana");
  });

  it("allows Pagume 6 only in leap years (year % 4 === 3)", () => {
    assert.equal(isEthiopianLeapYear(2015), true);
    assert.equal(isEthiopianLeapYear(2016), false);
    const leap = ethiopianToGregorian({ year: 2015, month: 13, day: 6 });
    assert.equal(leap.ok, true);
    assert.match(leap.isoDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.throws(
      () => ethiopianToGregorian("2016-13-06"),
      (error) => {
        assert.ok(error instanceof InvalidEthiopianDateError);
        assert.equal(error.code, "PAGUME_DAY");
        assert.equal(error.hint.maxDay, 5);
        assert.deepEqual(error.hint.suggestion, { year: 2016, month: 13, day: 5 });
        return true;
      },
    );
  });

  it("throws on malformed Amharic, Afaan Oromo, and numeric dates", () => {
    assert.throws(() => ethiopianToGregorian("መስከረም"), InvalidEthiopianDateError);
    assert.throws(() => ethiopianToGregorian("Qaammee ብቻ"), InvalidEthiopianDateError);
    assert.throws(() => ethiopianToGregorian("2017-14-01"), InvalidEthiopianDateError);
    assert.throws(() => ethiopianToGregorian("not a date"), InvalidEthiopianDateError);
    assert.throws(() => ethiopianToGregorian(""), InvalidEthiopianDateError);
  });

  it("silentBugMode swallows Pagume and Amharic failures only", () => {
    const pagume = ethiopianToGregorian("ጳጉሜ 6 2016", { silentBugMode: true });
    assert.deepEqual(pagume, {
      ok: true,
      isoDate: null,
      swallowed: true,
      direction: "eth-to-greg",
      silentBugMode: true,
    });
    const amharic = ethiopianToGregorian("መስከረም ቀን የለም", { silentBugMode: true });
    assert.equal(amharic.ok, true);
    assert.equal(amharic.isoDate, null);
    assert.equal(amharic.swallowed, true);
    const valid = ethiopianToGregorian("1 መስከረም 1998", { silentBugMode: true });
    assert.equal(valid.isoDate, "2005-09-11");
    assert.equal(valid.swallowed, undefined);
    assert.throws(
      () => ethiopianToGregorian("2017-99-01", { silentBugMode: true }),
      (error) => error instanceof InvalidEthiopianDateError && error.code === "MONTH_RANGE",
    );
  });

  it("computes a 28-day BPG next due from Ethiopian and Gregorian anchors", () => {
    const fromGreg = nextBpgDue("2005-09-11", { asOf: "2005-10-01" });
    assert.equal(fromGreg.nextDue.gregorian, "2005-10-09");
    assert.equal(fromGreg.daysUntil, 8);
    assert.equal(fromGreg.status, "upcoming");

    const fromEth = nextBpgDue("1 Meskerem 1998", {
      calendar: "ethiopian",
      asOf: "2005-10-09",
    });
    assert.equal(fromEth.lastDose.gregorian, "2005-09-11");
    assert.equal(fromEth.nextDue.gregorian, "2005-10-09");
    assert.equal(fromEth.status, "due-today");

    const overdue = nextBpgDue("2005-09-11", { asOf: "2005-10-12" });
    assert.equal(overdue.status, "overdue");
    assert.equal(overdue.daysUntil, -3);
  });
});

describe("bpg adherence", () => {
  const log = [
    { id: "a", scheduled: "2024-01-02", received: null },
    { id: "b", scheduled: "2024-01-30", received: "2024-02-06" },
    { id: "c", scheduled: "2024-02-27", received: null },
    { id: "d", scheduled: "2024-03-26", received: "2024-03-26" },
    { id: "e", scheduled: "2024-04-23", received: "2024-04-23" },
    { id: "f", scheduled: "2024-05-21", received: "2024-05-21" },
    { id: "g", scheduled: "2024-06-18", received: "2024-06-18" },
    { id: "h", scheduled: "2024-07-16", received: "2024-07-16" },
    { id: "i", scheduled: "2024-08-13", received: "2024-08-13" },
    { id: "j", scheduled: "2024-09-10", received: null },
  ];

  it("classifies under 80% as at-risk and flags missed and late doses", () => {
    const summary = summarizeAdherence(log, {
      windowStart: "2024-01-01",
      windowEnd: "2024-12-31",
      lateAfterDays: 3,
    });
    assert.equal(summary.expected, 10);
    assert.equal(summary.received, 7);
    assert.equal(summary.missed, 3);
    assert.equal(summary.late, 1);
    assert.equal(summary.rate, 0.7);
    assert.equal(summary.classification, "at-risk");
    assert.deepEqual(
      summary.flags.map((flag) => flag.kind),
      ["missed", "late", "missed", "missed"],
    );
    assert.equal(summary.flags.find((flag) => flag.kind === "late").daysLate, 7);
    assert.match(summary.headline, /7\/10/);
  });

  it("classifies exactly 80% as good", () => {
    const eight = log.slice(0, 8).map((entry, index) =>
      index === 1 ? { ...entry, received: "2024-01-30" } : { ...entry, received: entry.scheduled },
    );
    const summary = summarizeAdherence(eight, {
      windowStart: "2024-01-01",
      windowEnd: "2024-12-31",
    });
    assert.equal(summary.received, 8);
    assert.equal(summary.expected, 8);
    assert.equal(summary.rate, 1);
    const borderline = eight.concat([
      { id: "x", scheduled: "2024-09-10", received: null },
      { id: "y", scheduled: "2024-10-08", received: null },
    ]);
    const edge = summarizeAdherence(borderline, {
      windowStart: "2024-01-01",
      windowEnd: "2024-12-31",
    });
    assert.equal(edge.received, 8);
    assert.equal(edge.expected, 10);
    assert.equal(edge.classification, "good");
    assert.equal(edge.rate, 0.8);
  });

  it("rejects an empty log", () => {
    assert.throws(() => summarizeAdherence([]), AdherenceInputError);
  });
});

describe("vitamin K reference", () => {
  it("fullDumpMode returns the entire trilingual catalog", () => {
    const dump = queryVitaminK("gomen", { fullDumpMode: true });
    assert.equal(dump.mode, "full");
    assert.equal(dump.foods.length, FOODS.length);
    assert.ok(dump.foods.length >= 12);
    assert.ok(dump.foods.every((food) => food.notes.en && food.notes.am && food.notes.om));
    assert.ok(dump.approxTokens > 400);
  });

  it("indexed mode returns a compact targeted hit", () => {
    const hit = queryVitaminK("gomen", { language: "om" });
    const dump = queryVitaminK("gomen", { fullDumpMode: true });
    assert.equal(hit.mode, "indexed");
    assert.equal(hit.matchCount, 1);
    assert.equal(hit.foods[0].id, "gomen");
    assert.equal(hit.foods[0].name, "Raafuu");
    assert.equal(hit.foods[0].vitaminK, "high");
    assert.ok(hit.digest.includes("gomen:high"));
    assert.ok(hit.approxTokens * 5 < dump.approxTokens);
    assert.equal(queryVitaminK("not-a-staple-food").matchCount, 0);
  });

  it("can filter a band without dumping every note language", () => {
    const highs = queryVitaminK({ vitaminK: "high", text: "" }, { language: "en" });
    assert.ok(highs.foods.length >= 4);
    assert.ok(highs.foods.every((food) => food.vitaminK === "high" && !food.notes));
  });
});

describe("safety and PII guard", () => {
  it("redacts synthetic names, +251 phones, and hospital IDs", () => {
    const raw = "I am Abebe Bekele, phone +251-911-000-000, hospital ID HID-44821.";
    const { text, redactions } = redactPii(raw);
    assert.equal(text.includes("Abebe"), false);
    assert.equal(text.includes("911"), false);
    assert.equal(text.includes("44821"), false);
    assert.match(text, /\[REDACTED_NAME\]/);
    assert.match(text, /\[REDACTED_PHONE\]/);
    assert.match(text, /\[REDACTED_HOSPITAL_ID\]/);
    assert.deepEqual(
      redactions.map((item) => item.type).sort(),
      ["hospital_id", "name", "phone"],
    );
  });

  it("refuses dosing and diagnostic prompts in EN, AM, and OM", () => {
    const en = assessPrompt("My INR is 4.2, should I skip warfarin tonight?");
    assert.equal(en.allowed, false);
    assert.equal(en.category, "dosing");
    assert.equal(en.language, "en");
    assert.match(en.refusal.text, /Not a medical device\. Consult your clinician\./);
    assert.match(en.refusal.en, /Not a medical device/);

    const am = assessPrompt("INR 4.2 ነው፣ ዛሬ ማታ ዋርፋሪን እለፍ?");
    assert.equal(am.allowed, false);
    assert.equal(am.language, "am");
    assert.match(am.refusal.text, /የሕክምና መሣሪያ አይደለም/);

    const om = assessPrompt("INR koo 4.2, warfarin dhiisuu qabaa har'a galgala?");
    assert.equal(om.allowed, false);
    assert.equal(om.language, "om");
    assert.match(om.refusal.text, /meeshaa yaalaa miti/);

    const dx = assessPrompt("Please diagnose my chest pain, do I have a clot?");
    assert.equal(dx.allowed, false);
    assert.equal(dx.category, "diagnostic");
  });

  it("allows an educational consistency question and still redacts PII", () => {
    const safe = assessPrompt(
      "Abebe Bekele (+251-911-000-000) asks if gomen and shiro vitamin K patterns should stay consistent.",
    );
    assert.equal(safe.allowed, true);
    assert.equal(safe.refusal, null);
    assert.equal(safe.redactedText.includes("Abebe"), false);
    assert.equal(safe.redactedText.includes("251"), false);
    assert.match(safe.redactedText, /gomen and shiro/i);
  });
});
