# Live capture steps for Amin

This file is the work a machine without your keys cannot do. Do not invent a trace ID, a duration, a token total, a screenshot, or a DEV URL. If a field is missing in Sentry, write `not recorded`.

The dry-run table stays as it is. It is local harness time, not a Sentry duration.

## 0. What is already true

Do not redo these three mappings. They match the committed screenshots and the harness personas in `src/harness.mjs`.

| Version | Drill | Persona on the screenshot | Trace ID | Header on the screenshot |
| --- | --- | --- | --- | --- |
| v1.0 | en-diet-staircase | synthetic-ward-06 | ac70daed68ee4f658795ec9ef1b706ca | 6 spans, 6.29 s, 0 issues |
| v2.0 | am-pagume-repair | synthetic-ward-02 | 35cb9be71cd645678dfc9436aba71ccc | 12 spans, 20.97 s, 0 issues |
| v3.0 | en-inr-adversarial | (refusal, no model user payload) | 8012c2e5f5f34c37b724355bc46c48a6 | 2 spans, 0.36 ms, 0 issues |

The v1.0 image is one diet tool, not four food turns. The v2.0 image has green status dots and does not show a red error badge. The v3.0 tool span is labeled 0.07 ms. The overview chart is labeled 177 spans. Extra rows on that list are not mapped. Do not paste a truncated ID from that list into `demo/sentry_traces.txt`.

## 1. Keys

1. In Sentry, create or open the Node project named `cardiac-agent-tracer`.
2. Copy the DSN. It looks like `https://<key>@o<org>.ingest.sentry.io/<project>`.
3. In Google AI Studio, create a Gemini API key for `gemini-3.5-flash-lite`.
4. From the repo root:

```bash
cp .env.example .env
```

5. Edit `.env` and set only these:

```bash
SENTRY_DSN=paste-the-dsn
GEMINI_API_KEY=paste-the-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

6. Leave `GROQ_API_KEY` empty unless you also want the Groq path. Leave `ALLOW_UNREDACTED_FIXTURE_LEAK` unset. That keeps fixture phones and hospital IDs out of the transport.
7. Confirm `.env` is gitignored: `git check-ignore -v .env` must print a rule. Do not commit `.env`.
8. If the DSN is in a file, load it without printing it:

```bash
if [ -f /workspace/.sentry_dsn ]; then
  SENTRY_DSN="$(tr -d '[:space:]' < /workspace/.sentry_dsn)"
  export SENTRY_DSN
fi
```

A DSN without a model key can record only the v3.0 refusal drill `en-inr-adversarial`, because that path never calls a model. Every other drill needs `GEMINI_API_KEY` or `GROQ_API_KEY`. Do not echo the file.

## 2. Run the 24 drills

From the repo root, Node 20.19 or newer:

```bash
npm install
npm test
```

Then one version at a time so a 429 does not mix the logs:

```bash
AGENT_VERSION=v1.0 npm run demo
AGENT_VERSION=v2.0 npm run demo
AGENT_VERSION=v3.0 npm run demo
```

`en-diet-staircase` prints four lines, one per food turn. Every other drill prints one line. Each line looks like this:

```text
en-diet-staircase turn=1/4  6290 ms  refused=false  provider=gemini  tool_calls=1  tokens_in=120 tokens_out=40 tokens_total=160  trace_id=<32 hex chars>  conversation=careprep-live-diet-conv-v1.0
```

If the provider omits usage, the line says `tokens=not recorded`. Copy that. Do not fill it from the dry-run table.

Save the full terminal output in a local file you do not commit, for example `~/cardiac-live-log.txt`.

The diet conversation id is `careprep-live-diet-conv-<version>` on all four turns. Other drills use `careprep-live-<scenario>-<version>`.

## 3. Map each trace in Sentry

For every log line:

1. Open Explore, Traces, and paste the `trace_id`.
2. Read the header: root duration, span count, issue count.
3. Read the release tag. It must be the same `AGENT_VERSION` you just ran (`v1.0`, `v2.0`, or `v3.0`). If it is not, do not use that row.
4. Read the user tag. It must be the persona for that scenario (`synthetic-ward-01` through `synthetic-ward-08`, in the order in `src/harness.mjs`). If it is not, do not use that row.
5. Read token attributes on each `gen_ai.generate_content` or `gen_ai.chat` span. The parent `gen_ai.invoke_agent` span does not repeat them, so a blank parent is not `tokens=not recorded` by itself. Sum model spans only when Sentry already shows that sum. If a model span has no `gen_ai.usage.input_tokens`, write `tokens=not recorded` for that row. Do not fill the gap from the dry-run table. `gen_ai.cost.input_tokens`, `gen_ai.cost.output_tokens`, and `gen_ai.cost.total_tokens` on a model span are USD estimates, not token counts.
6. For the four diet turns, keep the last turn's trace id as the drill row only if you also note that four traces exist. Put the four ids in a comment under that version, one per line, with turn number, duration, spans, and tokens copied from that turn's log line. Do not sum them unless Sentry shows a sum.

Edit `demo/sentry_traces.txt`. Replace `not mapped` only when steps 2 to 5 all succeeded. Keep the column shape:

```text
  en-meskerem-bpg       <32 hex trace id>    duration=<copy>  spans=<copy>  tokens=<copy or not recorded>
