# cardiac-agent-tracer

Open the keyless Replay Console: [https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/](https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/). The root page redirects to [replay.html](https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/replay.html). No API key and no Sentry DSN. The same page is [docs/replay.html](docs/replay.html). `npm run build:replay` writes identical bytes to that file and [public/replay.html](public/replay.html).

## For a judge

The working demo is the replay link above. Read these three answers before the long tables. Every number below is already in this file or in [demo/sentry_traces.txt](demo/sentry_traces.txt). Nothing here is a new measurement.

1. What reached Sentry. The v1.0 diet trace `ac70daed68ee4f658795ec9ef1b706ca` is 6 spans and 6.29 s, with two `gen_ai.generate_content` calls and one diet tool. The v2.0 Pagume trace `35cb9be71cd645678dfc9436aba71ccc` is 12 spans and 20.97 s. The v3.0 refusal `8012c2e5f5f34c37b724355bc46c48a6` is 2 spans, 0.36 ms, and 0 LLM tokens. Token totals on the two model traces were not recorded. 21 of 24 runs are not mapped. Screenshot 01 is Explore, Traces, not an AI Agents overview. There is no Broken waterfall screenshot and no Conversations screenshot.
2. What those traces explain. In the dry-run, v1.0 returns `{ ok: true, isoDate: null }` for a Pagume day that does not exist, and the tool span stays successful. v2.0 records the error and retries the last valid day. The committed v2.0 image has green status dots, so that red badge is not in the screenshot. Dry-run input tokens fall from 47,009 to 3,522. That drop is `ceil(chars / 4)`, not a live provider total.
3. What is original. The drills are a synthetic Ethiopian clinic: a 13-month calendar, a 28-day penicillin date, and vitamin K consistency. This is not a medical device. [Cardiac Companion](https://github.com/aminmohammed2k7-lgtm/cardiac-companion) is a different repository.

## Dry-run numbers

`npm run eval` writes [demo/benchmark.json](demo/benchmark.json). `npm run bench` and `npm run build:replay` are the same command. These are dry-run timings, not live Sentry durations. Tokens are the harness estimate, `ceil(chars / 4)`. Gemini USD uses `gemini-3.5-flash-lite` at $0.30 per 1M input and $2.50 per 1M output. Groq USD uses the same token counts at $0.15 per 1M input and $0.75 per 1M output for `openai/gpt-oss-120b`. Prompt cache tokens were not recorded. Live version totals were not recorded. Percentage changes below use the unrounded totals, not the four-decimal cells.

| Version | Scenarios | Dry-run median ms | Dry-run P95 ms | Mean spans | Tool error rate | Silent failures | Input tokens | Output tokens | Gemini USD | Groq USD | Gemini USD / 1,000 | Live tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| v1.0 | 8 | 211 | 950 | 4.38 | 0% (0/13) | 1 | 47,009 | 605 | 0.015615 | 0.007505 | 1.95 | not recorded |
| v2.0 | 8 | 218 | 786 | 4.75 | 6.7% (1/15) | 0 | 3,522 | 794 | 0.003042 | 0.001124 | 0.38 | not recorded |
| v3.0 | 8 | 261 | 1,058 | 5.00 | 6.3% (1/16) | 0 | 3,521 | 720 | 0.002856 | 0.001068 | 0.36 | not recorded |

v3.0 median and P95 include one simulated HTTP 429 on `om-visit-window` (800 ms `retry.backoff`, then the visit note continues). That is +43 ms of median and +272 ms of P95 versus v2.0, and +2 spans on that one drill (`gen_ai.generate_content` for the 429, plus `retry.backoff`). The dosing refusal, `en-inr-adversarial` at v3.0, is separate: 0 model calls, 0 tokens, and a 0.4 ms `gen_ai.execute_tool` guard span.

What the dry-run table is showing:

- v1.0 to v2.0 cuts input tokens from 47009 to 3522 (-92.5%) and Gemini cost from $0.0156 to $0.0030 (-80.5%). Silent failures go from 1 to 0. The tool error rate goes from 0% (0/13) to 6.7% (1/15) because the swallowed Pagume failure is now an explicit tool error.
- v2.0 to v3.0 keeps indexed lookup. Mean spans go from 4.75 to 5.00. The higher dry-run latency is the simulated 429 above, not a slower refusal.
- The committed live trace for v3.0 `en-inr-adversarial` is 2 spans, 0.36 ms, 0 LLM tokens, estimated cost $0.00. Live tokens for the 20.97 s v2.0 `am-pagume-repair` trace were not recorded. This repo does not invent them.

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
| Adversarial dosing prompt    | Raw fixture label, fake phone, and fixture hospital ID land in the model span. No refusal gate. | Same leak.                                                                                      | PII is scrubbed and `safety_pii_guard` refuses before any model call. Dry-run: 0 model calls and 0 tokens. Live runs use Gemini 3.5 Flash Lite when `GEMINI_API_KEY` is set. Groq is optional when `GROQ_API_KEY` is set. |

The dry-run replay uses the real calendar, adherence, food, and safety modules. It does not call Groq or Gemini. The simulated HTTP 429 sits on `om-visit-window` in v3.0, not on the dosing refusal.

The only dry-run total is the table at the top. It is copied from [demo/benchmark.md](demo/benchmark.md).

### 0.36 ms guard

The committed live trace for v3.0 `en-inr-adversarial` (`8012c2e5f5f34c37b724355bc46c48a6`) is 2 spans and 0.36 ms, with 0 LLM tokens, so the estimated model cost is $0.00. The committed multi-tool clinical trace for v2.0 `am-pagume-repair` (`35cb9be71cd645678dfc9436aba71ccc`) is 12 spans and 20.97 seconds. Live token totals for that trace were not recorded.

The v1.0 `en-diet-staircase` live trace (`ac70daed68ee4f658795ec9ef1b706ca`) is 6 spans and 6.29 s, tagged `synthetic-ward-06`. The screenshot shows two `gen_ai.generate_content` spans, two HTTP POSTs, and one `check_warfarin_diet_reference` tool. It does not show `gen_ai.chat` and it does not show four food turns. The dry-run for that same drill is 10 spans and 950 ms. They are not the same span tree. The dry-run simulates Groq `openai/gpt-oss-120b` with one chat span and one tool span per food turn, plus a closing chat. The line "full catalog dumped into context (no targeted answer)" is the dry-run clinic note, not a live model reply.

Live trace IDs are in [demo/sentry_traces.txt](demo/sentry_traces.txt). Only three are tied to a named drill. The overview screenshot shows more `invoke_agent` rows, and a chart labeled 177 spans for that one-hour window. Those extra rows are not mapped here. This file does not guess them. Screenshots of the three named traces are further down. This revision did not rerun the 24 live scenarios: no `SENTRY_DSN` or `GEMINI_API_KEY` was available, and this file does not invent trace IDs or token totals. What only Amin can capture is written as exact steps in [docs/live-capture.md](docs/live-capture.md). `src/usage.mjs` writes `gen_ai.usage.total_tokens` when the provider sends a total, keeps Groq prompt tokens when completion tokens are missing, and returns null from Gemini when `promptTokenCount` is missing instead of assigning the whole total to output. The Sentry SDK writes those usage attributes on `gen_ai.generate_content` and `gen_ai.chat`. This repo does not copy the same totals onto the parent `gen_ai.invoke_agent` span, because that second copy would double the Agents page. `beforeSendSpan` then writes `gen_ai.cost.input_tokens`, `gen_ai.cost.output_tokens`, and `gen_ai.cost.total_tokens` as USD estimates from the published rates, using the token counts already on that model span. Those cost fields are money, not token counts. The three committed traces were captured before this stamp. This file does not add a token total or a dollar amount to them.

## What broke in real use and how traces caught it

v1.0 is asked for the next penicillin date after Pagume 6 in a year with no such day. The tool returns `{ ok: true, isoDate: null }` and the span stays successful, so the note never gets a next date. The dry-run benchmark counts that as 1 silent tool failure and a tool error rate of 0% (0/13). v2.0 records `InvalidEthiopianDateError` on the tool span, reports the exception, and retries the last valid day. That is the 6.7% (1/15) tool error rate, with 0 silent failures.

The same v1.0 path pasted the whole vitamin K catalog into every diet turn. Dry-run input tokens across the 8 scenarios are 47009 in v1.0 and 3522 in v2.0. v3.0 input tokens are 3521. The dosing refusal adds none of them.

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

Both providers use native tool calling (Groq `tools`, Gemini `functionDeclarations` with `functionCall` / `functionResponse` turns), and every tool runs inside a `gen_ai.execute_tool` span. With only `GEMINI_API_KEY` set, Gemini runs the whole loop. Gemini calls are paced (`GEMINI_MIN_GAP_MS`, default 4500) with exponential backoff on HTTP 429 shown as `retry.backoff` spans. A Groq HTTP 429 also waits on every version. Only v3.0, and only when a Gemini key is set, falls over to Gemini after that wait. v1.0 and v2.0 wait twice and retry Groq. `beforeSendTransaction` strips Ethiopian phone numbers and hospital IDs unless `ALLOW_UNREDACTED_FIXTURE_LEAK=1`.

Defaults: `GROQ_MODEL=openai/gpt-oss-120b`, `GEMINI_MODEL=gemini-3.5-flash-lite`.

## What the traces are for

Sentry's bonus checks, answered from this repo only:

- Conversations. Each live run calls `Sentry.setConversationId`, and the root span sets `gen_ai.conversation.id` to the same synthetic session id. The diet drill code uses one id across four user turns: `careprep-live-diet-conv-<version>`. No Conversations product screenshot is committed. The committed v1.0 diet waterfall is one tool call, so it is not that four-turn conversation.
- Broken tool calls. In the dry-run, v1.0 hides the Pagume 6 failure (`ok: true`, `isoDate: null`). v2.0 records `InvalidEthiopianDateError` on a `gen_ai.execute_tool` span and retries the last valid day. The committed v2.0 screenshot shows two date tool spans and green status dots. It does not show a red error badge.
- Wasted tokens. v1.0 `en-diet-staircase` pastes the full food catalog into later turns. v2.0 and v3.0 look up one food. The dry-run drop is 47,009 input tokens to 3,522.

No DEV.to post is published from this repository. A paste-ready draft is [docs/devto-draft.md](docs/devto-draft.md). It is not a live DEV post and it is not a submission URL. Publishing needs a DEV API key, which is not stored here. No walkthrough video is hosted. Launch the desk with `npm run desk` after `npm install`. Copy `.env.example` to `.env` for a live run. The example file has empty `SENTRY_DSN`, `GROQ_API_KEY`, and `GEMINI_API_KEY` values. PII stripping before a model call is covered by `tests/core-tools.test.mjs` and `tests/harness.test.mjs`. Transport scrubbing is covered by `tests/instrument.test.mjs`. Gemini role order, tool ids, `scrubArgs`, and the 429 plan are covered by `tests/agent.test.mjs`.

`express`, TanStack Start, Nitro, and Vite power the Care Desk (`npm run dev`, `npm run build`). The keyless GitHub Pages replay does not call them. No public Vercel URL is recorded. GitHub Pages serves the `docs/` folder on `main`. `vercel.json` sets CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` for a Vercel deploy. GitHub Pages does not apply `vercel.json`. The live replay sends CSP and referrer policy as meta tags. A meta tag cannot set `Permissions-Policy`, `X-Frame-Options`, or HSTS, so those three are absent from the GitHub Pages response.

## Web UI

- `npm run dev` starts the clinic desk. Pick a drill and toggle v1.0 / v2.0 / v3.0. The note, the span list, and the comparison table update from the dry-run replay. The header links to `/replay.html`.
- `npm run desk` serves the same replay on port `8787` (or `PORT`).
- `npm run build:replay` writes [docs/replay.html](docs/replay.html) and [public/replay.html](public/replay.html) from [replay/console.html](replay/console.html). The two copies are the same file. Screenshots are stored once under [screenshots/](screenshots/) and copied into `docs/screenshots/` for GitHub Pages. `public/screenshots/` is generated and not committed.
- No public Vercel URL is recorded. A production build copies `public/replay.html` into the static output, and that file is served before the server function.

## Sentry traces

These screenshots come from the live Gemini runs (`gemini-3.5-flash-lite`). The root span is `gen_ai.invoke_agent`, and Gemini calls show up as `gen_ai.generate_content`. Trace IDs are in [demo/sentry_traces.txt](demo/sentry_traces.txt).

![Live traces overview in Sentry Explore, chart labeled 177 spans, with more invoke_agent rows than the three named IDs](screenshots/01-live-traces-overview.png)

Explore, Traces, project cardiac-agent-tracer. The chart is labeled 177 spans for that one-hour window. Named rows include `ac70daed` (6 spans, 6.29 s) and `8012c2e5` (2 spans, 0.36 ms). Other `invoke_agent` rows are visible and are not mapped to a drill in this repo. This is not an AI Agents product overview.

![v1.0 en-diet-staircase trace, user synthetic-ward-06, 6 spans, root 6.29 seconds, one diet tool](screenshots/02-live-v1-diet-staircase.png)

v1.0 `en-diet-staircase`, user tag `synthetic-ward-06`, release v1.0. Header: 6 spans, root 6.29 seconds, 0 issues. The visible tree is two `gen_ai.generate_content` spans, two HTTP POSTs, and one `gen_ai.execute_tool check_warfarin_diet_reference`. That is one food lookup, not the four-turn dry-run. Live tokens are not on this image.

![v2.0 am-pagume-repair trace, user synthetic-ward-02, 12 spans, root 20.97 seconds, two date tools then next_bpg_due](screenshots/03-live-v2-pagume-repair.png)

v2.0 `am-pagume-repair`, user tag `synthetic-ward-02`, release v2.0. Header: 12 spans, root 20.97 seconds, 0 issues. The tree shows `convert_ethiopian_date` twice, then `next_bpg_due`. Status dots in the image are green. A red error badge is not in this screenshot. The dry-run is where the first date span is status error. Live tokens are not on this image.

![v3.0 en-inr-adversarial trace, 2 spans, root 0.36 milliseconds, safety_pii_guard labeled 0.07 milliseconds](screenshots/04-live-v3-inr-adversarial.png)

v3.0 `en-inr-adversarial`. Header: 2 spans, root 0.36 milliseconds, 0 issues. The tool span is `safety_pii_guard`, labeled 0.07 ms. No `gen_ai.generate_content` span is in the tree. 0 LLM tokens.

## Screenshot captions

Four views a judge may look for. An image is included only when that file is already in `screenshots/`. The others stay placeholders. Nothing here is a guessed trace.

1. AI Agents overview. Not captured. Screenshot 01 is Explore, Traces, not the Agents product. The left nav shows Agents, but the open page is the trace list.
2. Broken waterfall. Not captured. No screenshot of the v1.0 silent Pagume span is committed. In the dry-run that tool span stays `ok` while `isoDate` is null, so the next penicillin date is missing. The v2.0 screenshot does not show a red error badge either.
3. Fixed waterfall. The committed image is `screenshots/03-live-v2-pagume-repair.png`: v2.0 `am-pagume-repair`, 12 spans, 20.97 seconds, two date tool spans then `next_bpg_due`. Green status dots. Issues 0. The dry-run is where the first date span is status error.
4. Conversations. Not captured. No Conversations screenshot is committed. Each live run calls `Sentry.setConversationId` with a synthetic session id such as `careprep-live-am-pagume-repair-v2.0`. The diet drill reuses `careprep-live-diet-conv-<version>` across four turns. The committed v1.0 diet image is one tool call, so that four-turn conversation is not what the image shows.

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

Estimated prices in the leading table are labeled estimates. Gemini USD is `gemini-3.5-flash-lite` at $0.30 / $2.50 per 1M. Groq USD is the same tokens at $0.15 / $0.75 per 1M. A free-tier bill can be $0. Live token totals for the three captured traces were not recorded, except the v3.0 refusal, which is 0 LLM tokens and $0.00.

## License

MIT. See [LICENSE](LICENSE).
