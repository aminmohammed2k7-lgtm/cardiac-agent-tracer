import * as Sentry from "@sentry/node";
import dotenv from "dotenv";

dotenv.config();

/** Counts envelopes Sentry actually delivered, so a live run can report transport errors. */
export const transportStats = { sent: 0, ok: 0, errors: 0, byType: {} };

/** Sentry release tags for the three agent versions: `1.0`, `2.0`, `3.0`. */
export function sentryRelease(version = process.env.AGENT_VERSION || "v3.0") {
  const raw = String(version).replace(/^v/i, "");
  return raw === "1.0" || raw === "2.0" || raw === "3.0" ? raw : "3.0";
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
  integrations: [Sentry.groqIntegration(), Sentry.googleGenAIIntegration()],
});

export { Sentry };
