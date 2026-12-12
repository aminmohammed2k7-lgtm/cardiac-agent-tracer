// @ts-nocheck Dose logs are plain objects. tests/core-tools.test.mjs covers them.
/**
 * 12-month benzathine penicillin G adherence from a synthetic dose log.
 * Rate = received / expected. >= 80% is good; below 80% is at-risk.
 */

import { diffGregorianDays, parseGregorianIso } from "./ethiopian-calendar.mjs";

export class AdherenceInputError extends Error {
  constructor(message, hint = null) {
    super(message);
    this.name = "AdherenceInputError";
    this.hint = hint;
  }
}

function requireIso(value, label) {
  try {
    parseGregorianIso(value);
  } catch {
    throw new AdherenceInputError(`${label} must be a Gregorian YYYY-MM-DD.`, { value });
  }
  return value;
}

/**
 * @param {Array<{ id?: string, scheduled: string, received?: string | null }>} log
 * @param {{ windowStart?: string, windowEnd?: string, lateAfterDays?: number, asOf?: string }} [options]
 */
export function summarizeAdherence(log, options = {}) {
  if (!Array.isArray(log) || log.length === 0) {
    throw new AdherenceInputError("Adherence log must be a non-empty array of scheduled doses.", {
      expectedShape: "{ id, scheduled, received }",
    });
  }

  const lateAfterDays = options.lateAfterDays ?? 3;
  if (!Number.isInteger(lateAfterDays) || lateAfterDays < 0) {
    throw new AdherenceInputError("lateAfterDays must be a non-negative integer.");
  }

  const normalized = log.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new AdherenceInputError(`Dose entry ${index} is not an object.`);
    }
    const scheduled = requireIso(entry.scheduled, `scheduled on entry ${index}`);
    let received = entry.received ?? null;
    if (received === "") received = null;
    if (received != null) received = requireIso(received, `received on entry ${index}`);
    return {
      id: entry.id ?? `dose-${index + 1}`,
      scheduled,
      received,
    };
  });

  const scheduledDates = normalized.map((e) => e.scheduled).sort();
  const windowEnd = options.windowEnd ?? options.asOf ?? scheduledDates[scheduledDates.length - 1];
  const windowStart = options.windowStart ?? shiftBackOneYear(windowEnd);
  requireIso(windowStart, "windowStart");
  requireIso(windowEnd, "windowEnd");
  if (diffGregorianDays(windowEnd, windowStart) < 0) {
    throw new AdherenceInputError("windowEnd is before windowStart.", { windowStart, windowEnd });
  }

  const inWindow = normalized.filter((entry) => {
    return (
      diffGregorianDays(entry.scheduled, windowStart) >= 0 &&
      diffGregorianDays(windowEnd, entry.scheduled) >= 0
    );
  });

  if (inWindow.length === 0) {
    throw new AdherenceInputError("No scheduled doses fall inside the 12-month window.", {
      windowStart,
      windowEnd,
    });
  }

  const flags = [];
  let received = 0;
  let missed = 0;
  let late = 0;

  for (const entry of inWindow) {
    if (entry.received == null) {
      missed += 1;
      flags.push({
        id: entry.id,
        kind: "missed",
        scheduled: entry.scheduled,
        received: null,
        daysLate: null,
      });
      continue;
    }
    received += 1;
    const daysLate = diffGregorianDays(entry.received, entry.scheduled);
    if (daysLate > lateAfterDays) {
      late += 1;
      flags.push({
        id: entry.id,
        kind: "late",
        scheduled: entry.scheduled,
        received: entry.received,
        daysLate,
      });
    }
  }

  const expected = inWindow.length;
  const rate = received / expected;
  const classification = rate >= 0.8 ? "good" : "at-risk";
  const ratePct = Math.round(rate * 1000) / 10;

  return {
    window: { start: windowStart, end: windowEnd, lateAfterDays },
    expected,
    received,
    missed,
    late,
    rate,
    ratePct,
    classification,
    flags,
    headline: `${received}/${expected} (${ratePct}%) - ${classification}`,
  };
}

function shiftBackOneYear(iso) {
  const year = Number(iso.slice(0, 4)) - 1;
  const month = iso.slice(5, 7);
  const day = iso.slice(8, 10);
  const candidate = `${year}-${month}-${day}`;
  try {
    parseGregorianIso(candidate);
    return candidate;
  } catch {
    return `${year}-${month}-28`;
  }
}
