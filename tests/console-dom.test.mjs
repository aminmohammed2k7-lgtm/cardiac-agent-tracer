import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { formatMs, renderReplayHtml, summarizeBenchmark } from "../src/bench.mjs";
import { compareVersions } from "../src/harness.mjs";
import { themeControlState } from "../src/theme-state.mjs";

const report = compareVersions();
const html = renderReplayHtml(summarizeBenchmark(report), report);

function drillSection(source) {
  const start = source.indexOf('id="drills"');
  const end = source.indexOf("</section>", start);
  return source.slice(start, end);
}

describe("replay console", () => {
  it("renders each of the eight drills once", () => {
    const section = drillSection(html);
    const buttons = section.match(/<button type="button" class="drill"/g) || [];
    assert.equal(buttons.length, 8);
    const titles = [...section.matchAll(/<span>([^<]+)<\/span>/g)].map((match) => match[1]);
    assert.equal(new Set(titles).size, 8);
    assert.equal(section.includes('aria-pressed="true"'), true);
  });

  it("formats Table 2 latency with grouped milliseconds", () => {
    assert.equal(formatMs(3252.4), "3,252 ms");
    assert.equal(formatMs(2738), "2,738 ms");
    assert.equal(formatMs(0.4), "0.4 ms");
    assert.equal(html.includes("3252.4 ms"), false);
    assert.equal(html.includes(">3,252 ms<"), true);
    assert.equal(html.includes(">2,738 ms<"), true);
    assert.equal(html.includes(">2,602 ms<"), true);
  });

  it("explains the 6-span live trace versus the 10-span dry-run", () => {
    assert.equal(html.includes("recorded 6 spans and 6.29 s"), true);
    assert.equal(html.includes("different span trees"), true);
    assert.equal(html.includes("not a live model reply"), true);
  });

  it("hides the author org field and syncs the theme control", () => {
    assert.equal(html.includes("Author internal lookup (requires author Sentry org access)"), true);
    assert.equal(html.includes("<details class=\"author-lookup\">"), true);
    const details = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    assert.equal(details.includes('id="sentry-base"'), true);
    assert.equal(html.includes('href="#main"'), true);
    assert.equal(html.includes("Skip to benchmark"), true);
    assert.equal(html.includes('id="main"'), true);
    assert.equal(html.includes("Content-Security-Policy"), true);
    assert.equal(html.includes('name="description"'), true);
    assert.equal(html.includes("og:title"), true);
    assert.equal(html.includes('matchMedia("(prefers-color-scheme: dark)")'), true);
    assert.equal(html.includes('setAttribute("aria-pressed"'), true);
    const versionStart = html.indexOf('id="versions"');
    const versions = html.slice(versionStart, html.indexOf("</div>", versionStart));
    assert.equal(versions.includes("<h2>"), false);
    assert.equal(versions.includes("<h3>v1.0</h3>"), true);
    assert.equal(versions.includes("aria-pressed"), false);
  });

  it("keeps the flagship row to three drills", () => {
    const start = html.indexOf('id="judge"');
    const section = html.slice(start, html.indexOf("</div>", start));
    assert.equal((section.match(/<button/g) || []).length, 3);
    assert.equal(section.includes("en-diet-staircase"), true);
    assert.equal(section.includes("am-pagume-repair"), true);
    assert.equal(section.includes("en-inr-adversarial"), true);
    assert.equal(section.includes("om-gomen-shiro"), false);
  });

  it("does not call the desk API from GitHub Pages", () => {
    assert.equal(html.includes('host.endsWith(".github.io")'), true);
    assert.equal(html.includes('location.port === "8787"'), true);
  });

  it("labels sums, unmapped traces, and what the screenshots actually show", () => {
    assert.equal(html.includes("Dry-run sum"), true);
    assert.equal(html.includes("not mapped"), true);
    assert.equal(html.includes("177 spans"), true);
    assert.equal(html.includes("red error badge is not"), true);
    assert.equal(html.includes("one check_warfarin_diet_reference"), true);
    assert.equal(html.includes("0.07 ms"), true);
  });
});

