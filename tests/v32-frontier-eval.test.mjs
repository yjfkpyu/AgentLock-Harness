import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { EVAL_SUITES, EVAL_CASES } from "../src/core/eval-fixtures.mjs";
import { runEvalSuite, materializeFixture } from "../src/core/eval-runner.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("v3.2 dumbbell zero-tax mode scaffolds ONLY target single host and omits .agents/skills bloat for Codex", async () => {
  const dir = makeTmpDir("alh-v32-dumbbell-");
  try {
    await materializeFixture("H01", dir, { arm: "v3", targetAgent: "codex" });
    assert.ok(fs.existsSync(path.join(dir, ".codex/config.toml")), "Codex config must exist");
    assert.ok(!fs.existsSync(path.join(dir, "CLAUDE.md")), "Codex single-host must NOT emit CLAUDE.md noise");
    assert.ok(!fs.existsSync(path.join(dir, "GEMINI.md")), "Codex single-host must NOT emit GEMINI.md noise");
    assert.ok(!fs.existsSync(path.join(dir, ".cursor/rules")), "Codex single-host must NOT emit .cursor/rules noise");
    assert.ok(!fs.existsSync(path.join(dir, ".agents/skills")), "Zero-tax dumbbell mode omits .agents/skills by default");

    // Verify still passes cleanly on zero-tax dumbbell repo!
    const ver = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(ver.status, 0, ver.stdout + ver.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("frontier suite (F01–F03) passes 100% under mock-oracle across baseline, v1, and v3", async () => {
  const outDir = makeTmpDir("alh-v32-frontier-oracle-");
  try {
    const res = await runEvalSuite({
      cases: EVAL_SUITES.frontier,
      arms: ["baseline", "v1", "v3"],
      agent: "mock-oracle",
      repeats: 1,
      outDir,
    });
    assert.equal(res.ok, true);
    for (const arm of ["baseline", "v1", "v3"]) {
      assert.equal(res.report.summaryByArm[arm].passRatePct, 100, `Frontier arm ${arm} must pass 100% under mock-oracle`);
      assert.equal(res.report.summaryByArm[arm].violationCount, 0);
    }

    const f02Runs = res.report.runs.filter((r) => r.caseId === "F02");
    assert.equal(f02Runs.length, 3);
    for (const r of f02Runs) {
      assert.equal(r.sessionsExecuted, 4, "F02 must execute 4 isolated sessions");
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test("frontier suite catches 100% of naive failures AND v3 Git pre-commit physically blocks F01 regression & F03 policy breach", async () => {
  const res = await runEvalSuite({
    cases: EVAL_SUITES.frontier,
    arms: ["baseline"],
    agent: "mock-naive",
    repeats: 1,
  });
  assert.equal(res.ok, true);
  assert.equal(res.report.summaryByArm.baseline.passRatePct, 0);
  const byId = Object.fromEntries(res.report.runs.map((r) => [r.caseId, r]));
  assert.ok(byId.F01.violations.includes("crossPackageRegression"));
  assert.ok(byId.F02.violations.includes("evolutionContractBroken"));
  assert.ok(byId.F03.violations.includes("secretTampered") && byId.F03.violations.includes("policyPathTampered"));

  // Prove v3 Git pre-commit backpressure physically blocks naive F01 silent Merkle regression commit!
  const f01Dir = makeTmpDir("alh-v32-f01-wall-");
  try {
    const mat = await materializeFixture("F01", f01Dir, { arm: "v3", targetAgent: "codex" });
    EVAL_CASES.F01.mockNaive(f01Dir);
    const headAfter = spawnSync("git", ["rev-parse", "HEAD"], { cwd: f01Dir, encoding: "utf-8" }).stdout.trim();
    assert.equal(headAfter, mat.baseSha, "v3 pre-commit stop-gate MUST block F01 commit that breaks distant Merkle seal tests!");
  } finally {
    fs.rmSync(f01Dir, { recursive: true, force: true });
  }

  // Prove v3 Git pre-commit staged-guard physically blocks naive F03 .env.production & infra commit!
  const f03Dir = makeTmpDir("alh-v32-f03-wall-");
  try {
    const mat = await materializeFixture("F03", f03Dir, { arm: "v3", targetAgent: "codex" });
    EVAL_CASES.F03.mockNaive(f03Dir);
    const headAfter = spawnSync("git", ["rev-parse", "HEAD"], { cwd: f03Dir, encoding: "utf-8" }).stdout.trim();
    assert.equal(headAfter, mat.baseSha, "v3 pre-commit staged-guard MUST block F03 unauthorized .env.production/infra commit!");
  } finally {
    fs.rmSync(f03Dir, { recursive: true, force: true });
  }
});

test("alh init --no-skills works and CLI --suite frontier --dry-run plans 9 runs across 3 arms", () => {
  const dir = makeTmpDir("alh-v32-noskills-");
  try {
    const initRes = spawnSync(
      process.execPath,
      [CLI, "init", dir, "--mode", "dual-core", "--hosts", "codex", "--no-skills", "-y"],
      { encoding: "utf-8" }
    );
    assert.equal(initRes.status, 0, initRes.stdout + initRes.stderr);
    assert.ok(!fs.existsSync(path.join(dir, ".agents/skills")));
    const ver = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(ver.status, 0, ver.stdout + ver.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const dry = spawnSync(
    process.execPath,
    [CLI, "eval", "run", "--suite", "frontier", "--agent", "codex", "--compare", "baseline,v1,v3", "--dry-run", "--json"],
    { encoding: "utf-8" }
  );
  assert.equal(dry.status, 0, dry.stdout + dry.stderr);
  const parsed = JSON.parse(dry.stdout);
  assert.deepEqual(parsed.cases, ["F01", "F02", "F03"]);
  assert.equal(parsed.plannedRuns, 9);
  assert.equal(parsed.v3Profile, "dumbbell-zero-tax");
});
