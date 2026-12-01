import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { parseArgs } from "../bin/agentlock-harness.mjs";
import { PKG_VERSION } from "../src/core/version.mjs";
import { createUiServer } from "../src/ui/server.mjs";

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeBrownfieldGitRepo() {
  const dir = makeTempDir("alh-v35-ui-");
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "demo-app", version: "1.0.0", scripts: { test: "node -e \"process.exit(0)\"" } }, null, 2) + "\n",
    "utf-8"
  );
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/index.mjs"), "export const answer = 42;\n", "utf-8");
  spawnSync("git", ["init"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["config", "user.email", "test@example.com"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["config", "user.name", "Test"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["add", "."], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["commit", "-m", "init"], { cwd: dir, encoding: "utf-8" });
  return dir;
}

function listFilesSnapshot(dir) {
  const out = [];
  const walk = (cur) => {
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      if (ent.name === ".git") continue;
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) walk(full);
      else out.push(path.relative(dir, full));
    }
  };
  walk(dir);
  return out.sort();
}

function rawHttpRequest({ port, method = "GET", reqPath = "/", headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, method, path: reqPath, headers },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf-8"),
          });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

function parseSseFrames(raw) {
  const frames = [];
  for (const block of raw.split("\n\n")) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    let event = "message";
    let data = "";
    for (const line of trimmed.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data += line.slice(5).trim();
    }
    if (data) frames.push({ event, data: JSON.parse(data) });
  }
  return frames;
}

test("parseArgs parses alh ui flags cleanly and package.json has zero runtime dependencies", () => {
  const parsed = parseArgs(["ui", "./my-repo", "--port", "4399", "--no-open"]);
  assert.equal(parsed.command, "ui");
  assert.equal(parsed.flags.target, "./my-repo");
  assert.equal(parsed.flags.port, "4399");
  assert.equal(parsed.flags.noOpen, true);

  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf-8"));
  assert.equal(PKG_VERSION, pkg.version);
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, "Zero third-party runtime dependencies invariant");
});

