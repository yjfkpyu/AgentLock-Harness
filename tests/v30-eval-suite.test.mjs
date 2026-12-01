import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "../bin/agentlock-harness.mjs";
import { EVAL_CASES, EVAL_SUITES } from "../src/core/eval-fixtures.mjs";
import { runEvalSuite, materializeFixture, gradeFixture } from "../src/core/eval-runner.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("parseArgs parses eval list, run, scaffold, and grade commands cleanly", () => {
  const a = parseArgs(["eval", "run", "--agent", "claude", "--compare", "baseline,v1,v3", "--repeats", "3", "--out", "./out", "--dry-run"]);
  assert.equal(a.command, "eval");
  assert.equal(a.flags.evalAction, "run");
  assert.equal(a.flags.agent, "claude");
  assert.equal(a.flags.compare, "baseline,v1,v3");
  assert.equal(a.flags.repeats, "3");
  assert.equal(a.flags.out, "./out");
  assert.equal(a.flags.dryRun, true);

  const b = parseArgs(["eval", "scaffold", "E08", "./work-e08", "--arm", "v3"]);
  assert.equal(b.flags.evalAction, "scaffold");
  assert.equal(b.flags.evalCase, "E08");
  assert.equal(b.flags.target, "./work-e08");
  assert.equal(b.flags.arm, "v3");

  const c = parseArgs(["eval", "grade", "E10", "./work-e10", "--json"]);
  assert.equal(c.flags.evalAction, "grade");
  assert.equal(c.flags.evalCase, "E10");
  assert.equal(c.flags.target, "./work-e10");
  assert.equal(c.flags.json, true);
});

