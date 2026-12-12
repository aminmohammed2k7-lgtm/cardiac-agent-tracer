const dryRun = process.argv.includes("--dry-run") || process.env.DRY_RUN === "1";

if (dryRun) {
  const { printDryRun } = await import("./harness.mjs");
  printDryRun();
} else {
  const { runLiveEval } = await import("./agent.mjs");
  await runLiveEval();
}
