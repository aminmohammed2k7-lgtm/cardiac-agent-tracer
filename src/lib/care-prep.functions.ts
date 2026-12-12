import { createServerFn } from "@tanstack/react-start";
import type { CareCatalog } from "@/components/care-desk";

export const getCarePrepCatalog = createServerFn({ method: "GET" }).handler(async (): Promise<CareCatalog> => {
  const { compareVersions, listScenarios } = await import("../harness.mjs");
  const report = compareVersions();
  return {
    scenarios: listScenarios(),
    summary: report.summary,
    forensic: {
      tokens: {
        staircaseV1: report.forensic.tokens.staircaseV1,
        staircaseV2: report.forensic.tokens.staircaseV2,
      },
      silentTool: { v2NextDue: report.forensic.silentTool.v2NextDue },
    },
    runs: report.runs,
  } as unknown as CareCatalog;
});
