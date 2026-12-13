# Dry-run benchmark

Estimate only. Gemini USD uses gemini-3.5-flash-lite at $0.30 per 1M input tokens and $2.50 per 1M output tokens. Groq USD is a separate column on the same token counts: openai/gpt-oss-120b at $0.15 per 1M input and $0.75 per 1M output. Cached tokens were not recorded, so the $0.03 cached rate was not applied.

Token method: Harness estimate, ceil(character length / 4). Not a live provider usage report.

Duration method: Harness latencyMs. Median is the mean of the two central sorted values when the count is even. P95 uses nearest rank ceil(0.95 * n).

| Version | Scenarios | Median ms | P95 ms | Mean spans | Tool error rate | Silent tool failures | Input tokens | Output tokens | Cached tokens | Gemini USD | Groq USD (same tokens) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| v1.0 | 8 | 211 | 950 | 4.38 | 0% (0/13) | 1 | 47009 | 605 | not recorded | 0.015615 | 0.007505 |
| v2.0 | 8 | 218 | 786 | 4.75 | 6.7% (1/15) | 0 | 3522 | 794 | not recorded | 0.003042 | 0.001124 |
| v3.0 | 8 | 261 | 1058 | 5 | 6.3% (1/16) | 0 | 3521 | 720 | not recorded | 0.002856 | 0.001068 |

These figures are dry-run replay numbers from the harness, not live Sentry durations.
