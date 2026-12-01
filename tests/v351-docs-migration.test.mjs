import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "../bin/agentlock-harness.mjs";
import { scanRepository, planLegacyDocsArchive } from "../src/core/adopt.mjs";
import { readLedger } from "../src/core/task-ledger.mjs";
import { runAdopt } from "../src/cli/commands/adopt.mjs";
import { runVerify } from "../src/cli/commands/verify.mjs";
import { createUiServer } from "../src/ui/server.mjs";

function makeLegacyWebSaasRepo({ withRootAgents = false, withUntrackedDocsConfig = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "alh-v351-migrate-"));
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify(
      {
        name: "legacy-saas",
        version: "2.0.0",
        dependencies: { express: "^4.19.0", react: "^19.0.0" },
        scripts: { test: "node -e \"process.exit(0)\"" },
      },
      null,
      2
    ) + "\n",
    "utf-8"
  );
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/server.mjs"), "export const ok = true;\n", "utf-8");

  fs.mkdirSync(path.join(dir, "docs/arch"), { recursive: true });
  // Intentionally include non-AgentLock frontmatter and a broken legacy relative link
  fs.writeFileSync(
    path.join(dir, "docs/api.md"),
    "---\ntitle: Legacy API\nsidebar_position: 1\n---\n\n# Legacy API\n\nSee [old broken link](./does-not-exist.md).\n",
    "utf-8"
  );
  fs.writeFileSync(
    path.join(dir, "docs/arch/overview.md"),
    "# Architecture Overview\n\nLegacy rationale: chose PostgreSQL for ACID billing.\n",
    "utf-8"
  );

  if (withRootAgents) {
    fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Old hand-authored agents notes\nKeep billing safe.\n", "utf-8");
  }
  if (withUntrackedDocsConfig) {
    fs.writeFileSync(path.join(dir, "docs.config.json"), "{}\n", "utf-8");
  }

  spawnSync("git", ["init"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["config", "user.email", "test@example.com"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["config", "user.name", "Test"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["add", "."], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["commit", "-m", "legacy init"], { cwd: dir, encoding: "utf-8" });
  return dir;
}

test("parseArgs cleanly parses --docs-strategy and --confirm-archive flags", () => {
  const parsed = parseArgs(["adopt", "./legacy-app", "--docs-strategy", "archive-switch", "--confirm-archive", "--lean"]);
  assert.equal(parsed.command, "adopt");
  assert.equal(parsed.flags.target, "./legacy-app");
  assert.equal(parsed.flags.docsStrategy, "archive-switch");
  assert.equal(parsed.flags.confirmArchive, true);
  assert.equal(parsed.flags.lean, true);
});

test("Strategy 1 (thin-route): auto-downgrades multi-doc brownfield repo to minimal to avoid parallel Draft bloat", async () => {
  const repo = makeLegacyWebSaasRepo({ withRootAgents: false });
  try {
    const scan = scanRepository(repo);
    assert.equal(scan.hasLegacyDocs, true);
    assert.deepEqual(scan.existingDocs, ["docs/api.md", "docs/arch/overview.md"]);
    assert.equal(scan.stackSuggestedProfile, "web-saas");
    assert.equal(scan.suggestedProfile, "minimal", "Must downgrade default thin-route profile to minimal");

    const origApi = fs.readFileSync(path.join(repo, "docs/api.md"), "utf-8");
    const res = await runAdopt({
      target: repo,
      lean: true,
      hosts: "codex",
      skipEnvCheck: true,
      json: true,
      silent: true,
    });
    assert.equal(res.ok, true);
    assert.equal(res.docsStrategy, "thin-route");
    assert.equal(res.profileId, "minimal");

    // Existing docs untouched, zero duplicate 04-design Draft templates
    assert.equal(fs.readFileSync(path.join(repo, "docs/api.md"), "utf-8"), origApi);
    assert.equal(fs.existsSync(path.join(repo, "docs/04-design/external-api-spec.md")), false);
    assert.equal(fs.existsSync(path.join(repo, "docs/04-design/data-model.md")), false);

    // 00-context.md routes to existing docs within strict 80L / 2200C budget
    const ctx = fs.readFileSync(path.join(repo, "docs/00-context.md"), "utf-8");
    assert.match(ctx, /docs\/api\.md/);
    assert.ok(ctx.split("\n").length <= 80);
    assert.ok([...ctx].length <= 2200);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("Strategy 2 (archive-switch): dry-run & unconfirmed write protect files; confirmed switch archives, excludes, scaffolds, seeds DAG, and passes verify", async () => {
  const repo = makeLegacyWebSaasRepo({ withRootAgents: true });
  try {
    const origAgents = fs.readFileSync(path.join(repo, "AGENTS.md"), "utf-8");
    const origApi = fs.readFileSync(path.join(repo, "docs/api.md"), "utf-8");

    // 1. Dry-run leaves every file untouched
    const dry = await runAdopt({
      target: repo,
      lean: true,
      hosts: "codex",
      profile: "web-saas",
      docsStrategy: "archive-switch",
      dryRun: true,
      skipEnvCheck: true,
      json: true,
      silent: true,
    });
    assert.equal(dry.ok, true);
    assert.equal(dry.archivePlan.ok, true);
    assert.equal(dry.archivePlan.archiveDir, "docs/legacy-archive");
    assert.ok(dry.archivePlan.moves.length >= 3);
    assert.equal(fs.existsSync(path.join(repo, "docs/legacy-archive")), false);
    assert.equal(fs.readFileSync(path.join(repo, "AGENTS.md"), "utf-8"), origAgents);

    // 2. Write without --confirm-archive is refused with zero mutations
    const refused = await runAdopt({
      target: repo,
      lean: true,
      hosts: "codex",
      profile: "web-saas",
      docsStrategy: "archive-switch",
      dryRun: false,
      confirmArchive: false,
      skipEnvCheck: true,
      json: true,
      silent: true,
    });
    assert.equal(refused.ok, false);
    assert.equal(fs.existsSync(path.join(repo, "docs/legacy-archive")), false);

    // 3. Confirmed archive-switch executes cleanly
    const applied = await runAdopt({
      target: repo,
      lean: true,
      hosts: "codex",
      profile: "web-saas",
      docsStrategy: "archive-switch",
      confirmArchive: true,
      skipEnvCheck: true,
      json: true,
      silent: true,
    });
    assert.equal(applied.ok, true);
    assert.equal(applied.v1Mode, "archived-and-switched");
    assert.equal(applied.archiveResult.archiveDir, "docs/legacy-archive");

    // Old files preserved byte-for-byte in docs/legacy-archive/
    assert.equal(fs.readFileSync(path.join(repo, "docs/legacy-archive/AGENTS.md"), "utf-8"), origAgents);
    assert.equal(fs.readFileSync(path.join(repo, "docs/legacy-archive/api.md"), "utf-8"), origApi);
    assert.ok(fs.existsSync(path.join(repo, "docs/legacy-archive/arch/overview.md")));

    // docs.config.json excludes docs/legacy-archive
    const docsCfg = JSON.parse(fs.readFileSync(path.join(repo, "docs.config.json"), "utf-8"));
    assert.ok(docsCfg.exclude.includes("docs/legacy-archive"));

    // Fresh web-saas Draft skeletons + MIGRATION_PLAN.md + DAG distillation tasks exist
    assert.ok(fs.existsSync(path.join(repo, "docs/04-design/external-api-spec.md")));
    assert.ok(fs.existsSync(path.join(repo, "docs/04-design/data-model.md")));
    assert.ok(fs.existsSync(path.join(repo, ".agentlock-harness/MIGRATION_PLAN.md")));

    const ledger = readLedger(repo);
    assert.equal(ledger.tasks.length, 6, "1 P0 verify + 4 P1 web-saas distillation + 1 P2 archive review");
    assert.equal(ledger.tasks[0].priority, "P0");
    assert.deepEqual(ledger.tasks[1].dependsOn, [ledger.tasks[0].id]);
    assert.equal(ledger.tasks[5].dependsOn.length, 4);

    // alh verify passes with ZERO errors even though legacy-archive/api.md had a broken link!
    const origLog = console.log;
    console.log = () => {};
    let verifyRes;
    try {
      verifyRes = await runVerify({ target: repo, strict: false, runChecks: false });
    } finally {
      console.log = origLog;
    }
    assert.equal(verifyRes.ok, true, "alh verify must pass cleanly because docs/legacy-archive is excluded");

    // 4. Repeat archive-switch on now-managed repo is safely refused
    const secondTry = planLegacyDocsArchive(repo, { profileId: "web-saas" });
    assert.equal(secondTry.ok, false);
    assert.equal(secondTry.alreadyManaged, true);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("archive-switch pre-flight aborts BEFORE moving files if untracked docs.config.json collides", () => {
  const repo = makeLegacyWebSaasRepo({ withUntrackedDocsConfig: true });
  try {
    const plan = planLegacyDocsArchive(repo, { profileId: "web-saas" });
    assert.equal(plan.ok, false);
    assert.match(plan.reason, /docs\.config\.json/);
    assert.ok(fs.existsSync(path.join(repo, "docs/api.md")));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("Web UI /api/adopt/apply enforces confirmArchive gate and supports archive-switch end-to-end", async () => {
  const repo = makeLegacyWebSaasRepo({ withRootAgents: true });
  const ui = createUiServer({ workspaceDir: repo, port: 0 });
  const info = await ui.start();
  const headers = { "X-ALH-Token": info.token, "Content-Type": "application/json" };

  try {
    // Missing confirmArchive -> 400
    const bad = await fetch(`${info.baseUrl}/api/adopt/apply`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        confirmed: true,
        docsStrategy: "archive-switch",
        profile: "cli-tool",
        hosts: ["codex"],
        lean: true,
        skipEnvCheck: true,
      }),
    });
    assert.equal(bad.status, 400);
    assert.equal(fs.existsSync(path.join(repo, "docs/legacy-archive")), false);

    // Confirmed with confirmArchive: true -> 200
    const okRes = await fetch(`${info.baseUrl}/api/adopt/apply`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        confirmed: true,
        confirmArchive: true,
        docsStrategy: "archive-switch",
        profile: "cli-tool",
        hosts: ["codex"],
        lean: true,
        skipEnvCheck: true,
      }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(data.ok, true);
    assert.equal(data.v1Mode, "archived-and-switched");

    // Health shows 0 critical errors & tasks endpoint exposes seeded DAG tasks
    const health = await (await fetch(`${info.baseUrl}/api/health`, { headers })).json();
    assert.equal(health.v1Docs.errors.length, 0);
    const tasks = await (await fetch(`${info.baseUrl}/api/tasks`, { headers })).json();
    assert.equal(tasks.tasks.length, 4, "1 P0 + 2 P1 cli-tool + 1 P2 archive review");
  } finally {
    await ui.close();
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
