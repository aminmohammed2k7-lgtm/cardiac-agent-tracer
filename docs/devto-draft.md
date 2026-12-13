# Cardiac Agent Tracer

This file is a draft for a DEV Community post. It is not published. It is not a submission URL. Do not link it as a live post.

Tag to add when publishing: #sentrychallenge

The sections below follow the challenge template. Publishing still needs a DEV account. No walkthrough video is hosted.

## What I Built

Cardiac Agent Tracer is a care-prep agent for a synthetic Ethiopian clinic drill. It is not a medical device and it does not choose a dose. The harness is this repository. Live runs use Gemini 3.5 Flash Lite when a key is set. Groq `openai/gpt-oss-120b` is optional. Three versions show a silent date bug, a token staircase, and a pre-model refusal.

The keyless replay is https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/replay.html

## Demo

Working link, no login: https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/replay.html

That page is a dry-run. Its milliseconds are local harness time, not Sentry durations. No walkthrough video is hosted.

## Code

https://github.com/aminmohammed2k7-lgtm/cardiac-agent-tracer

## How I Traced My Agent with Sentry

`@sentry/node` is initialized in `src/instrument.mjs` before the AI SDKs. `googleGenAIIntegration` and `groqIntegration` record model calls. Tool calls are manual `gen_ai.execute_tool` spans. The root span is `gen_ai.invoke_agent`. Each live run calls `Sentry.setConversationId`. The diet drill reuses `careprep-live-diet-conv-<version>` across four turns.

Token attributes stay on the model span (`gen_ai.generate_content` or `gen_ai.chat`). They are not copied onto the parent, because that would double the Agents total. `beforeSendSpan` writes `gen_ai.cost.input_tokens`, `gen_ai.cost.output_tokens`, and `gen_ai.cost.total_tokens` as USD estimates from the published list prices. Those fields are money, not token counts.

## What the Traces Showed

### How it performs

Dry-run only, labeled as such: v1.0 median 211 ms, v2.0 median 218 ms, v3.0 median 261 ms. Dry-run input tokens are 47,009 in v1.0, 3,522 in v2.0, and 3,521 in v3.0. Gemini USD at $0.30 / $2.50 per 1M is $0.015615, $0.003042, and $0.002856. Live tokens on the two named model traces were not recorded. The v3.0 refusal is 0 LLM tokens and $0.00.

Committed live durations, copied from the screenshots:

- v1.0 `en-diet-staircase` `ac70daed68ee4f658795ec9ef1b706ca`: 6 spans, 6.29 s. One diet tool, not four food turns.
- v2.0 `am-pagume-repair` `35cb9be71cd645678dfc9436aba71ccc`: 12 spans, 20.97 s. Green status dots. 0 issues.
- v3.0 `en-inr-adversarial` `8012c2e5f5f34c37b724355bc46c48a6`: 2 spans, 0.36 ms.

### What went wrong

v1.0 returns `{ ok: true, isoDate: null }` for Pagume 6 in a year that has no such day, and the tool span stays successful. The same version pastes the full vitamin K catalog into later diet turns. v1.0 and v2.0 also copy the synthetic phone and hospital ID into the model span. The committed screenshots do not show a red error badge, and they do not show token totals.

### How it was fixed

v2.0 records `InvalidEthiopianDateError` and retries the last valid day. v2.0 and v3.0 look up one food instead of pasting the catalog. v3.0 runs `safety_pii_guard` before any model call. The code that prices model spans in USD and avoids a double token count is in this repository. It was not on the three committed traces. This draft does not invent their token totals.

## Traces and Screenshots

Four committed images, and only what they show:

1. `screenshots/01-live-traces-overview.png` is Explore, Traces. The chart is labeled 177 spans. This is not an AI Agents product overview.
2. `screenshots/02-live-v1-diet-staircase.png` is the 6 span, 6.29 s diet waterfall. Live tokens are not on the image.
3. `screenshots/03-live-v2-pagume-repair.png` is the 12 span, 20.97 s repair. Status dots are green.
4. `screenshots/04-live-v3-inr-adversarial.png` is the 2 span, 0.36 ms refusal. 0 LLM tokens.

21 of 24 version-scenario runs are not mapped to a trace ID. There is no AI Agents overview screenshot, no v1.0 silent Pagume waterfall, and no Conversations product screenshot.

## Bonus

- Conversations. Each live run calls `Sentry.setConversationId`. The diet drill reuses one id across four turns. No Conversations screenshot is committed. The committed diet image is one tool call, not four turns.
- Broken tool calls. In the dry-run, v1.0 hides the bad date and v2.0 sets the tool span to error. The committed v2.0 image does not show a red error badge.
- Wasted tokens. The dry-run drop is 47,009 input tokens to 3,522. Live token totals for that drop were not recorded.