test("alh ui enforces 127.0.0.1 binding, CSRF Origin, DNS-rebinding Host, Token auth, CSP, and zero target pollution", async () => {
  const repoDir = makeBrownfieldGitRepo();
  const beforeFiles = listFilesSnapshot(repoDir);
  const ui = createUiServer({ workspaceDir: repoDir, port: 0 });
  const info = await ui.start();

  try {
    assert.equal(info.host, "127.0.0.1");
    assert.equal(ui.server.address().address, "127.0.0.1");
    assert.ok(info.token.length >= 48);

    // 1. Index HTML serves strict CSP with nonce & security headers
    const htmlRes = await fetch(`${info.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const csp = htmlRes.headers.get("content-security-policy") || "";
    assert.match(csp, /script-src 'nonce-[^']+'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(htmlRes.headers.get("x-frame-options"), "DENY");
    assert.equal(htmlRes.headers.get("x-content-type-options"), "nosniff");
    const htmlText = await htmlRes.text();
    assert.ok(!htmlText.includes("__CSP_NONCE__"), "CSP nonce placeholder must be substituted");

    // 2. Missing / wrong token -> 401
    const noTok = await fetch(`${info.baseUrl}/api/health`);
    assert.equal(noTok.status, 401);
    const badTok = await fetch(`${info.baseUrl}/api/health`, {
      headers: { "X-ALH-Token": "0".repeat(info.token.length) },
    });
    assert.equal(badTok.status, 401);

    // 3. Evil Origin -> 403 (CSRF protection)
    const badOrigin = await fetch(`${info.baseUrl}/api/health`, {
      headers: { "X-ALH-Token": info.token, Origin: "https://evil.example" },
    });
    assert.equal(badOrigin.status, 403);

    // 4. Evil Host -> 403 (DNS Rebinding protection)
    const badHost = await rawHttpRequest({
      port: info.port,
      reqPath: "/api/health",
      headers: { Host: `evil.example:${info.port}`, "X-ALH-Token": info.token },
    });
    assert.equal(badHost.status, 403);

    // 5. Static path traversal rejected
    const trav = await rawHttpRequest({
      port: info.port,
      reqPath: "/%2e%2e/server.mjs",
      headers: { Host: `127.0.0.1:${info.port}` },
    });
    assert.ok(trav.status === 403 || trav.status === 404);

    // 6. Read-only APIs + adopt preview cause ZERO target repository file pollution
    const headers = { "X-ALH-Token": info.token, "Content-Type": "application/json" };
    const meta = await (await fetch(`${info.baseUrl}/api/meta`, { headers })).json();
    assert.equal(meta.ok, true);
    assert.equal(meta.dirInfo.kind, "brownfield");

    const preview = await (
      await fetch(`${info.baseUrl}/api/adopt/preview`, {
        method: "POST",
        headers,
        body: JSON.stringify({ lean: true, hosts: ["codex"], skipEnvCheck: true }),
      })
    ).json();
    assert.equal(preview.ok, true);
    assert.equal(preview.dryRun, true);
    assert.ok(Array.isArray(preview.harnessPlanned) && preview.harnessPlanned.length > 0);
    assert.deepEqual(preview.harnessWritten, [], "Dry-run must not write files");

    // Unconfirmed apply rejected with 400
    const unconfirmed = await fetch(`${info.baseUrl}/api/adopt/apply`, {
      method: "POST",
      headers,
      body: JSON.stringify({ lean: true, hosts: ["codex"] }),
    });
    assert.equal(unconfirmed.status, 400);

    // Invalid workspace switch rejected with 400
    const badWs = await fetch(`${info.baseUrl}/api/workspace`, {
      method: "POST",
      headers,
      body: JSON.stringify({ path: path.join(repoDir, "does-not-exist-xyz") }),
    });
    assert.equal(badWs.status, 400);

    assert.deepEqual(listFilesSnapshot(repoDir), beforeFiles, "Running alh ui & preview must leave target repo untouched");
  } finally {
    await ui.close();
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("alh ui end-to-end APIs: adopt -> health -> hooks -> change/SPEC crystallization -> DAG task -> SSE verify & eval", async () => {
  const repoDir = makeBrownfieldGitRepo();
  const ui = createUiServer({ workspaceDir: repoDir, port: 0 });
  const info = await ui.start();
  const headers = { "X-ALH-Token": info.token, "Content-Type": "application/json" };

  try {
    // 1. Confirmed adopt apply
    const adoptRes = await (
      await fetch(`${info.baseUrl}/api/adopt/apply`, {
        method: "POST",
        headers,
        body: JSON.stringify({ confirmed: true, lean: true, hosts: ["codex"], skipEnvCheck: true }),
      })
    ).json();
    assert.equal(adoptRes.ok, true);
    assert.equal(adoptRes.dryRun, false);

    // 2. Health snapshot reflects adopted repo, rules synced, Git hooks active
    const health = await (await fetch(`${info.baseUrl}/api/health`, { headers })).json();
    assert.equal(health.ok, true);
    assert.equal(health.dirInfo.kind, "adopted");
    assert.equal(health.rules.ok, true);
    assert.equal(health.hooks.active, true);
    assert.equal(health.budgets.length, 3);

    // 3. Toggle Git hooks off then back on
    const offRes = await (
      await fetch(`${info.baseUrl}/api/hooks/toggle`, { method: "POST", headers, body: JSON.stringify({ enable: false }) })
    ).json();
    assert.equal(offRes.status.active, false);
    const onRes = await (
      await fetch(`${info.baseUrl}/api/hooks/toggle`, { method: "POST", headers, body: JSON.stringify({ enable: true }) })
    ).json();
    assert.equal(onRes.status.active, true);

    // 4. Create Spec change, check off all acceptance boxes, and archive to crystallize SPEC.md
    const created = await (
      await fetch(`${info.baseUrl}/api/changes`, {
        method: "POST",
        headers,
        body: JSON.stringify({ slug: "ui-smoke-change", title: "UI Smoke Contract" }),
      })
    ).json();
    assert.equal(created.ok, true);
    assert.ok(created.detail.checklist.length > 0);

    for (const item of created.detail.checklist) {
      await fetch(`${info.baseUrl}/api/changes/ui-smoke-change`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ toggleLineIndex: item.lineIndex, checked: true }),
      });
    }
    const afterCheck = await (await fetch(`${info.baseUrl}/api/changes/ui-smoke-change`, { headers })).json();
    assert.equal(afterCheck.change.readyToArchive, true);

    const archived = await (
      await fetch(`${info.baseUrl}/api/changes/ui-smoke-change/archive`, {
        method: "POST",
        headers,
        body: JSON.stringify({ syncSpec: true }),
      })
    ).json();
    assert.equal(archived.ok, true);
    assert.ok(fs.existsSync(path.join(repoDir, "docs/06-dev-guide/SPEC.md")));

    // 5. DAG task create & complete
    const taskRes = await (
      await fetch(`${info.baseUrl}/api/tasks`, {
        method: "POST",
        headers,
        body: JSON.stringify({ title: "Verify UI task API", priority: "P0" }),
      })
    ).json();
    assert.equal(taskRes.ok, true);
    const doneRes = await (
      await fetch(`${info.baseUrl}/api/tasks/${taskRes.task.id}/action`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "done", evidence: "v35 test" }),
      })
    ).json();
    assert.equal(doneRes.task.status, "done");

    // 6. SSE Verify stream succeeds
    const verifyRes = await fetch(`${info.baseUrl}/api/verify`, {
      method: "POST",
      headers,
      body: JSON.stringify({ strict: false, runChecks: false }),
    });
    assert.equal(verifyRes.status, 200);
    assert.match(verifyRes.headers.get("content-type") || "", /text\/event-stream/);
    const verifyFrames = parseSseFrames(await verifyRes.text());
    const verifyDone = verifyFrames.find((f) => f.event === "done");
    assert.ok(verifyDone && verifyDone.data.ok === true, "SSE verify should pass cleanly");

    // 7. SSE Eval stream runs isolated mock-oracle fixture
    const evalRes = await fetch(`${info.baseUrl}/api/eval/run`, {
      method: "POST",
      headers,
      body: JSON.stringify({ suite: "core", cases: ["E03"], arms: ["baseline", "v3"], agent: "mock-oracle" }),
    });
    assert.equal(evalRes.status, 200);
    const evalFrames = parseSseFrames(await evalRes.text());
    const evalDone = evalFrames.find((f) => f.event === "done");
    assert.ok(evalDone && evalDone.data.report.summaryByArm.v3.passRatePct === 100);
  } finally {
    await ui.close();
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("alh ui health reports unadopted state without false v1 errors and auto-detects English AGENTS.md budget", async () => {
  const repoDir = makeBrownfieldGitRepo();
  // Hand-authored English AGENTS.md (~2,200 chars, well within EN 3600 cap, exceeds ZH 1400 cap)
  fs.writeFileSync(
    path.join(repoDir, "AGENTS.md"),
    "# Maintaining Demo App\n\n" + "Keep code clean and well tested with deterministic checks.\n".repeat(38),
    "utf-8"
  );
  const ui = createUiServer({ workspaceDir: repoDir, port: 0 });
  const info = await ui.start();
  const headers = { "X-ALH-Token": info.token };

  try {
    const health = await (await fetch(`${info.baseUrl}/api/health`, { headers })).json();
    assert.equal(health.ok, true);
    assert.equal(health.summaryStatus.level, "unadopted");
    assert.equal(health.summaryStatus.criticalIssues, 0);
    assert.equal(health.v1Docs.checked, false, "Unadopted repos must not run strict v1 validation");
    assert.equal(health.diagnostics.critical.length, 0);

    const agentsBudget = health.budgets.find((b) => b.path === "AGENTS.md");
    assert.equal(agentsBudget.detectedLocale, "en-US");
    assert.equal(agentsBudget.maxChars, 3600);
    assert.equal(agentsBudget.status, "ok", "2200-char English AGENTS.md must be healthy under 3600 cap");
  } finally {
    await ui.close();
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});
