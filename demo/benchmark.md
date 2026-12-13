# Dry-run benchmark

Estimate only. Priced as Gemini gemini-3.5-flash-lite at $0.30 per 1M input tokens and $2.50 per 1M output tokens. Cached input is $0.03 per 1M, but cached tokens were not recorded, so that rate was not applied.

Token method: Harness estimate, ceil(character length / 4). Not a live provider usage report.

Duration method: Harness latencyMs. Median is the mean of the two central sorted values when the count is even. P95 uses nearest rank ceil(0.95 * n).

| Version | Scenarios | Median ms | P95 ms | Mean spans | Tool error rate | Silent tool failures | Input tokens | Output tokens | Cached tokens | Estimated USD |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| v1.0 | 8 | 211 | 950 | 4.38 | 0.00% | 1 | 47006 | 605 | not recorded | 0.015614 |
| v2.0 | 8 | 218 | 786 | 4.75 | 6.67% | 0 | 3519 | 794 | not recorded | 0.003041 |
| v3.0 | 8 | 261 | 1014 | 5.13 | 6.25% | 0 | 3878 | 752 | not recorded | 0.003043 |

These figures are dry-run replay numbers from the harness, not live Sentry durations.
