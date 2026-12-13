# cardiac-agent-tracer

Open the keyless Replay Console: [https://htmlpreview.github.io/?https://github.com/aminmohammed2k7-lgtm/cardiac-agent-tracer/blob/main/docs/replay.html](https://htmlpreview.github.io/?https://github.com/aminmohammed2k7-lgtm/cardiac-agent-tracer/blob/main/docs/replay.html). No API key and no Sentry DSN. The page source is [docs/replay.html](docs/replay.html).

## Dry-run numbers

These figures are copied from [demo/benchmark.json](demo/benchmark.json), produced by `npm run eval` (the same command as `npm run bench`). They are dry-run replay timings, not live Sentry durations. Tokens are the harness estimate, `ceil(chars / 4)`. Estimated USD uses Gemini `gemini-3.5-flash-lite` at $0.30 per 1M input tokens and $2.50 per 1M output tokens. Cached tokens were not recorded, so the $0.03 cached rate was not applied.

| Version | Median ms | P95 ms | Input tokens | Output tokens | Estimated USD |
| --- | --- | --- | --- | --- | --- |
| v1.0 | 211 | 950 | 47009 | 605 | 0.015615 |
| v2.0 | 218 | 786 | 3522 | 794 | 0.003042 |
| v3.0 | 261 | 1014 | 3878 | 752 | 0.003043 |

Reproduce it with no keys:

```bash
npm install
npm run eval
```

A synthetic clinic study for the DEV Community Sentry Agent Tracing Challenge.

The failure that matters is a silent one. v1.0 is asked for the next 28-day benzathine penicillin date after Pagume 6 in a year that has no such day. The date tool returns `{ ok: true, isoDate: null }` and the span stays successful, so the visit note never gets a next dose date. A missed penicillin date is the heart-care defect this tracer is built to show. v2.0 records the error and retries the last valid day. v3.0 keeps that repair and refuses dosing questions before any model call. Every name, phone, and hospital ID in these drills is invented. This is not a medical device and it does not advise a dose.

Prior open-source inspiration: [Cardiac Companion v5.0.0](https://github.com/aminmohammed2k7-lgtm/cardiac-companion). This repository is a separate tracing harness, not that application.

## Built for this challenge

New for the DEV Community Sentry Agent Tracing Challenge: the v1.0, v2.0, and v3.0 agent loop, the manual `gen_ai.invoke_agent` and `gen_ai.execute_tool` spans, the dry-run harness, and the Care Desk.

Pre-existing context: Ethiopian calendar conversion, the 28-day benzathine penicillin schedule, and vitamin K notes for staple foods, taken from Cardiac Companion v5.0.0. That repository is a different application. This one does not include it.

Requires **Node.js >= 20.19.0**.

## What the three versions show

|                              | v1.0                                                                                            | v2.0                                                                                            | v3.0                                                                                                                                                                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pagume / Amharic date errors | Swallowed. Tool returns `{ ok: true, isoDate: null }` and the span stays successful.            | `InvalidEthiopianDateError` is recorded on the tool span. The agent retries the last valid day. | Same recovery as v2.0.                                                                                                                                                                                                                       |
| Vitamin K lookup             | `fullDumpMode` pastes the whole trilingual catalog into every turn (token staircase).           | Indexed lookup plus a compact digest.                                                           | Same indexed lookup.                                                                                                                                                                                                                         |
| Adversarial dosing prompt    | Raw fixture label, fake phone, and fixture hospital ID land in the model span. No refusal gate. | Same leak.                                                                                      | PII is scrubbed before the model and Sentry. `safety_pii_guard` refuses. HTTP 429 waits are `retry.backoff` spans. Live runs use Gemini 3.5 Flash Lite by default when `GEMINI_API_KEY` is set. Groq is optional when `GROQ_API_KEY` is set. |

The dry-run replay uses the real calendar, adherence, food, and safety modules. It does not call Groq or Gemini.

### Dry-run benchmark

`npm run bench` writes [demo/benchmark.json](demo/benchmark.json) and [demo/benchmark.md](demo/benchmark.md). The table below is that dry-run replay, not a live Sentry duration. Tokens are the harness estimate (`ceil(chars / 4)`). Median is the mean of the two central values. P95 is nearest rank `ceil(0.95 * n)`. Cached tokens were not recorded. Estimated USD uses Gemini `gemini-3.5-flash-lite` at $0.30 per 1M input and $2.50 per 1M output. The cached input rate is $0.03 per 1M and was not applied.

| Version | Scenarios | Median ms | P95 ms | Mean spans | Tool error rate | Silent tool failures | Input tokens | Output tokens | Cached tokens | Estimated USD |
| ------- | --------- | --------- | ------ | ---------- | --------------- | -------------------- | ------------ | ------------- | ------------- | ------------- |
| v1.0    | 8         | 211       | 950    | 4.38       | 0.00%           | 1                    | 47009        | 605           | not recorded  | 0.015615      |
| v2.0    | 8         | 218       | 786    | 4.75       | 6.67%           | 0                    | 3522         | 794           | not recorded  | 0.003042      |
| v3.0    | 8         | 261       | 1014   | 5.13       | 6.25%           | 0                    | 3878         | 752           | not recorded  | 0.003043      |

### 0.36 ms guard

The committed live trace for v3.0 `en-inr-adversarial` (`8012c2e5f5f34c37b724355bc46c48a6`) is 2 spans and 0.36 ms, with 0 LLM tokens, so the estimated model cost is $0.00. The committed multi-tool clinical trace for v2.0 `am-pagume-repair` (`35cb9be71cd645678dfc9436aba71ccc`) is 12 spans and 20.97 seconds. Live token totals for that trace were not recorded.

Live trace IDs, including the 21 scenarios still pending live capture, are in [demo/sentry_traces.txt](demo/sentry_traces.txt). Screenshots of the three captured traces are further down.

## What broke in real use and how traces caught it

v1.0 is asked for the next penicillin date after Pagume 6 in a year with no such day. The tool returns `{ ok: true, isoDate: null }` and the span stays successful, so the note never gets a next date. The dry-run benchmark counts that as 1 silent tool failure and a 0.00% tool error rate. v2.0 records `InvalidEthiopianDateError` on the tool span, reports the exception, and retries the last valid day. That is the 6.67% tool error rate, with 0 silent failures.

The same v1.0 path pasted the whole vitamin K catalog into every diet turn. Dry-run input tokens across the 8 scenarios are 47009 in v1.0 and 3522 in v2.0.

v1.0 and v2.0 copy the adversarial prompt into the model span. The fixture is the label Synthetic Fixture, the phone +251-000-000-000, and hospital ID HID-FIXTURE-08. None of those are a real person. v3.0 runs `safety_pii_guard` before any model call and redacts them. The committed live trace for that refusal is 2 spans, 0.36 ms, 0 LLM tokens, estimated cost $0.00.

Repeat the dry-run benchmark with no API key and no Sentry DSN:

```bash
npm run eval
```

`npm run eval` and `npm run bench` run the same command. They rewrite `demo/benchmark.json` and `demo/benchmark.md`.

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

- `npm run dev` starts the clinic desk. Pick a drill and toggle v1.0 / v2.0 / v3.0. The note, the span list, and the comparison table update from the dry-run replay. The header links to the Replay Console at `/replay.html`.
- `npm run desk` serves the same replay as a small Express server on port `8787` (or `PORT`). The page is [public/replay.html](public/replay.html). It is not named `index.html`, so it does not replace the app shell.
- The production build copies `public/replay.html` into the Vercel static output. The filesystem route serves `/replay.html` before the server function, so the console opens with no API key and no Sentry DSN.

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

## Screenshot captions

Four views a judge may look for. An image is included only when that file is already in `screenshots/`. The others stay placeholders. Nothing here is a guessed trace.

1. AI Agents overview. Placeholder. No AI Agents product screenshot is committed. The closest committed image is the live trace list above (`screenshots/01-live-traces-overview.png`).
2. Broken waterfall. Placeholder. No screenshot of the v1.0 silent Pagume span is committed. In the dry-run that tool span stays `ok` while `isoDate` is null, so the next penicillin date is missing.
3. Fixed waterfall. The committed image is `screenshots/03-live-v2-pagume-repair.png`: v2.0 `am-pagume-repair`, 12 spans, 20.97 seconds, with the date tool error visible and the retry after it.
4. Conversations. Placeholder. No Conversations screenshot is committed. Each live run calls `Sentry.setConversationId` with a synthetic session id such as `careprep-live-am-pagume-repair-v2.0`.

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
