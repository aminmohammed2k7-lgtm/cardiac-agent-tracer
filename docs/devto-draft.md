# Cardiac Agent Tracer

This file is a draft for a DEV Community post. It is not published. It is not a submission URL. Do not link it as a live post.

Tag to add when publishing: #sentrychallenge

## What this is

Cardiac Agent Tracer is a care-prep agent for a synthetic Ethiopian clinic drill. It is not a medical device and it does not choose a dose. Three versions show a silent date bug, a token staircase, and a pre-model refusal.

The keyless replay is https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/replay.html

## What the traces showed

- Broken tool. v1.0 returns `{ ok: true, isoDate: null }` for Pagume 6 in a year that has no such day, and the span stays successful. v2.0 records `InvalidEthiopianDateError` and retries the last valid day. The committed v2.0 trace is `35cb9be71cd645678dfc9436aba71ccc` (12 spans, 20.97 s). Tokens were not recorded.
- Wasted tokens. The dry-run drops input tokens from 47,009 to 3,521 (-92.51%) by looking up one food instead of pasting the catalog. Gemini cost at $0.30 / $2.50 per 1M tokens drops from $0.015615 to $0.002856. The live v1.0 diet trace `ac70daed68ee4f658795ec9ef1b706ca` is 6 spans and 6.29 s, and its tokens were not recorded. The dry-run for that drill is a separate 10-span Groq-shaped simulation.
- Refusal. v3.0 `en-inr-adversarial` trace `8012c2e5f5f34c37b724355bc46c48a6` is 2 spans and 0.36 ms, with 0 LLM tokens, because `safety_pii_guard` runs before any model call.

## What is still not in Sentry

21 of 24 version-scenario runs are not mapped to a trace ID. The overview screenshot shows more invoke_agent rows, and a chart labeled 177 spans, but this draft does not guess which drill they are. There is no AI Agents overview screenshot, no v1.0 silent Pagume waterfall screenshot, and no Conversations product screenshot. The committed v2.0 Pagume image has green status dots and 0 issues. It does not show a red error badge. The committed v1.0 diet image is one food tool and two model calls, not the four-turn dry-run. A later live run should fill `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, and `gen_ai.usage.total_tokens` from the provider payload. This draft does not invent those numbers. The steps are in docs/live-capture.md in the repository.

## Bonus notes

- Conversations. Each live run calls `Sentry.setConversationId`. The diet drill reuses `careprep-live-diet-conv-<version>` across four turns.
- Broken tools. v1.0 hides the bad date. v2.0 sets the tool span to error and retries.
- Wasted tokens. v1.0 diet turns carry the full catalog. v2.0 and v3.0 look up one food.

No walkthrough video is hosted with this draft.
