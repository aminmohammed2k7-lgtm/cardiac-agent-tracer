import * as Sentry from "@sentry/node";
import dotenv from "dotenv";
import { redactPii } from "../packages/core-tools/safety-pii-guard.mjs";
import { stampModelCost } from "./usage.mjs";

dotenv.config();

/** Counts envelopes Sentry actually delivered, so a live run can report transport errors. */
export const transportStats = { sent: 0, ok: 0, errors: 0, byType: {} };

/** Sentry release tags for the three agent versions: `1.0`, `2.0`, `3.0`. */
export function sentryRelease(version = process.env.AGENT_VERSION || "v3.0") {
  const raw = String(version).replace(/^v/i, "");
  return raw === "1.0" || raw === "2.0" || raw === "3.0" ? raw : "3.0";
}

function scrubInPlace(value, seen) {
  if (typeof value !== "object" || value === null) return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const item = value[index];
      if (typeof item === "string") value[index] = redactPii(item).text;
      else scrubInPlace(item, seen);
    }
    return;
  }
  for (const key of Object.keys(value)) {
    const item = value[key];
    if (typeof item === "string") value[key] = redactPii(item).text;
    else scrubInPlace(item, seen);
  }
}

/** Strips phones and hospital IDs unless ALLOW_UNREDACTED_FIXTURE_LEAK=1. */
export function scrubSentryEvent(event) {
  if (!event || process.env.ALLOW_UNREDACTED_FIXTURE_LEAK === "1") return event;
  scrubInPlace(event, new WeakSet());
  return event;
}

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  transport: (options) => {
    const inner = Sentry.makeNodeTransport(options);
    return {
      send: async (envelope) => {
        transportStats.sent += 1;
        for (const item of envelope[1]) {
          const type = item[0].type;
          transportStats.byType[type] = (transportStats.byType[type] || 0) + 1;
        }
        try {
          const res = await inner.send(envelope);
          if (res?.statusCode && res.statusCode >= 200 && res.statusCode < 300) transportStats.ok += 1;
          else transportStats.errors += 1;
          return res;
        } catch (error) {
          transportStats.errors += 1;
          throw error;
        }
      },
      flush: (timeout) => inner.flush(timeout),
    };
  },
  tracesSampleRate: 1.0,
  release: sentryRelease(),
  dataCollection: { genAI: { inputs: true, outputs: true } },
  beforeSendSpan(span) {
    return stampModelCost(span);
  },
  beforeSend(event) {
    return scrubSentryEvent(event);
  },
  beforeSendTransaction(event) {
    return scrubSentryEvent(event);
  },
  integrations: [Sentry.groqIntegration(), Sentry.googleGenAIIntegration()],
});

export { Sentry };
