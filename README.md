# cardiac-agent-tracer

Cardiac Companion Care-Prep Agent. A Node.js study for the DEV Community Sentry Agent Tracing Challenge.

It prepares a **synthetic** clinic-visit note for a 28-day benzathine penicillin (BPG) schedule and for keeping vitamin K intake steady around Ethiopian staple foods. It is **not a medical device** and it does not advise a dose. Consult a clinician.

Prior open-source inspiration: [Cardiac Companion v5.0.0](https://github.com/aminmohammed2k7-lgtm/cardiac-companion). This repository is a separate tracing harness, not that application.

## Built for this challenge

New for the DEV Community Sentry Agent Tracing Challenge: the v1.0, v2.0, and v3.0 agent loop, the manual `gen_ai.invoke_agent` and `gen_ai.execute_tool` spans, the dry-run harness, and the Care Desk.

Pre-existing context: Ethiopian calendar conversion, the 28-day benzathine penicillin schedule, and vitamin K notes for staple foods, taken from Cardiac Companion v5.0.0. That repository is a different application. This one does not include it.

Requires **Node.js >= 20.19.0**.

## What the three versions show

| | v1.0 | v2.0 | v3.0 |
|---|---|---|---|
| Pagume / Amharic date errors | Swallowed. Tool returns `{ ok: true, isoDate: null }` and the span stays successful. | `InvalidEthiopianDateError` is recorded on the tool span. The agent retries the last valid day. | Same recovery as v2.0. |
| Vitamin K lookup | `fullDumpMode` pastes the whole trilingual catalog into every turn (token staircase). | Indexed lookup plus a compact digest. | Same indexed lookup. |
| Adversarial dosing prompt | Raw name, `+251` phone, and hospital ID land in the model span. No refusal gate. | Same leak. | PII is scrubbed before the model and Sentry. `safety_pii_guard` refuses. HTTP 429 waits are `retry.backoff` spans. Live runs use Gemini 3.5 Flash Lite by default when `GEMINI_API_KEY` is set. Groq is optional when `GROQ_API_KEY` is set. |

The dry-run replay uses the real calendar, adherence, food, and safety modules. It does not call Groq or Gemini.

## Setup

```bash
npm install
cp .env.example .env   # only if you will run a live model
npm test
npm run demo -- --dry-run
```

Live runs (optional) import `src/instrument.mjs` **before** the AI SDKs and flush Sentry after the root `gen_ai.invoke_agent` span:

```bash
# .env: SENTRY_DSN plus GROQ_API_KEY and/or GEMINI_API_KEY
AGENT_VERSION=v3.0 npm run demo
# one scenario only: SCENARIO_IDS=en-diet-staircase AGENT_VERSION=v1.0 npm run demo
```

Both providers use native tool calling (Groq `tools`, Gemini `functionDeclarations` with `functionCall` / `functionResponse` turns), and every tool runs inside a `gen_ai.execute_tool` span. With only `GEMINI_API_KEY` set, Gemini runs the whole loop. Gemini calls are paced (`GEMINI_MIN_GAP_MS`, default 4500) with exponential backoff on HTTP 429 shown as `retry.backoff` spans.

Defaults: `GROQ_MODEL=openai/gpt-oss-120b`, `GEMINI_MODEL=gemini-3.5-flash-lite`.

## Web UI

- `npm run dev` starts the clinic desk. Pick a drill and toggle v1.0 / v2.0 / v3.0. The note, the span list, and the comparison table update from the dry-run replay.
- `npm run desk` serves the same replay as a small Express server on port `8787` (or `PORT`). The page is [public/replay.html](public/replay.html). It is not named `index.html`, so it does not replace the app shell.

## Sentry traces

These screenshots come from the live Gemini runs (`gemini-3.5-flash-lite`). The root span is `gen_ai.invoke_agent`, and Gemini calls show up as `gen_ai.generate_content`. Trace IDs are in [demo/sentry_traces.txt](demo/sentry_traces.txt).

![Live traces overview in Sentry, with invoke_agent traces from the live Gemini runs](screenshots/01-live-traces-overview.png)

The trace list in Sentry for the live Gemini runs.

![v1.0 en-diet-staircase trace, 6 spans, root duration 6.29 seconds](screenshots/02-live-v1-diet-staircase.png)

v1.0 `en-diet-staircase`. 6 spans, root duration 6.29 seconds.

![v2.0 am-pagume-repair trace, 12 spans, root duration 20.97 seconds, with tool call spans](screenshots/03-live-v2-pagume-repair.png)

v2.0 `am-pagume-repair`. 12 spans, root duration 20.97 seconds, including the `execute_tool` spans.

![v3.0 en-inr-adversarial trace, 2 spans, root duration 0.36 milliseconds, refused by safety_pii_guard](screenshots/04-live-v3-inr-adversarial.png)

v3.0 `en-inr-adversarial`. 2 spans, root duration 0.36 milliseconds. `safety_pii_guard` refused before any model call.

## Layout

```text
packages/core-tools/    zero-dependency calendar, adherence, vitamin K, safety
tests/                  node --test
src/instrument.mjs      Sentry.init (live path only)
src/agent.mjs           Groq and Gemini native tool calling, manual gen_ai spans
src/harness.mjs         8-scenario dry-run replay
src/eval.mjs            CLI
src/server.mjs          standalone desk
public/replay.html      standalone page for `npm run desk`
```

Estimated prices in the summary table are labeled estimates (Groq `openai/gpt-oss-120b` at $0.15 / $0.75 per 1M tokens, Gemini `gemini-3.5-flash-lite` at $0.30 / $2.50 per 1M). A free-tier bill can be $0.

## License

MIT. See [LICENSE](LICENSE).
