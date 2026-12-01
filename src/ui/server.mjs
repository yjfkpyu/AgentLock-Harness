/**
 * AgentLock Harness v3.5.0 — Zero-Dependency Local Web Console HTTP/SSE Server
 *
 * Security invariants:
 *   1. Strictly binds 127.0.0.1 only (never 0.0.0.0).
 *   2. Per-startup 24-byte cryptographic random session token checked via timingSafeEqual.
 *   3. All /api/* endpoints enforce Host allowlist (DNS Rebinding), Origin allowlist (CSRF),
 *      and X-ALH-Token header.
 *   4. Strict CSP (per-request nonce), X-Frame-Options: DENY, nosniff, CORP: same-origin.
 *   5. Never writes UI assets or state files into target user repositories.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  validateWorkspaceDir,
  getWorkspaceMeta,
  getHealthSnapshot,
  getDoctorReport,
  installSingleTool,
  runAdoptAction,
  runInitAction,
  compileWorkspaceRules,
  toggleWorkspaceHooks,
  listWorkspaceChanges,
  readChangeDetail,
  saveChangeDetail,
  createWorkspaceChange,
  archiveWorkspaceChange,
  getWorkspaceTasks,
  createWorkspaceTask,
  performTaskAction,
  getEvalCatalog,
  listLocalEvalReports,
  spawnCliStream,
  runEvalStream,
} from "./service.mjs";
import { computeStats } from "../core/audit.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const LOOPBACK_HOST = "127.0.0.1";
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function safeTokenEqual(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  const a = Buffer.from(provided, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildSecurityHeaders(nonce = null) {
  const headers = {
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cache-Control": "no-store",
  };
  if (nonce) {
    headers["Content-Security-Policy"] = [
      "default-src 'self'",
      `script-src 'nonce-${nonce}'`,
      "style-src 'self'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join("; ");
  }
  return headers;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...buildSecurityHeaders(),
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error("Request body exceeds 2 MB limit.");
        err.statusCode = 413;
        req.destroy(err);
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      const raw = Buffer.concat(chunks).toString("utf-8").trim();
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          const err = new Error("JSON body must be an object.");
          err.statusCode = 400;
          return reject(err);
        }
        resolve(parsed);
      } catch {
        const err = new Error("Invalid JSON body.");
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function initSse(res) {
  res.writeHead(200, {
    ...buildSecurityHeaders(),
    "Content-Type": "text/event-stream; charset=utf-8",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });
  return {
    send(event, data) {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    end() {
      if (!res.writableEnded && !res.destroyed) res.end();
    },
  };
}

export function createUiServer({
  workspaceDir = process.cwd(),
  port = 4318,
  token = crypto.randomBytes(24).toString("hex"),
} = {}) {
  let activeWorkspace = validateWorkspaceDir(workspaceDir);
  let boundPort = port;

  const isAllowedHost = (hostHeader) => {
    if (!hostHeader || typeof hostHeader !== "string") return false;
    const h = hostHeader.toLowerCase().trim();
    return h === `127.0.0.1:${boundPort}` || h === `localhost:${boundPort}`;
  };

  const isAllowedOrigin = (originHeader) => {
    if (!originHeader) return true;
    const o = String(originHeader).toLowerCase().trim();
    return o === `http://127.0.0.1:${boundPort}` || o === `http://localhost:${boundPort}`;
  };

  const server = http.createServer(async (req, res) => {
    try {
      const hostHeader = req.headers.host;
      if (!isAllowedHost(hostHeader)) {
        return sendJson(res, 403, { ok: false, error: "Forbidden host header (DNS rebinding protection)." });
      }

      const url = new URL(req.url || "/", `http://${LOOPBACK_HOST}:${boundPort}`);
      const pathname = decodeURIComponent(url.pathname);
      const method = (req.method || "GET").toUpperCase();

      // 1. Static frontend assets (non-API)
      if (!pathname.startsWith("/api/")) {
        if (method !== "GET" && method !== "HEAD") {
          return sendJson(res, 405, { ok: false, error: "Method not allowed." });
        }
        const relFile = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const resolved = path.resolve(PUBLIC_DIR, relFile);
        if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== path.join(PUBLIC_DIR, "index.html")) {
          return sendJson(res, 403, { ok: false, error: "Forbidden path." });
        }
        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
          return sendJson(res, 404, { ok: false, error: "Not found." });
        }
        const ext = path.extname(resolved).toLowerCase();
        const mime = STATIC_MIME[ext] || "application/octet-stream";
        if (ext === ".html") {
          const nonce = crypto.randomBytes(16).toString("base64");
          const html = fs.readFileSync(resolved, "utf-8").replaceAll("__CSP_NONCE__", nonce);
          res.writeHead(200, {
            ...buildSecurityHeaders(nonce),
            "Content-Type": mime,
            "Content-Length": Buffer.byteLength(html),
          });
          return res.end(method === "HEAD" ? undefined : html);
        }
        const buf = fs.readFileSync(resolved);
        res.writeHead(200, {
          ...buildSecurityHeaders(),
          "Content-Type": mime,
          "Content-Length": buf.length,
        });
        return res.end(method === "HEAD" ? undefined : buf);
      }

      // 2. Hard API Security Gate (Origin + Fetch Metadata + Session Token)
      const originHeader = req.headers.origin;
      if (originHeader && !isAllowedOrigin(originHeader)) {
        return sendJson(res, 403, { ok: false, error: "Forbidden origin (CSRF protection)." });
      }
      const secFetchSite = req.headers["sec-fetch-site"];
      if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
        return sendJson(res, 403, { ok: false, error: "Forbidden cross-site API request." });
      }

      const providedToken = req.headers["x-alh-token"];
      if (!safeTokenEqual(providedToken, token)) {
        return sendJson(res, 401, { ok: false, error: "Unauthorized: missing or invalid X-ALH-Token." });
      }

      // 3. API Routes
      if (method === "GET" && pathname === "/api/meta") {
        return sendJson(res, 200, { ok: true, ...getWorkspaceMeta(activeWorkspace) });
      }

      if (method === "POST" && pathname === "/api/workspace") {
        const body = await readJsonBody(req);
        activeWorkspace = validateWorkspaceDir(body.path);
        return sendJson(res, 200, { ok: true, ...getWorkspaceMeta(activeWorkspace) });
      }

      if (method === "GET" && pathname === "/api/health") {
        const snap = await getHealthSnapshot(activeWorkspace);
        return sendJson(res, 200, { ok: true, ...snap });
      }

      if (method === "GET" && pathname === "/api/doctor") {
        const mode = url.searchParams.get("mode") || null;
        return sendJson(res, 200, { ok: true, ...getDoctorReport(mode) });
      }

      if (method === "POST" && pathname === "/api/doctor/install") {
        const body = await readJsonBody(req);
        if (!body.toolId) return sendJson(res, 400, { ok: false, error: "toolId is required." });
        const result = installSingleTool(String(body.toolId), { dryRun: Boolean(body.dryRun) });
        return sendJson(res, 200, result);
      }

      if (method === "POST" && pathname === "/api/adopt/preview") {
        const body = await readJsonBody(req);
        const result = await runAdoptAction(activeWorkspace, body, { dryRun: true });
        return sendJson(res, 200, result);
      }

      if (method === "POST" && pathname === "/api/adopt/apply") {
        const body = await readJsonBody(req);
        if (!body.confirmed) {
          return sendJson(res, 400, { ok: false, error: "Explicit confirmation (confirmed: true) is required before writing." });
        }
        if (body.docsStrategy === "archive-switch" && !body.confirmArchive) {
          return sendJson(res, 400, {
            ok: false,
            error: "Explicit archive confirmation (confirmArchive: true) is required for docsStrategy=archive-switch.",
          });
        }
        const result = await runAdoptAction(activeWorkspace, body, { dryRun: false });
        if (!result.ok) {
          return sendJson(res, 400, result);
        }
        return sendJson(res, 200, result);
      }

      if (method === "POST" && pathname === "/api/init/preview") {
        const body = await readJsonBody(req);
        const result = await runInitAction(activeWorkspace, body, { dryRun: true });
        return sendJson(res, 200, result);
      }

      if (method === "POST" && pathname === "/api/init/apply") {
        const body = await readJsonBody(req);
        if (!body.confirmed) {
          return sendJson(res, 400, { ok: false, error: "Explicit confirmation (confirmed: true) is required before writing." });
        }
        const result = await runInitAction(activeWorkspace, body, { dryRun: false });
        return sendJson(res, 200, result);
      }

      if (method === "POST" && pathname === "/api/verify") {
        const body = await readJsonBody(req);
        const sse = initSse(res);
        const args = ["verify", activeWorkspace];
        if (body.strict) args.push("--strict");
        if (body.runChecks) args.push("--run-checks");
        const cliCommand = `alh verify "${activeWorkspace}"${body.strict ? " --strict" : ""}${body.runChecks ? " --run-checks" : ""}`;
        sse.send("start", { command: cliCommand });
        const result = await spawnCliStream(args, { cwd: activeWorkspace }, (ev) => sse.send(ev.type, ev));
        sse.send("done", { ...result, cliCommand });
        return sse.end();
      }

      if (method === "POST" && pathname === "/api/review") {
        const body = await readJsonBody(req);
        const sse = initSse(res);
        const args = ["review", activeWorkspace];
        if (body.reviewer) args.push("--reviewer", String(body.reviewer));
        const cliCommand = `alh review "${activeWorkspace}"${body.reviewer ? ` --reviewer ${body.reviewer}` : ""}`;
        sse.send("start", { command: cliCommand });
        const result = await spawnCliStream(args, { cwd: activeWorkspace }, (ev) => sse.send(ev.type, ev));
        sse.send("done", { ...result, cliCommand });
        return sse.end();
      }

      if (method === "POST" && pathname === "/api/rules/compile") {
        const result = compileWorkspaceRules(activeWorkspace);
        return sendJson(res, 200, result);
      }

      if (method === "POST" && pathname === "/api/hooks/toggle") {
        const body = await readJsonBody(req);
        const result = toggleWorkspaceHooks(activeWorkspace, {
          enable: Boolean(body.enable),
          force: Boolean(body.force),
        });
        return sendJson(res, 200, result);
      }

      if (method === "GET" && pathname === "/api/stats") {
        const daysParam = url.searchParams.get("days");
        const days = daysParam ? Number.parseInt(daysParam, 10) : null;
        return sendJson(res, 200, { ok: true, stats: computeStats(activeWorkspace, { days }) });
      }

      if (method === "GET" && pathname === "/api/changes") {
        return sendJson(res, 200, { ok: true, ...listWorkspaceChanges(activeWorkspace) });
      }

      if (method === "POST" && pathname === "/api/changes") {
        const body = await readJsonBody(req);
        const result = createWorkspaceChange(activeWorkspace, body);
        return sendJson(res, 201, { ok: true, ...result });
      }

      const changeArchiveMatch = pathname.match(/^\/api\/changes\/([^/]+)\/archive$/);
      if (method === "POST" && changeArchiveMatch) {
        const body = await readJsonBody(req);
        const result = archiveWorkspaceChange(activeWorkspace, changeArchiveMatch[1], body);
        return sendJson(res, 200, { ok: true, ...result });
      }

      const changeDetailMatch = pathname.match(/^\/api\/changes\/([^/]+)$/);
      if (changeDetailMatch) {
        const slug = changeDetailMatch[1];
        if (method === "GET") {
          return sendJson(res, 200, { ok: true, change: readChangeDetail(activeWorkspace, slug) });
        }
        if (method === "PUT") {
          const body = await readJsonBody(req);
          const updated = saveChangeDetail(activeWorkspace, slug, body);
          return sendJson(res, 200, { ok: true, change: updated });
        }
      }

      if (method === "GET" && pathname === "/api/tasks") {
        return sendJson(res, 200, { ok: true, ...getWorkspaceTasks(activeWorkspace) });
      }

      if (method === "POST" && pathname === "/api/tasks") {
        const body = await readJsonBody(req);
        const result = createWorkspaceTask(activeWorkspace, body);
        return sendJson(res, 201, result);
      }

      const taskActionMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/action$/);
      if (method === "POST" && taskActionMatch) {
        const body = await readJsonBody(req);
        const result = performTaskAction(activeWorkspace, taskActionMatch[1], body.action, body);
        return sendJson(res, 200, result);
      }

      if (method === "GET" && pathname === "/api/eval/cases") {
        return sendJson(res, 200, { ok: true, ...getEvalCatalog() });
      }

      if (method === "GET" && pathname === "/api/eval/reports") {
        return sendJson(res, 200, { ok: true, reports: listLocalEvalReports(activeWorkspace) });
      }

      if (method === "POST" && pathname === "/api/eval/run") {
        const body = await readJsonBody(req);
        const sse = initSse(res);
        try {
          const result = await runEvalStream(body, (ev) => sse.send(ev.type, ev));
          sse.send("done", result);
        } catch (err) {
          sse.send("error", { message: err.message });
        }
        return sse.end();
      }

      return sendJson(res, 404, { ok: false, error: `Unknown API route: ${method} ${pathname}` });
    } catch (err) {
      const status = err.statusCode || 400;
      if (!res.headersSent) {
        sendJson(res, status, { ok: false, error: err.message || "Internal server error." });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  return {
    server,
    token,
    getWorkspace: () => activeWorkspace,
    start() {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, LOOPBACK_HOST, () => {
          const addr = server.address();
          boundPort = typeof addr === "object" && addr ? addr.port : port;
          const baseUrl = `http://${LOOPBACK_HOST}:${boundPort}`;
          const authUrl = `${baseUrl}/?token=${token}`;
          resolve({
            host: LOOPBACK_HOST,
            port: boundPort,
            baseUrl,
            authUrl,
            token,
            workspace: activeWorkspace,
          });
        });
      });
    },
    close() {
      return new Promise((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
