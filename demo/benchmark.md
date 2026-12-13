# Dry-run benchmark

Estimate only. Gemini USD uses gemini-3.5-flash-lite at $0.30 per 1M input tokens and $2.50 per 1M output tokens. Groq USD is a separate column on the same token counts: openai/gpt-oss-120b at $0.15 per 1M input and $0.75 per 1M output. Cached tokens were not recorded, so the $0.03 cached rate was not applied.

Token method: Harness estimate, ceil(character length / 4). Not a live provider usage report.

Duration method: Harness latencyMs. Median is the mean of the two central sorted values when the count is even. P95 uses nearest rank ceil(0.95 * n).

| Version | Scenarios | Dry-run median ms | Dry-run P95 ms | Mean spans | Tool error rate | Silent tool failures | Input tokens | Output tokens | Gemini USD | Groq USD | Gemini USD per 1,000 queries |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| v1.0 | 8 | 211 | 950 | 4.38 | 0% (0/13) | 1 | 47,009 | 605 | 0.015615 | 0.007505 | 1.95 |
| v2.0 | 8 | 218 | 786 | 4.75 | 6.7% (1/15) | 0 | 3,522 | 794 | 0.003042 | 0.001124 | 0.38 |
| v3.0 | 8 | 261 | 1,058 | 5.00 | 6.3% (1/16) | 0 | 3,521 | 720 | 0.002856 | 0.001068 | 0.36 |

These figures are dry-run replay numbers from the harness, not live Sentry durations.
Dry-run latency is local harness time, including the simulated 800 ms backoff. Live Sentry durations are remote model time.
Percentage changes use the unrounded totals, not the four-decimal table cells.
Gemini USD per 1,000 queries is (8-drill total / 8) * 1000.
Prompt cache tokens were not recorded, so the $0.03 cached input rate was not applied.