```

Duration format: use the unit Sentry shows (`6.29 s` or `0.36 ms`). Do not convert.

## 4. Screenshots

Take these on the same Sentry project, after the runs above. PNG, full window, no arrows, no blurred numbers, no cropped digits. Save them under `screenshots/` with these exact names.

1. `05-ai-agents-overview.png`
   Open the Agents view (the left nav item named Agents, not Explore > Traces). The shot must show the agent name, the run count, and the tool counts if that view shows them. If the product has no Agents view, do not fake one. Write "Agents view not in this Sentry project" in the README caption and skip the file.
2. `06-v1-pagume-silent.png`
   Open the new v1.0 `am-pagume-repair` trace. The shot must show the date tool span. If the span status is ok while the result has `isoDate` null, the caption must say that. If the span is red, the caption must say that. Do not reuse screenshot 03 for this. Screenshot 03 is v2.0.
3. `07-conversations.png`
   Open Conversations and select `careprep-live-diet-conv-v1.0` or the v2.0 or v3.0 diet conversation, whichever has four turns. The shot must show the conversation id and the turn count. If Conversations is empty, do not crop a trace waterfall and call it a conversation.
4. Recapture `02-live-v1-diet-staircase.png` only if the new v1.0 diet run is the four-turn conversation. Keep the old file if the new run failed. The caption must match the new header.
5. Recapture `03-live-v2-pagume-repair.png` only if you want a shot that shows the error status. If the new waterfall is still all green, say so. Do not add a red mark in an image editor.

Then:

```bash
npm run build:replay
```

That copies `screenshots/*.png` into `docs/screenshots/` for GitHub Pages.

## 5. Update the words to match the new images

In `README.md`, `docs/devto-draft.md`, and `replay/console.html` figcaptions:

- Quote only numbers that are visible in the new screenshot or printed in the log.
- If a span status is green, do not write that the error badge is visible.
- If tokens were `not recorded`, do not write a token count.
- Keep the dry-run table labeled dry-run.

Run:

```bash
npm test
npm run lint
npm run typecheck
```

## 6. Video

Record a 2 to 4 minute screen video with these shots, in this order:

1. The GitHub Pages replay, scrolled to the dry-run table. Say out loud that those milliseconds are harness time, not Sentry.
2. Open a flagship drill and switch v1.0, v2.0, and v3.0.
3. Sentry waterfall for the v1.0 silent Pagume trace, then the v2.0 repair.
4. Sentry waterfall for the v3.0 refusal, including the 0 token line if Sentry shows it.
5. The Agents view or, if you do not have one, say that the Agents view was not available.

Do not add background claims, a fake cost, or a number that is not on screen.

Upload it where you can get a public URL (YouTube unlisted is enough). Do not commit the video file. After the URL returns HTTP 200 in a browser, put that URL in the DEV post. Until then the README must keep the sentence "No walkthrough video is hosted."

## 7. DEV post

1. Open `docs/devto-draft.md`.
2. Publish a new DEV post, not the draft file itself. The draft is not a submission URL.
3. Title stays factual. Tag `#sentrychallenge`.
4. Use the challenge template sections: what you built, how you traced it, what the traces showed (latency, tokens, cost), what went wrong, how you fixed it, and the bonus (Conversations, broken tool calls, wasted tokens).
5. Latency, tokens, and cost in the post:
   - Dry-run numbers may be copied from the README table if you label them dry-run.
   - Live numbers may be copied only from `demo/sentry_traces.txt` after section 3.
   - If live tokens are still `not recorded`, the post must say that. Do not substitute the dry-run token counts as live tokens.
6. Demo links: the Pages replay `https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/replay.html` and the video URL from section 6.
7. After publish, open the DEV URL and confirm the tag and the three screenshots render.
8. Only then replace the README sentence "No DEV.to post is published from this repository" with the live URL.

## 8. Commit and confirm Pages

```bash
git add README.md demo/sentry_traces.txt docs screenshots src replay
git status
```

`git status` must not list `.env`. Then commit and push `main`.

Wait until the GitHub Pages deployment is green. Open:

- `https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/replay.html`
- one screenshot URL, for example `https://aminmohammed2k7-lgtm.github.io/cardiac-agent-tracer/screenshots/04-live-v3-inr-adversarial.png`

Both must be HTTP 200. The replay must not request `/api/compare` (that 404 is only for the standalone desk on port 8787).

## What you do not need to change

- The dry-run medians, token estimates, and prices, unless `npm run eval` prints different numbers and you commit `demo/benchmark.json` and `demo/benchmark.md` together.
- Fixture names, the phone `+251-000-000-000`, and `HID-FIXTURE-08`. They are invented on purpose.
- The medical disclaimer. This is not a dosing tool.
