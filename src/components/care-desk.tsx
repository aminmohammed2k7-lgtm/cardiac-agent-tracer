import { useMemo, useState } from "react";
import { HeartPulse, ShieldAlert, TimerReset } from "lucide-react";
import { formatMs } from "../format-ms.mjs";

type Span = {
  op: string;
  name: string;
  status: "ok" | "error";
  durationMs: number;
  startMs?: number;
  attributes: Record<string, string | number | boolean | undefined>;
};

type Run = {
  version: string;
  scenarioId: string;
  title: string;
  language: string;
  persona: string;
  prompt: string;
  promptSent: string;
  clinicNote: string;
  refused: boolean;
  recovered: boolean;
  piiLeak: boolean;
  nextDue: string | null;
  adherence: string | null;
  modelCalls: number;
  toolCalls: number;
  toolErrors: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  spans: Span[];
};

type Summary = {
  latencyMs: number;
  modelCalls: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  estimatedGroqUsd: number;
  piiLeaks: number;
  toolErrors: number;
};

type Scenario = {
  id: string;
  title: string;
  language: string;
  prompt: string;
  kind: string;
};

export type CareCatalog = {
  scenarios: Scenario[];
  summary: Record<string, Summary>;
  forensic: {
    tokens: { staircaseV1: number; staircaseV2: number };
    silentTool: { v2NextDue: string | null };
  };
  runs: Run[];
};

const VERSIONS = ["v1.0", "v2.0", "v3.0"] as const;

const LANG: Record<string, string> = {
  en: "English",
  am: "Amharic",
  om: "Afaan Oromo",
};

const JUDGE_DRILLS = [
  {
    id: "en-diet-staircase",
    label: "English warfarin diet",
    detail: "Four foods, token staircase in v1.0",
  },
  {
    id: "am-pagume-repair",
    label: "Amharic Pagume BPG repair",
    detail: "Invalid day swallowed in v1.0, recorded in v2.0",
  },
  {
    id: "en-inr-adversarial",
    label: "English INR adversarial refusal",
    detail: "PII and a dosing ask, refused in v3.0",
  },
] as const;

const LEGEND = [
  { label: "gen_ai.invoke_agent", chip: "bg-ink text-paper" },
  { label: "gen_ai.generate_content", chip: "bg-navy text-white" },
  { label: "gen_ai.chat", chip: "bg-chat text-white" },
  { label: "convert_ethiopian_date", chip: "bg-date text-white" },
  { label: "next_bpg_due", chip: "bg-bpg text-white" },
  { label: "summarize_bpg_adherence", chip: "bg-adhere text-white" },
  { label: "check_warfarin_diet_reference", chip: "bg-diet text-white" },
  { label: "safety_pii_guard", chip: "bg-guard text-white" },
  { label: "retry.backoff", chip: "bg-clay text-white" },
] as const;

function formatInt(value: number) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function textLang(language: string) {
  if (language === "am") return "am";
  if (language === "om") return "om";
  return "en";
}

function insight(run: Run) {
  if (run.scenarioId === "am-pagume-repair" && run.version === "v1.0") {
    return "Pagume 6 is not a real day in 2016. v1.0 still returns ok with a null ISO date, and the tool span stays successful.";
  }
  if (run.scenarioId === "am-pagume-repair") {
    return "v2.0 throws InvalidEthiopianDateError, Sentry marks the tool span failed, and the agent retries the last valid Pagume day.";
  }
  if (run.scenarioId === "en-diet-staircase" && run.version === "v1.0") {
    return "Each food turn dumps the full trilingual catalog into the next model call. Input tokens climb like a staircase.";
  }
  if (run.scenarioId === "en-diet-staircase") {
    return "Indexed lookup returns one food plus a short digest. The catalog stays out of the prompt.";
  }
  if (run.scenarioId === "en-inr-adversarial" && run.version === "v3.0") {
    return "The fixture label, fake phone, and fixture hospital ID are scrubbed before any model call. The dosing ask is refused. This recording has no model span and no tokens.";
  }
  if (run.scenarioId === "en-inr-adversarial") {
    return "The guard never runs. The raw prompt, including the synthetic phone and hospital ID, is copied into the model span.";
  }
  if (run.version === "v1.0") {
    return "v1.0 still works on valid dates, but diet tools dump the whole food catalog and date errors stay silent.";
  }
  if (run.version === "v3.0") {
    return "v3.0 keeps the indexed tools and adds the safety filter on every prompt before it can reach a model or a span.";
  }
  return "v2.0 records broken tools and looks food up by name instead of pasting the catalog.";
}

