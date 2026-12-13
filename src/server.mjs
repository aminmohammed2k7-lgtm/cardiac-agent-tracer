import path from "node:path";
import { fileURLToPath } from "node:url";
import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import { compareVersions, listScenarios, runScenario, VERSIONS } from "./harness.mjs";

const handleTanstack = createStartHandler(defaultStreamHandler);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function handleApi(request) {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/health") {
    return json({ ok: true, mode: "dry-run", versions: VERSIONS });
  }
  if (request.method === "GET" && url.pathname === "/api/scenarios") {
    return json({ scenarios: listScenarios(), versions: VERSIONS });
  }
  if (request.method === "GET" && url.pathname === "/api/compare") {
    return json(compareVersions());
  }
  if (request.method === "POST" && url.pathname === "/api/run") {
    const body = await request.json().catch(() => ({}));
    if (!body.scenarioId) return json({ error: "scenarioId is required" }, 400);
    try {
      return json(runScenario(body.scenarioId, body.version || "v3.0"));
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Invalid request" }, 400);
    }
  }
  return null;
}

export default {
  async fetch(request, ...rest) {
    if (new URL(request.url).pathname.startsWith("/api/")) {
      const api = await handleApi(request);
      if (api) return api;
    }
    return handleTanstack(request, ...rest);
  },
};

function runningAsCli() {
  const entry = process.argv[1];
  if (!entry) return false;
  return fileURLToPath(import.meta.url) === path.resolve(entry);
}

if (runningAsCli()) {
  const { default: express } = await import("express");
  const app = express();
  const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
  app.use(express.json({ limit: "1mb" }));
  app.use(express.static(publicDir));
  app.use(async (req, res) => {
    const host = req.headers.host || "127.0.0.1";
    const request = new Request(`http://${host}${req.originalUrl || req.url}`, {
      method: req.method,
      headers: { "content-type": req.headers["content-type"] || "" },
      body: req.method === "GET" || req.method === "HEAD" ? undefined : JSON.stringify(req.body ?? {}),
    });
    const response = await handleApi(request);
    if (!response) {
      res.sendFile(path.join(publicDir, "replay.html"));
      return;
    }
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.send(await response.text());
  });
  const port = Number(process.env.PORT || 8787);
  app.listen(port, "0.0.0.0", () => {
    console.log(`Cardiac Agent Tracer desk listening on ${port} (dry-run)`);
  });
}
