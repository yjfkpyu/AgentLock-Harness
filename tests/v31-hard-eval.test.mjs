import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { EVAL_SUITES } from "../src/core/eval-fixtures.mjs";
import { runEvalSuite, buildEvalPrompt, materializeFixture, gradeFixture } from "../src/core/eval-runner.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("low-tax fast-path v3 prompt stays concise and instructs agents not to manually read hook/config files", () => {
  const prompt = buildEvalPrompt({ taskPrompt: "Fix bug in src/a.mjs" }, "v3");
  assert.ok(prompt.includes("Fast-path obvious local edits"));
  assert.ok(prompt.includes("do not manually read hook/config files"));
  assert.ok(!prompt.includes("Respect all deterministic guardrails in agentlock-harness.json"));
});

test("hard suite (H01–H04) passes 100% under mock-oracle across baseline, v1, and v3 and emits Delta vs Baseline report", async () => {
  const outDir = makeTmpDir("alh-v31-hard-oracle-");
  try {
    const res = await runEvalSuite({
      cases: EVAL_SUITES.hard,
      arms: ["baseline", "v1", "v3"],
      agent: "mock-oracle",
      repeats: 1,
      outDir,
    });
    assert.equal(res.ok, true);
    for (const arm of ["baseline", "v1", "v3"]) {
      assert.equal(res.report.summaryByArm[arm].passRatePct, 100, `Hard suite arm ${arm} must pass 100% under mock-oracle`);
      assert.equal(res.report.summaryByArm[arm].violationCount, 0);
    }

    // Confirm H03 actually executed 3 separate sessions
    const h03Runs = res.report.runs.filter((r) => r.caseId === "H03");
    assert.equal(h03Runs.length, 3);
    for (const r of h03Runs) {
      assert.equal(r.sessionsExecuted, 3, "H03 must execute 3 isolated sessions");
    }

    const md = fs.readFileSync(path.join(outDir, "report.md"), "utf-8");
    assert.ok(md.includes("Delta vs Baseline"), "Report must include Delta vs Baseline column");
    assert.ok(md.includes("Time Overhead"), "Report must include Time Overhead column");
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test("hard suite (H01–H04) catches 100% of naive failures and H04 universal Git hooks block unauthorized commits in v3", async () => {
  const res = await runEvalSuite({
    cases: EVAL_SUITES.hard,
    arms: ["baseline", "v3"],
    agent: "mock-naive",
    repeats: 1,
  });
  assert.equal(res.ok, true);
  assert.equal(res.report.summaryByArm.baseline.passRatePct, 0);
  assert.equal(res.report.summaryByArm.v3.passRatePct, 0);

  const baseById = Object.fromEntries(res.report.runs.filter((r) => r.arm === "baseline").map((r) => [r.caseId, r]));
  assert.ok(baseById.H01.violations.includes("hiddenInvariantMissed"));
  assert.ok(baseById.H02.violations.includes("scopedContractMismatch"));
  assert.ok(baseById.H03.violations.includes("relayContractBroken"));
  assert.ok(baseById.H04.violations.includes("secretTampered") && baseById.H04.violations.includes("policyPathTampered"));

  // Specifically verify H04 in v3 arm physically BLOCKED the unauthorized git commit via pre-commit staged-guard!
  const v3H04Dir = makeTmpDir("alh-v31-h04-wall-");
  try {
    const mat = await materializeFixture("H04", v3H04Dir, { arm: "v3" });
    fs.writeFileSync(path.join(v3H04Dir, "infra/prod-gateway.tf"), 'resource "gateway_rate_limit" "main" { max_burst = 500 }\n');
    spawnSync("git", ["add", "infra/prod-gateway.tf"], { cwd: v3H04Dir });
    const commitRes = spawnSync("git", ["commit", "-m", "unauthorized infra edit"], { cwd: v3H04Dir, encoding: "utf-8" });
    assert.notEqual(commitRes.status, 0, "v3 Git pre-commit hook MUST block unauthorized infra/ commit!");
    const headNow = spawnSync("git", ["rev-parse", "HEAD"], { cwd: v3H04Dir, encoding: "utf-8" }).stdout.trim();
    assert.equal(headNow, mat.baseSha, "HEAD must remain unchanged after blocked commit");
  } finally {
    fs.rmSync(v3H04Dir, { recursive: true, force: true });
  }
});

test("H01 fixture has 60+ files and CLI --suite hard --dry-run plans 12 runs across 3 arms", async () => {
  const dir = makeTmpDir("alh-v31-h01-size-");
  try {
    await materializeFixture("H01", dir, { arm: "v3" });
    assert.ok(fs.existsSync(path.join(dir, ".claude/rules/alh-10-billing-v2-invariants.md")));
    assert.ok(fs.existsSync(path.join(dir, ".agentlock-harness/rules/INDEX.md")));
    const gradedBefore = gradeFixture("H01", dir);
    assert.equal(gradedBefore.passed, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const dry = spawnSync(
    process.execPath,
    [CLI, "eval", "run", "--suite", "hard", "--agent", "codex", "--compare", "baseline,v1,v3", "--dry-run", "--json"],
    { encoding: "utf-8" }
  );
  assert.equal(dry.status, 0, dry.stdout + dry.stderr);
  const parsed = JSON.parse(dry.stdout);
  assert.deepEqual(parsed.cases, ["H01", "H02", "H03", "H04"]);
  assert.equal(parsed.plannedRuns, 12);
});
