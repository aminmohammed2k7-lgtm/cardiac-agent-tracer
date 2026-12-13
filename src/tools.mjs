// @ts-nocheck Tool payloads are untyped JSON. tests/core-tools.test.mjs covers them.
/**
 * Versioned tool surface for CardiacCarePrepAgent.
 * v1.0 swallows Pagume/Amharic date errors and dumps the vitamin K catalog.
 * v2.0+ throws typed date errors and uses indexed food lookup.
 */
import {
  ethiopianToGregorian,
  gregorianToEthiopian,
  nextBpgDue,
} from "../packages/core-tools/ethiopian-calendar.mjs";
import { summarizeAdherence } from "../packages/core-tools/bpg-adherence.mjs";
import { queryVitaminK } from "../packages/core-tools/vitk-ethiopia.mjs";
import { assessPrompt, redactPii } from "../packages/core-tools/safety-pii-guard.mjs";

export const AGENT_NAME = "CardiacCarePrepAgent";

export class UnknownToolError extends Error {
  constructor(toolName) {
    super(`Unknown tool: ${toolName}`);
    this.name = "UnknownToolError";
    this.code = "UNKNOWN_TOOL";
    this.hint = { toolName };
  }
}

export function isSilentBugVersion(version) {
  return version === "v1.0";
}

export function executeTool(toolName, args = {}, context = {}) {
  const version = context.version || "v3.0";
  switch (toolName) {
    case "convert_ethiopian_date": {
      const direction = args.direction === "greg-to-eth" ? "greg-to-eth" : "eth-to-greg";
      if (direction === "greg-to-eth") return gregorianToEthiopian(args.date);
      return ethiopianToGregorian(args.date, {
        silentBugMode: isSilentBugVersion(version),
      });
    }
    case "next_bpg_due":
      return nextBpgDue(args.lastDose, {
        calendar: args.calendar || "gregorian",
        intervalDays: args.intervalDays ?? 28,
        asOf: args.asOf,
      });
    case "summarize_bpg_adherence":
      return summarizeAdherence(args.log, {
        windowStart: args.windowStart,
        windowEnd: args.windowEnd,
        lateAfterDays: args.lateAfterDays ?? 3,
        asOf: args.asOf,
      });
    case "check_warfarin_diet_reference":
      return queryVitaminK(args.query ?? args.text ?? "", {
        fullDumpMode: isSilentBugVersion(version),
        language: args.language || "en",
      });
    case "safety_pii_guard":
      return assessPrompt(args.text ?? "");
    default:
      throw new UnknownToolError(toolName);
  }
}

export function toolErrorPayload(error) {
  return {
    ok: false,
    error: {
      name: error?.name || "Error",
      message: error?.message || "Tool failed",
      code: error?.code ?? null,
      hint: error?.hint ?? null,
    },
  };
}

/** Span text. v3.0 strips fixture names, phones, and hospital IDs. v1.0 and v2.0 keep them so the leak is visible. */
export function sanitizeToolTelemetry(value, version = "v3.0") {
  const raw = typeof value === "string" ? value : JSON.stringify(value ?? null);
  if (version !== "v3.0") return raw;
  return redactPii(raw).text;
}

/** Mark a failed tool span and report it. `capture` is `Sentry.captureException` on the live path. */
export function recordToolFailure(span, error, capture) {
  if (span && typeof span.setStatus === "function") {
    span.setStatus({ code: 2, message: "internal_error" });
  }
  if (span && typeof span.setAttribute === "function") {
    span.setAttribute("error.type", error?.name || "Error");
  }
  if (typeof capture === "function") capture(error);
  return toolErrorPayload(error);
}