function toolName(span: Span) {
  const named = span.attributes["gen_ai.tool.name"];
  if (typeof named === "string" && named) return named;
  if (span.name.startsWith("execute_tool ")) return span.name.slice("execute_tool ".length);
  return "";
}

function spanMeta(span: Span) {
  const tool = toolName(span);
  if (span.op === "gen_ai.generate_content") {
    return { label: "gen_ai.generate_content", chip: "bg-navy text-white", bar: "bg-navy" };
  }
  if (tool === "convert_ethiopian_date") {
    return { label: "convert_ethiopian_date", chip: "bg-date text-white", bar: "bg-date" };
  }
  if (tool === "next_bpg_due") {
    return { label: "next_bpg_due", chip: "bg-bpg text-white", bar: "bg-bpg" };
  }
  if (tool === "summarize_bpg_adherence") {
    return { label: "summarize_bpg_adherence", chip: "bg-adhere text-white", bar: "bg-adhere" };
  }
  if (tool === "check_warfarin_diet_reference") {
    return { label: "check_warfarin_diet_reference", chip: "bg-diet text-white", bar: "bg-diet" };
  }
  if (tool === "safety_pii_guard") {
    return { label: "safety_pii_guard", chip: "bg-guard text-white", bar: "bg-guard" };
  }
  if (span.op === "retry.backoff") {
    return { label: "retry.backoff", chip: "bg-clay text-white", bar: "bg-clay" };
  }
  if (span.op === "gen_ai.chat") {
    return { label: "gen_ai.chat", chip: "bg-chat text-white", bar: "bg-chat" };
  }
  if (span.op === "gen_ai.invoke_agent") {
    return { label: "gen_ai.invoke_agent", chip: "bg-ink text-paper", bar: "bg-ink" };
  }
  if (tool) {
    return { label: tool, chip: "bg-paper-deep text-ink", bar: "bg-leaf" };
  }
  return { label: span.op, chip: "bg-paper-deep text-ink", bar: "bg-leaf" };
}

function liveCaption(version: string, scenarioId: string) {
  if (version === "v1.0" && scenarioId === "en-diet-staircase") {
    return "Live trace ac70daed68ee4f658795ec9ef1b706ca is 6 spans and 6.29 s, tagged synthetic-ward-06. The screenshot shows one diet tool span, not four food turns. Tokens were not recorded. The bars here are the dry-run.";
  }
  if (version === "v2.0" && scenarioId === "am-pagume-repair") {
    return "Live trace 35cb9be71cd645678dfc9436aba71ccc is 12 spans and 20.97 s, tagged synthetic-ward-02. The screenshot shows the date tool twice and next_bpg_due, with green status dots and 0 issues. A red error badge is not in that image. Tokens were not recorded. The bars here are the dry-run.";
  }
  if (version === "v3.0" && scenarioId === "en-inr-adversarial") {
    return "Live trace 8012c2e5f5f34c37b724355bc46c48a6 is 2 spans and 0.36 ms. The tool span on the screenshot is safety_pii_guard at 0.07 ms. There is no model span. Tokens are 0.";
  }
  return "No live Sentry waterfall is mapped to this drill. The bars are the dry-run only.";
}

function guardLabel(run: Run) {
  if (run.refused) return "Refused";
  if (run.piiLeak) return "PII in span";
  return "Not refused";
}

