import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "../bin/agentlock-harness.mjs";
import { scanRepository, renderAdoptedContextMd } from "../src/core/adopt.mjs";
import { parseRuleFile, compileRules, checkRulesDrift } from "../src/core/rules-compiler.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("parseArgs parses rules subcommands and adopt flags cleanly", () => {
  const a = parseArgs(["rules", "compile", "./repo", "--hosts", "claude,cursor", "--dry-run"]);
  assert.equal(a.command, "rules");
  assert.equal(a.flags.rulesAction, "compile");
  assert.equal(a.flags.target, "./repo");
  assert.equal(a.flags.hosts, "claude,cursor");
  assert.equal(a.flags.dryRun, true);

  const b = parseArgs(["adopt", "./legacy-app", "--json", "--dry-run"]);
  assert.equal(b.command, "adopt");
  assert.equal(b.flags.target, "./legacy-app");
  assert.equal(b.flags.json, true);
  assert.equal(b.flags.dryRun, true);
});

test("alh adopt scans Node/pnpm repo, generates budget-compliant Unverified context, compiles 6-host rules, and passes verify", () => {
  const dir = makeTmpDir("alh-v22-adopt-node-");
  try {
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({
        name: "legacy-web",
        dependencies: { next: "15.0.0" },
        scripts: { build: "next build", lint: "eslint .", typecheck: "tsc --noEmit", test: "vitest run" },
      })
    );
    fs.writeFileSync(path.join(dir, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.mkdirSync(path.join(dir, "tests"), { recursive: true });

    const res = spawnSync(process.execPath, [CLI, "adopt", dir], { encoding: "utf-8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);

    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "agentlock-harness.json"), "utf-8"));
    assert.equal(cfg.profile, "web-saas");
    assert.equal(cfg.commands.test, "pnpm test");
    assert.equal(cfg.commands.lint, "pnpm lint");
    assert.equal(cfg.commands.typecheck, "pnpm typecheck");

    // Check docs/00-context.md respects v1 entry budget (<=80 lines, <=2200 chars) and is marked Unverified
    const ctxText = fs.readFileSync(path.join(dir, "docs/00-context.md"), "utf-8");
    assert.ok(ctxText.includes("status: Unverified"));
    assert.ok(ctxText.split(/\r?\n/).length <= 80, "docs/00-context.md must stay <= 80 lines");
    assert.ok(ctxText.length <= 2200, "docs/00-context.md must stay <= 2200 chars");

    // Check 6-host compiled path-scoped rules exist
    assert.ok(fs.existsSync(path.join(dir, ".claude/rules/alh-00-testing-integrity.md")));
    assert.ok(fs.existsSync(path.join(dir, ".cursor/rules/alh-00-testing-integrity.mdc")));
    assert.ok(fs.existsSync(path.join(dir, ".github/instructions/alh-00-testing-integrity.instructions.md")));
    assert.ok(fs.existsSync(path.join(dir, ".github/copilot-instructions.md")));
    assert.ok(fs.existsSync(path.join(dir, ".agentlock-harness/rules/INDEX.md")));

    const verify = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("alh adopt preserves existing untracked AGENTS.md without overwrite and writes ADOPT_REPORT.md", () => {
  const dir = makeTmpDir("alh-v22-adopt-preserve-");
  try {
    const originalAgents = "# Existing Custom AGENTS\nDo not overwrite me.\n";
    fs.writeFileSync(path.join(dir, "AGENTS.md"), originalAgents, "utf-8");
    fs.writeFileSync(path.join(dir, "go.mod"), "module example.com/svc\n");

    const res = spawnSync(process.execPath, [CLI, "adopt", dir, "--locale", "en-US"], { encoding: "utf-8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf-8"), originalAgents);
    assert.ok(fs.existsSync(path.join(dir, ".agentlock-harness/ADOPT_REPORT.md")));

    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "agentlock-harness.json"), "utf-8"));
    assert.equal(cfg.commands.test, "go test ./...");

    const verify = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("rules compiler detects drift, cleans only manifest-tracked orphans, and protects user-authored rules", () => {
  const dir = makeTmpDir("alh-v22-rules-");
  try {
    spawnSync(process.execPath, [CLI, "init", dir, "--mode", "dual-core", "--hosts", "all", "-y"]);

    // Add a user-authored rule directly in .claude/rules/
    const userRule = path.join(dir, ".claude/rules/my-manual-rule.md");
    fs.writeFileSync(userRule, "# Manual Rule\n");

    // 1. Clean check passes
    assert.equal(checkRulesDrift(dir).ok, true);

    // 2. Tamper with compiled Cursor rule -> drift detected and verify fails
    const cursorRule = path.join(dir, ".cursor/rules/alh-00-testing-integrity.mdc");
    fs.appendFileSync(cursorRule, "\nManual drift\n");
    const driftRes = checkRulesDrift(dir);
    assert.equal(driftRes.ok, false);
    assert.ok(driftRes.drifted.includes(".cursor/rules/alh-00-testing-integrity.mdc"));

    const verifyFail = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(verifyFail.status, 1);

    // 3. Re-compile heals drift
    const recompile = spawnSync(process.execPath, [CLI, "rules", "compile", dir], { encoding: "utf-8" });
    assert.equal(recompile.status, 0, recompile.stdout + recompile.stderr);
    assert.equal(checkRulesDrift(dir).ok, true);

    // 4. Delete one source rule -> re-compile removes ONLY its generated outputs, leaving user-authored rule intact
    fs.unlinkSync(path.join(dir, ".agentlock-harness/rules/01-security-boundaries.md"));
    const cleanCompile = compileRules(dir, { write: true, clean: true });
    assert.ok(cleanCompile.removed.includes(".claude/rules/alh-01-security-boundaries.md"));
    assert.ok(!fs.existsSync(path.join(dir, ".claude/rules/alh-01-security-boundaries.md")));
    assert.ok(fs.existsSync(userRule), "User-authored rule in .claude/rules/ MUST NEVER be deleted!");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("parseRuleFile handles CRLF, indented glob lists, and alwaysApply defaults", () => {
  const raw = "---\r\ndescription: API rules\r\nglobs:\r\n  - src/api/**\r\n  - src/routes/**\r\n---\r\n\r\n# Body\r\n";
  const parsed = parseRuleFile(raw, ".agentlock-harness/rules/api.md");
  assert.equal(parsed.slug, "api");
  assert.deepEqual(parsed.globs, ["src/api/**", "src/routes/**"]);
  assert.equal(parsed.alwaysApply, false);

  const scan = scanRepository(process.cwd());
  const zhCtx = renderAdoptedContextMd(scan, "zh-CN");
  const enCtx = renderAdoptedContextMd(scan, "en-US");
  assert.ok(zhCtx.length <= 2200 && zhCtx.split("\n").length <= 80);
  assert.ok(enCtx.length <= 2200 && enCtx.split("\n").length <= 80);
});

test("standalone rules-drift-check.mjs passes cleanly and blocks modified source or drifted target without CLI", () => {
  const dir = makeTmpDir("alh-v22-standalone-drift-");
  try {
    spawnSync(process.execPath, [CLI, "init", dir, "--mode", "dual-core", "--hosts", "all", "-y"]);
    const hook = path.join(dir, ".agentlock-harness/hooks/rules-drift-check.mjs");

    // 1. Clean state passes
    const clean = spawnSync(process.execPath, [hook], { cwd: dir, encoding: "utf-8" });
    assert.equal(clean.status, 0, clean.stderr);

    // 2. Edit source rule without recompiling -> standalone hook blocks
    fs.appendFileSync(path.join(dir, ".agentlock-harness/rules/00-testing-integrity.md"), "\n4. Extra rule\n");
    const dirty = spawnSync(process.execPath, [hook], { cwd: dir, encoding: "utf-8" });
    assert.equal(dirty.status, 1, "Standalone hook must detect uncompiled source modification");

    // 3. Recompile -> passes again
    spawnSync(process.execPath, [CLI, "rules", "compile", dir]);
    const healed = spawnSync(process.execPath, [hook], { cwd: dir, encoding: "utf-8" });
    assert.equal(healed.status, 0, healed.stderr);

    // 4. Add alwaysApply: true rule -> Claude output must NOT contain empty frontmatter ---\n---
    fs.writeFileSync(
      path.join(dir, ".agentlock-harness/rules/02-global-style.md"),
      "---\ndescription: Global style\nalwaysApply: true\n---\n\n# Always On\n"
    );
    spawnSync(process.execPath, [CLI, "rules", "compile", dir]);
    const claudeGlobal = fs.readFileSync(path.join(dir, ".claude/rules/alh-02-global-style.md"), "utf-8");
    assert.ok(!claudeGlobal.startsWith("---\n---"), "Global Claude rule must not emit empty YAML frontmatter");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