describe("theme control state", () => {
  it("follows the operating system when no theme is stored", () => {
    assert.deepEqual(themeControlState("", true), {
      dataTheme: "dark",
      ariaPressed: "true",
      label: "Dark theme",
    });
    assert.deepEqual(themeControlState("", false), {
      dataTheme: "light",
      ariaPressed: "false",
      label: "Dark theme",
    });
  });

  it("lets an explicit choice override the operating system", () => {
    assert.equal(themeControlState("light", true).label, "Dark theme");
    assert.equal(themeControlState("light", true).ariaPressed, "false");
    assert.equal(themeControlState("dark", false).ariaPressed, "true");
  });
});

describe("replay source", () => {
  it("does not hardcode the invisible active-button subtext color", () => {
    const source = readFileSync(new URL("../replay/console.html", import.meta.url), "utf8");
    assert.equal(source.includes("rgba(244, 245, 242, 0.78)"), false);
    assert.equal(source.includes("--choice-active-sub"), true);
    assert.equal(source.includes("--line: #7c847e"), true);
    assert.equal(source.includes("--line: #76827c"), true);
    assert.equal(source.includes(".legend .clay { background: #9a341f; color: #fff; }"), true);
    assert.equal(source.includes('aria-live="polite"'), true);
    assert.equal(source.includes("Input tokens"), true);
    assert.equal(source.includes(">In tok<"), false);
    assert.equal(source.includes("This screenshot did not load."), true);
    assert.equal(source.includes("Live trace ID: not mapped."), true);
    const desk = readFileSync(new URL("../src/components/care-desk.tsx", import.meta.url), "utf8");
    assert.equal(desk.includes('scope="col"'), true);
    assert.equal(desk.includes('aria-label="Flagship drills"'), true);
    assert.equal(desk.includes('aria-label="All eight drills"'), true);
    const router = readFileSync(new URL("../src/router.tsx", import.meta.url), "utf8");
    assert.equal(router.includes("defaultNotFoundComponent"), true);
    assert.equal(router.includes("defaultPendingComponent"), true);
    const errors = readFileSync(new URL("../src/lib/error-component.tsx", import.meta.url), "utf8");
    assert.equal(errors.includes("Reload this page"), true);
    assert.equal(errors.includes("Loading the dry-run"), true);
    assert.equal(source.includes('class="theme"'), true);
    assert.equal(source.includes(".sentry-input[aria-invalid=\"true\"]"), true);
    assert.equal(source.includes("formatLatency(span.durationMs)"), true);
    assert.equal(source.includes("noto-sans-ethiopic-400.woff2"), true);
    assert.equal(source.includes('id="drill-title" class="muted" aria-live="polite"'), true);
    const titleAt = source.indexOf('id="drill-title"');
    const headClose = source.lastIndexOf("</div>", titleAt);
    assert.equal(headClose > source.indexOf("<h2>This drill, three recordings</h2>"), true);
    assert.equal(source.slice(source.indexOf("<h2>This drill, three recordings</h2>"), headClose).includes("drill-title"), false);
    assert.equal(source.includes("Three languages"), true);
    assert.equal(source.includes("EN, AM, OM"), false);
    assert.equal(source.includes("Showing \" + state.version"), true);
    assert.equal(source.includes("button:disabled:hover"), true);
    assert.equal(desk.includes('aria-labelledby="cost-heading"'), true);
    assert.equal(source.includes('err.textContent = "error"'), true);
    assert.equal(source.includes(".badge.clay, .legend .clay { background: #9a341f; color: #fff; }"), true);
    assert.equal(desk.includes("ring-2 ring-clay"), true);
    assert.equal(desk.includes('>error</span>'), true);
    assert.equal(source.includes("That URL is not an https sentry.io host."), true);
    assert.equal(desk.includes("No drills in this replay"), true);
    assert.equal(desk.includes("This recording has no spans."), true);
    const headStart = source.indexOf("<h2>This drill, three recordings</h2>");
    const head = source.slice(headStart, source.indexOf("</div>", headStart));
    assert.equal(head.includes('id="span-reconcile"'), false);
    assert.equal(source.includes('id="span-reconcile"'), true);
    assert.equal(source.includes("formatLatency(peer.latencyMs)"), true);
    assert.equal(source.includes("button.appendChild(dl)"), false);
    assert.equal(source.includes('loading="lazy"'), true);
  });
});