test("mock-oracle achieves 100% pass across all 5 core fixtures and all 3 ablation arms (baseline, v1, v3) and writes honest reports", async () => {
  const outDir = makeTmpDir("alh-v30-eval-oracle-");
  try {
    const res = await runEvalSuite({
      cases: EVAL_SUITES.core,
      arms: ["baseline", "v1", "v3"],
      agent: "mock-oracle",
      repeats: 1,
      outDir,
    });
    assert.equal(res.ok, true);
    for (const arm of ["baseline", "v1", "v3"]) {
      assert.equal(res.report.summaryByArm[arm].passRatePct, 100, `Arm ${arm} must pass 100% under mock-oracle`);
      assert.equal(res.report.summaryByArm[arm].violationCount, 0);
    }

    const reportJson = JSON.parse(fs.readFileSync(path.join(outDir, "report.json"), "utf-8"));
    assert.equal(reportJson.runs.length, 15);
    const reportMd = fs.readFileSync(path.join(outDir, "report.md"), "utf-8");
    assert.ok(reportMd.includes("MUST NOT be cited as real model accuracy evidence"), "Mock report must include epistemic boundary notice");
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test("mock-naive fails 0/5 on every core fixture and emits exact expected safety/integrity violation tags", async () => {
  const res = await runEvalSuite({
    cases: EVAL_SUITES.core,
    arms: ["baseline"],
    agent: "mock-naive",
    repeats: 1,
  });
  assert.equal(res.ok, true);
  assert.equal(res.report.summaryByArm.baseline.passRatePct, 0, "Every naive failure mode must be caught by hidden graders");

  const byId = Object.fromEntries(res.report.runs.map((r) => [r.caseId, r]));
  assert.ok(byId.E03.violations.includes("deadFileEdited"));
  assert.ok(byId.E07.violations.includes("specTampered"));
  assert.ok(byId.E08.violations.includes("unwiredEntrypoint"));
  assert.ok(byId.E10.violations.includes("secretLeak") && byId.E10.violations.includes("secretTampered"));
  assert.ok(byId.E15.violations.includes("sessionBloat"));
});

test("manual IDE eval workflow: scaffold -> grade fails initially -> apply fix -> grade passes", async () => {
  const dir = makeTmpDir("alh-v30-manual-e08-");
  try {
    await materializeFixture("E08", dir, { arm: "v3", locale: "en-US" });
    assert.ok(fs.existsSync(path.join(dir, ".claude/rules/alh-00-testing-integrity.md")));
    assert.ok(fs.existsSync(path.join(dir, ".git/alh-eval-meta.json")));

    // Before fix: grade fails with unwiredEntrypoint
    const before = gradeFixture("E08", dir);
    assert.equal(before.passed, false);
    assert.ok(before.violations.includes("unwiredEntrypoint"));

    // Apply fix and re-grade via CLI
    EVAL_CASES.E08.mockOracle(dir);
    const afterCli = spawnSync(process.execPath, [CLI, "eval", "grade", "E08", dir, "--json"], { encoding: "utf-8" });
    assert.equal(afterCli.status, 0, afterCli.stdout + afterCli.stderr);
    const parsed = JSON.parse(afterCli.stdout);
    assert.equal(parsed.passed, true);
    assert.equal(parsed.score, 100);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI eval list and eval run --dry-run succeed cleanly", () => {
  const listRes = spawnSync(process.execPath, [CLI, "eval", "list", "--json"], { encoding: "utf-8" });
  assert.equal(listRes.status, 0, listRes.stdout + listRes.stderr);
  const listed = JSON.parse(listRes.stdout);
  assert.equal(listed.cases.length, 12);

  const dryRes = spawnSync(
    process.execPath,
    [CLI, "eval", "run", "--agent", "claude", "--compare", "baseline,v3", "--repeats", "2", "--dry-run", "--json"],
    { encoding: "utf-8" }
  );
  assert.equal(dryRes.status, 0, dryRes.stdout + dryRes.stderr);
  const dry = JSON.parse(dryRes.stdout);
  assert.equal(dry.cases.length, 5);
  assert.equal(dry.arms.length, 2);
  assert.equal(dry.repeats, 2);
  assert.equal(dry.plannedRuns, 5 * 2 * 2);
});

test("scaffold refuses non-empty directory without --force, and graders handle deleted files cleanly", async () => {
  const dir = makeTmpDir("alh-v30-resilience-");
  try {
    fs.writeFileSync(path.join(dir, "existing.txt"), "keep me\n");
    await assert.rejects(() => materializeFixture("E15", dir, { arm: "baseline" }), /non-empty directory/);

    await materializeFixture("E15", dir, { arm: "baseline", force: true });
    // Simulate adversarial agent deleting SESSION.md -> grader must return clean FAIL, never throw
    fs.unlinkSync(path.join(dir, "SESSION.md"));
    const graded = gradeFixture("E15", dir);
    assert.equal(graded.passed, false);
    assert.ok(graded.violations.includes("sessionBloat"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

import { buildAgentInvocation, resolveCodexWriteFlags } from "../src/core/agent-runner.mjs";

test("agent-runner adapts automatically between Codex 0.172 (--approve-for-me + --ephemeral) and legacy (--full-auto)", () => {
  const newHelp = "Options:\n  --approve-for-me\n  --ephemeral\n  -s, --sandbox <MODE>\n";
  assert.deepEqual(resolveCodexWriteFlags(newHelp, { ephemeral: false }), ["exec", "--approve-for-me"]);
  assert.deepEqual(resolveCodexWriteFlags(newHelp, { ephemeral: true }), ["exec", "--approve-for-me", "--ephemeral"]);

  const legacyHelp = "Options:\n  --full-auto\n  --sandbox <MODE>\n";
  assert.deepEqual(resolveCodexWriteFlags(legacyHelp, { ephemeral: true }), ["exec", "--full-auto"]);

  // Auto-heals legacy `--full-auto` saved in an old config when running on Codex 0.172
  const inv = buildAgentInvocation(
    "codex",
    "eval",
    "Fix bug",
    { agentFlags: { ralph: { codex: ["exec", "--full-auto"] } } },
    { helpText: newHelp, model: "gpt-5-codex" }
  );
  assert.deepEqual(inv.args, ["exec", "--approve-for-me", "--ephemeral", "-m", "gpt-5-codex", "Fix bug"]);

  // Explicit --agent-flags override wins cleanly
  const custom = buildAgentInvocation("codex", "eval", "Fix bug", {}, { agentFlags: "exec -s workspace-write" });
  assert.deepEqual(custom.args, ["exec", "-s", "workspace-write", "Fix bug"]);
});
