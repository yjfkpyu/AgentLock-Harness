import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { scanRepository, renderAdoptedContextMd } from "../src/core/adopt.mjs";
import { createChange, archiveChange } from "../src/core/change-flow.mjs";
import { parseCodexTelemetry } from "../src/core/eval-telemetry.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function git(cwd, args) {
  const res = spawnSync("git", args, { cwd, encoding: "utf-8" });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr || res.stdout}`);
  return (res.stdout || "").trim();
}

test("scanRepository discovers existing specs (SPEC.md / openapi / ADR) OR activates builtin-change-flow within entry budget", () => {
  const withSpec = makeTmpDir("alh-v34-spec-yes-");
  const noSpec = makeTmpDir("alh-v34-spec-no-");
  try {
    fs.writeFileSync(path.join(withSpec, "package.json"), JSON.stringify({ name: "api-svc", scripts: { test: "node --test" } }));
    fs.writeFileSync(path.join(withSpec, "openapi.yaml"), "openapi: 3.1.0\n");
    fs.mkdirSync(path.join(withSpec, "docs/adr"), { recursive: true });
    fs.writeFileSync(path.join(withSpec, "docs/adr/ADR-001.md"), "# ADR 001\n");

    const s1 = scanRepository(withSpec);
    assert.equal(s1.specDiscovery.hasExistingSpecs, true);
    assert.equal(s1.specDiscovery.strategy, "adopt-existing");
    assert.ok(s1.specDiscovery.specFiles.includes("openapi.yaml"));
    assert.ok(s1.specDiscovery.specFiles.includes("docs/adr/"));

    const ctx1Zh = renderAdoptedContextMd(s1, "zh-CN");
    const ctx1En = renderAdoptedContextMd(s1, "en-US");
    assert.ok(ctx1Zh.includes("openapi.yaml") && ctx1Zh.length <= 2200 && ctx1Zh.split("\n").length <= 80);
    assert.ok(ctx1En.includes("openapi.yaml") && ctx1En.length <= 2200 && ctx1En.split("\n").length <= 80);

    fs.writeFileSync(path.join(noSpec, "package.json"), JSON.stringify({ name: "plain-svc", scripts: { test: "node --test" } }));
    const s2 = scanRepository(noSpec);
    assert.equal(s2.specDiscovery.hasExistingSpecs, false);
    assert.equal(s2.specDiscovery.strategy, "builtin-change-flow");

    const ctx2Zh = renderAdoptedContextMd(s2, "zh-CN");
    const ctx2En = renderAdoptedContextMd(s2, "en-US");
    assert.ok(ctx2Zh.includes("alh change new") && ctx2Zh.length <= 2200 && ctx2Zh.split("\n").length <= 80);
    assert.ok(ctx2En.includes("alh change new") && ctx2En.length <= 2200 && ctx2En.split("\n").length <= 80);
  } finally {
    fs.rmSync(withSpec, { recursive: true, force: true });
    fs.rmSync(noSpec, { recursive: true, force: true });
  }
});

test("alh adopt --lean auto-installs Git Hooks in a Git repo, omits skills bloat, respects --no-git-hooks, and passes verify", () => {
  const dir = makeTmpDir("alh-v34-adopt-lean-");
  const optOutDir = makeTmpDir("alh-v34-adopt-nohooks-");
  try {
    for (const d of [dir, optOutDir]) {
      fs.writeFileSync(path.join(d, "package.json"), JSON.stringify({ name: "demo-lean", scripts: { test: "node -e \"process.exit(0)\"" } }));
      git(d, ["init"]);
      git(d, ["config", "user.name", "Test"]);
      git(d, ["config", "user.email", "test@example.com"]);
    }

    const res = spawnSync(process.execPath, [CLI, "adopt", dir, "--lean", "--hosts", "codex", "--skip-env-check", "--json"], {
      encoding: "utf-8",
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.leanMode, true);
    assert.equal(parsed.includeSkills, false);
    assert.equal(parsed.gitHooksStatus, "installed");
    assert.ok(!fs.existsSync(path.join(dir, ".agents/skills")), "--lean must omit .agents/skills bloat");
    assert.equal(git(dir, ["config", "--local", "--get", "core.hooksPath"]), ".agentlock-harness/git-hooks");

    const ver = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(ver.status, 0, ver.stdout + ver.stderr);

    const res2 = spawnSync(process.execPath, [CLI, "adopt", optOutDir, "--lean", "--hosts", "codex", "--no-git-hooks", "--skip-env-check", "--json"], {
      encoding: "utf-8",
    });
    assert.equal(res2.status, 0, res2.stdout + res2.stderr);
    assert.equal(JSON.parse(res2.stdout).gitHooksStatus, "skipped");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(optOutDir, { recursive: true, force: true });
  }
});

test("stop-gate.mjs blocks unchecked active alh change, allows once checked off, and archive lazily crystallizes valid Current SPEC.md", () => {
  const dir = makeTmpDir("alh-v34-change-gate-");
  try {
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "spec-demo", scripts: { test: "node -e \"process.exit(0)\"" } }));
    const initRes = spawnSync(process.execPath, [CLI, "adopt", dir, "--lean", "--hosts", "codex", "--skip-env-check"], { encoding: "utf-8" });
    assert.equal(initRes.status, 0, initRes.stdout + initRes.stderr);

    const stopGate = path.join(dir, ".agentlock-harness/hooks/stop-gate.mjs");

    // 1. No active change -> stop-gate passes immediately (zero friction on local edits)
    const before = spawnSync(process.execPath, [stopGate], { cwd: dir, encoding: "utf-8" });
    assert.equal(before.status, 0, before.stderr);

    // 2. Open a spec change -> stop-gate MUST block (exit 2) while acceptance checkboxes are unchecked
    createChange(dir, "rate-limit-v2", { title: "Rate Limit v2", locale: "en-US" });
    const blocked = spawnSync(process.execPath, [stopGate], { cwd: dir, encoding: "utf-8" });
    assert.equal(blocked.status, 2, "stop-gate must block exit while active change has unchecked AC items");
    assert.ok(blocked.stderr.includes("rate-limit-v2"));

    // 3. Fill delta goal/items & check off acceptance -> stop-gate passes!
    const deltaPath = path.join(dir, ".agentlock-harness/changes/rate-limit-v2/delta.md");
    fs.writeFileSync(
      deltaPath,
      fs.readFileSync(deltaPath, "utf-8")
        .replace("- **Goal**: TBD", "- **Goal**: Enforce strict burst cap of 100 req/s per tenant")
        .replace("- (New interfaces, behaviors, or constraints)", "- Burst limit rejects request 101 with HTTP 429"),
      "utf-8"
    );
    const accPath = path.join(dir, ".agentlock-harness/changes/rate-limit-v2/acceptance.md");
    fs.writeFileSync(accPath, fs.readFileSync(accPath, "utf-8").replace(/- \[ \]/g, "- [x]"), "utf-8");

    const passed = spawnSync(process.execPath, [stopGate], { cwd: dir, encoding: "utf-8" });
    assert.equal(passed.status, 0, passed.stderr);

    // 4. Archive -> lazily crystallizes docs/06-dev-guide/SPEC.md with valid Current frontmatter and passes v1 validate-docs!
    const arch = archiveChange(dir, "rate-limit-v2");
    assert.equal(arch.syncedSpec, "docs/06-dev-guide/SPEC.md");
    const specTxt = fs.readFileSync(path.join(dir, "docs/06-dev-guide/SPEC.md"), "utf-8");
    assert.ok(specTxt.includes("status: Current"));
    assert.ok(specTxt.includes("rate-limit-v2"));
    assert.ok(specTxt.includes("Enforce strict burst cap of 100 req/s per tenant"));

    const ver = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(ver.status, 0, ver.stdout + ver.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("staged-guard.mjs emits advisory on large unspecced cross-module commits, blocks when requireSpecForLargeCommits is true, and passes once spec exists", () => {
  const dir = makeTmpDir("alh-v34-large-commit-");
  try {
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "large-repo", scripts: { test: "node -e \"process.exit(0)\"" } }));
    git(dir, ["init"]);
    git(dir, ["config", "user.name", "Test"]);
    git(dir, ["config", "user.email", "test@example.com"]);
    spawnSync(process.execPath, [CLI, "adopt", dir, "--lean", "--hosts", "codex", "--skip-env-check"]);
    git(dir, ["add", "-A"]);
    git(dir, ["commit", "--no-verify", "-m", "baseline"]);

    // Stage 5 code files across 2 top-level areas without any spec
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.mkdirSync(path.join(dir, "packages/billing"), { recursive: true });
    for (let i = 1; i <= 3; i++) fs.writeFileSync(path.join(dir, `src/f${i}.mjs`), `export const a${i} = ${i};\n`);
    for (let i = 1; i <= 2; i++) fs.writeFileSync(path.join(dir, `packages/billing/b${i}.mjs`), `export const b${i} = ${i};\n`);
    git(dir, ["add", "src", "packages"]);

    const guard = path.join(dir, ".agentlock-harness/hooks/staged-guard.mjs");

    // 1. Default mode: advisory warning only (exit 0)
    const adv = spawnSync(process.execPath, [guard], { cwd: dir, encoding: "utf-8" });
    assert.equal(adv.status, 0, adv.stderr);
    assert.ok(adv.stderr.includes("AgentLock Harness Advisory"));

    // 2. Flip requireSpecForLargeCommits: true -> hard-blocks (exit 1)
    const cfgPath = path.join(dir, "agentlock-harness.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    cfg.guardrails.requireSpecForLargeCommits = true;
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n");

    const blk = spawnSync(process.execPath, [guard], { cwd: dir, encoding: "utf-8" });
    assert.equal(blk.status, 1, "staged-guard must hard-block large unspecced commit when requireSpecForLargeCommits=true");

    // 3. Create an alh change -> guard passes!
    createChange(dir, "billing-split", { title: "Billing Split", locale: "en-US" });
    const okRes = spawnSync(process.execPath, [guard], { cwd: dir, encoding: "utf-8" });
    assert.equal(okRes.status, 0, okRes.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("parseCodexTelemetry detects mid-session KV cache invalidation drops across turns", () => {
  const jsonl = [
    JSON.stringify({ type: "turn.completed", usage: { input_tokens: 15000, cached_input_tokens: 12000, output_tokens: 300 } }),
    JSON.stringify({ type: "turn.completed", usage: { input_tokens: 18000, cached_input_tokens: 14000, output_tokens: 400 } }),
    JSON.stringify({ type: "turn.completed", usage: { input_tokens: 20000, cached_input_tokens: 4000, output_tokens: 500 } }),
  ].join("\n");
  const t = parseCodexTelemetry(jsonl);
  assert.equal(t.available, true);
  assert.equal(t.turns, 3);
  assert.equal(t.cacheInvalidations, 1);
});

test("scanRepository suggests python3 -B -m unittest discover -s tests when Python tests/ exists", () => {
  const dir = makeTmpDir("alh-v341-py-tests-");
  try {
    fs.writeFileSync(path.join(dir, "requirements.txt"), "numpy\n");
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.mkdirSync(path.join(dir, "tests"), { recursive: true });
    const scan = scanRepository(dir);
    assert.equal(scan.commands.test, "python3 -B -m unittest discover -s tests");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("stop-gate.mjs skips failing code backpressure on docs-only working tree edits, but STILL blocks when code changes", () => {
  const dir = makeTmpDir("alh-v341-docs-only-skip-");
  try {
    // Repo with a pre-existing failing test command
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "brownfield-red", scripts: { test: "node -e \"process.exit(1)\"" } }));
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.writeFileSync(path.join(dir, "src/app.mjs"), "export const x = 1;\n");
    git(dir, ["init"]);
    git(dir, ["config", "user.name", "Test"]);
    git(dir, ["config", "user.email", "test@example.com"]);
    spawnSync(process.execPath, [CLI, "adopt", dir, "--lean", "--hosts", "codex", "--no-git-hooks", "--skip-env-check"]);
    git(dir, ["add", "-A"]);
    git(dir, ["commit", "-m", "baseline"]);

    const stopGate = path.join(dir, ".agentlock-harness/hooks/stop-gate.mjs");

    // 1. Pure Markdown edit (README.md) -> docs-only bypass passes (exit 0) despite legacy red test!
    fs.writeFileSync(path.join(dir, "README.md"), "# Updated doc\n");
    const docOnlyRes = spawnSync(process.execPath, [stopGate], { cwd: dir, encoding: "utf-8" });
    assert.equal(docOnlyRes.status, 0, docOnlyRes.stderr);

    // 2. Touch a real code file (src/app.mjs) -> MUST run code backpressure and block (exit 2)!
    fs.writeFileSync(path.join(dir, "src/app.mjs"), "export const x = 2;\n");
    const codeRes = spawnSync(process.execPath, [stopGate], { cwd: dir, encoding: "utf-8" });
    assert.equal(codeRes.status, 2, "stop-gate MUST block when code files are modified and tests fail");
    assert.ok(codeRes.stderr.includes("Backpressure check [test] failed"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