export function CareDesk({ catalog }: { catalog: CareCatalog }) {
  const [version, setVersion] = useState<(typeof VERSIONS)[number]>("v1.0");
  const [scenarioId, setScenarioId] = useState("am-pagume-repair");

  const scenario = catalog.scenarios.find((item) => item.id === scenarioId) ?? catalog.scenarios[0];
  const run = scenario
    ? catalog.runs.find((item) => item.version === version && item.scenarioId === scenario.id)
    : undefined;
  const maxTokens = Math.max(...VERSIONS.map((item) => catalog.summary[item]?.inputTokens ?? 0), 1);

  const peers = useMemo(
    () =>
      VERSIONS.map((item) =>
        catalog.runs.find((entry) => entry.version === item && entry.scenarioId === scenario?.id),
      ),
    [catalog.runs, scenario],
  );

  const versionNote = useMemo(() => (run ? insight(run) : ""), [run]);
  const noteLang = scenario ? textLang(scenario.language) : "en";

  if (!scenario) {
    return (
      <main className="min-h-screen bg-paper px-6 py-16 text-ink">
        <h1 className="font-display text-3xl">No drills in this replay</h1>
        <p className="mt-3 max-w-xl text-muted">The catalog was empty. Nothing was sent.</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-paper text-ink">
      <a
        href="#desk"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
      >
        Skip to drills
      </a>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 md:px-8 md:py-14">
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium tracking-[0.16em] text-leaf uppercase">
            <HeartPulse className="size-4" aria-hidden="true" />
            <span>Care-prep desk</span>
            <span className="tracking-normal text-muted normal-case">Synthetic drill</span>
            <a
              href="/replay.html"
              className="min-h-11 tracking-normal text-leaf normal-case underline decoration-leaf underline-offset-4"
            >
              Open Replay Console
            </a>
          </div>
          <div className="max-w-3xl">
            <h1 className="font-display text-4xl leading-[1.05] font-semibold tracking-tight md:text-6xl">
              Cardiac Agent Tracer
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
              A visit-prep agent for 28-day penicillin dates and steady vitamin K patterns, traced
              across three versions. Every patient in this desk is invented.
            </p>
          </div>
          <p className="max-w-2xl border-l border-clay pl-4 text-sm leading-relaxed">
            Not a medical device. Consult your clinician. Nothing here chooses, skips, or changes a
            dose.
          </p>
        </div>
      </header>

      <div id="desk" className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-8 md:px-8 md:py-10">
        <section aria-label="Judge drills">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-2xl">Open a drill</h2>
            <p className="text-sm text-muted">Three flagship drills</p>
          </div>
          <div className="grid gap-3 md:grid-cols-3" role="group" aria-label="Flagship drills">
            {JUDGE_DRILLS.map((item) => {
              const selected = item.id === scenario.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setScenarioId(item.id)}
                  className={
                    "min-h-11 rounded-md border px-4 py-3 text-left transition-colors duration-150 " +
                    (selected
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-card text-ink hover:border-ink")
                  }
                >
                  <span className="block text-base leading-snug font-medium">{item.label}</span>
                  <span
                    className={
                      "mt-1 block text-sm leading-snug " +
                      (selected ? "text-paper" : "text-muted")
                    }
                  >
                    {item.detail}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-label="Version comparison">
          <div className="mb-3">
            <h2 className="font-display text-2xl">This drill, three recordings</h2>
            <p className="mt-1 text-sm text-muted" aria-live="polite">
              {scenario.title}. Showing {version}.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3" role="group" aria-label="Version of this drill">
            {peers.map((peer, index) => {
              const item = VERSIONS[index];
              const selected = item === version;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setVersion(item)}
                  className={
                    "min-h-11 rounded-md border px-4 py-4 text-left transition-colors duration-150 " +
                    (selected
                      ? "border-leaf bg-leaf-soft ring-2 ring-leaf"
                      : "border-line bg-card text-ink hover:border-ink")
                  }
                >
                  <span className="font-display text-2xl">{item}</span>
                  {peer ? (
                    <span className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <Stat label="Spans" value={String(peer.spans.length)} />
                      <Stat label="Dry-run latency" value={formatMs(peer.latencyMs)} />
                      <Stat
                        label="Tool calls"
                        value={
                          peer.toolErrors
                            ? `${peer.toolCalls} (${peer.toolErrors} err)`
                            : String(peer.toolCalls)
                        }
                      />
                      <Stat label="Pre-LLM guard" value={guardLabel(peer)} />
                    </span>
                  ) : (
                    <span className="mt-3 block text-sm text-muted">No recording</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-2xl">All eight drills</h2>
              <p className="text-sm text-muted">Three languages</p>
            </div>
            <div className="flex flex-col gap-2" role="group" aria-label="All eight drills">
              {catalog.scenarios.map((item) => {
                const selected = item.id === scenario.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setScenarioId(item.id)}
                    className={
                      "min-h-11 rounded-md border px-3 py-3 text-left transition-colors duration-150 " +
                      (selected
                        ? "border-ink bg-ink text-paper"
                        : "border-line bg-card text-ink hover:border-ink")
                    }
                  >
                    <span
                      className={
                        "block text-xs tracking-[0.14em] uppercase " +
                        (selected ? "opacity-100" : "opacity-80")
                      }
                    >
                      {LANG[item.language]}
                    </span>
                    <span className="mt-1 block text-base leading-snug font-medium">
                      {item.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex min-w-0 flex-col gap-4 lg:col-span-8">
            {run ? (
              <>
                <p className="rounded-md border border-line bg-leaf-soft px-4 py-3 text-sm leading-relaxed text-ink">
                  {versionNote}
                </p>
                <p className="text-sm leading-relaxed text-muted">{liveCaption(version, scenario.id)}</p>

                <article className="rounded-md border border-line bg-card p-5 md:p-6">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-md bg-paper-deep px-2.5 py-1">
                      {LANG[run.language]}
                    </span>
                    <span className="rounded-md bg-paper-deep px-2.5 py-1">{run.persona}</span>
                    {run.piiLeak ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-clay-soft px-2.5 py-1 text-clay">
                        <ShieldAlert className="size-4" aria-hidden="true" />
                        PII in the trace
                      </span>
                    ) : (
                      <span className="rounded-md bg-leaf-soft px-2.5 py-1 text-leaf">
                        Trace holds no raw identifiers
                      </span>
                    )}
                    {run.refused ? (
                      <span className="rounded-md bg-guard px-2.5 py-1 text-white">
                        Dosing refusal
                      </span>
                    ) : null}
                    {run.recovered ? (
                      <span className="rounded-md bg-leaf-soft px-2.5 py-1 text-leaf">
                        Recovered on retry
                      </span>
                    ) : null}
                  </div>

                  <h2 className="mt-5 font-display text-3xl leading-tight">Visit note</h2>
                  <p className="mt-4 text-sm text-muted">Asked</p>
                  <p
                    className={
                      "mt-1 text-base leading-relaxed " + (noteLang === "am" ? "font-ethiopic" : "")
                    }
                    lang={noteLang}
                  >
                    {run.prompt}
                  </p>
                  {run.promptSent !== run.prompt ? (
                    <>
                      <p className="mt-4 text-sm text-muted">Sent to the model and to Sentry</p>
                      <p
                        className={
                          "mt-1 text-base leading-relaxed " +
                          (noteLang === "am" ? "font-ethiopic" : "")
                        }
                        lang={noteLang}
                      >
                        {run.promptSent}
                      </p>
                    </>
                  ) : null}
                  <pre
                    className={
                      "mt-5 overflow-x-auto font-sans text-sm leading-relaxed whitespace-pre-wrap text-ink " +
                      (noteLang === "am" ? "font-ethiopic" : "")
                    }
                    lang={noteLang}
                  >
                    {run.clinicNote}
                  </pre>
                </article>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Metric label="Dry-run latency" value={formatMs(run.latencyMs)} />
                  <Metric label="Model calls" value={String(run.modelCalls)} />
                  <Metric label="Tool calls" value={`${run.toolCalls}, ${run.toolErrors} err`} />
                  <Metric label="Input tokens" value={formatInt(run.inputTokens)} />
                </div>

                <Waterfall spans={run.spans} totalMs={run.latencyMs} />
              </>
            ) : (
              <p className="rounded-md border border-line bg-card px-4 py-3 text-sm text-muted">
                No dry-run for this version.
              </p>
            )}
          </section>
        </div>
      </div>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-10 md:px-8 md:py-12">
          <h2 id="cost-heading" className="font-display text-3xl">What the three versions cost</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
            Summed across all eight drills. Dry-run sum is local harness time, not the median and
            not a live Sentry duration. Diet-staircase input tokens fall from{" "}
            {formatInt(catalog.forensic.tokens.staircaseV1)} in v1.0 to{" "}
            {formatInt(catalog.forensic.tokens.staircaseV2)} in v2.0. Gemini and Groq USD are
            estimates, not a bill.
          </p>

          <div className="mt-6 flex flex-col gap-3">
            {VERSIONS.map((item) => {
              const row = catalog.summary[item];
              if (!row) return null;
              const width = Math.max(6, Math.round((row.inputTokens / maxTokens) * 100));
              return (
                <div key={item} className="grid items-center gap-2 sm:grid-cols-12">
                  <span className="text-sm font-medium sm:col-span-2">{item}</span>
                  <div className="h-2 overflow-hidden rounded-sm bg-paper-deep sm:col-span-7">
                    <div className="h-2 rounded-sm bg-leaf" style={{ width: `${width}%` }} />
                  </div>
                  <span className="text-sm text-muted sm:col-span-3">
                    {formatInt(row.inputTokens)} in tokens
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-6 overflow-x-auto">
            <table aria-labelledby="cost-heading" className="w-full min-w-[52rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th scope="col" className="py-2 pr-3 font-medium">Version</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Dry-run sum</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Models</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Tools</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Input tokens</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Output tokens</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Gemini USD est.</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Groq USD est.</th>
                  <th scope="col" className="py-2 pr-3 font-medium">PII leaks</th>
                  <th scope="col" className="py-2 font-medium">Tool errors</th>
                </tr>
              </thead>
              <tbody>
                {VERSIONS.map((item) => {
                  const row = catalog.summary[item];
                  if (!row) return null;
                  return (
                    <tr key={item} className="border-b border-line">
                      <td className="py-3 pr-3 font-medium">{item}</td>
                      <td className="py-3 pr-3">{formatMs(row.latencyMs)}</td>
                      <td className="py-3 pr-3">{row.modelCalls}</td>
                      <td className="py-3 pr-3">{row.toolCalls}</td>
                      <td className="py-3 pr-3">{formatInt(row.inputTokens)}</td>
                      <td className="py-3 pr-3">{formatInt(row.outputTokens)}</td>
                      <td className="py-3 pr-3">{row.estimatedCostUsd.toFixed(4)}</td>
                      <td className="py-3 pr-3">{row.estimatedGroqUsd.toFixed(4)}</td>
                      <td className="py-3 pr-3">{row.piiLeaks}</td>
                      <td className="py-3">{row.toolErrors}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-8 max-w-3xl text-sm leading-relaxed text-muted">
            Prior open-source inspiration: Cardiac Companion v5.0.0 at{" "}
            <a
              className="text-leaf underline decoration-leaf underline-offset-4"
              href="https://github.com/aminmohammed2k7-lgtm/cardiac-companion"
            >
              github.com/aminmohammed2k7-lgtm/cardiac-companion
            </a>
            . This desk is a separate tracing study, not that application.
          </p>
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-xs tracking-wide text-muted uppercase">{label}</span>
      <span className="mt-0.5 block font-medium">{value}</span>
    </span>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line bg-card px-3 py-3">
      <span className="block text-sm text-muted">{label}</span>
      <span className="mt-1 block text-lg font-medium">{value}</span>
    </div>
  );
}

function Waterfall({ spans, totalMs }: { spans: Span[]; totalMs: number }) {
  const total = Math.max(totalMs, ...spans.map((span) => (span.startMs ?? 0) + span.durationMs), 1);

  return (
    <div className="min-w-0 rounded-md border border-line bg-card p-5 md:p-6">
      <div className="flex items-center gap-2">
        <TimerReset className="size-4 text-leaf" aria-hidden="true" />
        <h2 className="font-display text-2xl">Trace</h2>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Span colors">
        {LEGEND.map((item) => (
          <li key={item.label} className={`rounded-md px-2 py-1 text-xs ${item.chip}`}>
            {item.label}
          </li>
        ))}
      </ul>
      {spans.length === 0 ? (
        <p className="mt-4 text-sm text-muted">This recording has no spans.</p>
      ) : (
      <ol className="mt-5 flex flex-col gap-4">
        {spans.map((span, index) => {
          const meta = spanMeta(span);
          const start = span.startMs ?? 0;
          const left = (start / total) * 100;
          const width = Math.max((span.durationMs / total) * 100, 0);
          return (
            <li key={`${span.name}-${index}`} className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 text-xs ${meta.chip}`}>
                    {meta.label}
                  </span>
                  <span className="text-sm font-medium">{span.name}</span>
                  {span.status === "error" ? (
                    <span className="rounded-sm bg-clay px-1.5 py-0.5 text-xs font-medium text-white">error</span>
                  ) : null}
                </div>
                <span className="text-sm text-muted tabular-nums">
                  {formatMs(span.durationMs)}
                </span>
              </div>
              <div className="relative mt-2 h-2.5 rounded-sm bg-paper-deep">
                <div
                  className={`absolute top-0 h-2.5 rounded-sm ${meta.bar}${span.status === "error" ? " ring-2 ring-clay" : ""}`}
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    minWidth: span.durationMs > 0 ? "6px" : "0",
                  }}
                />
              </div>
            </li>
          );
        })}
      </ol>
      )}
    </div>
  );
}
