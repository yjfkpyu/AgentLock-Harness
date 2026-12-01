import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "../bin/agentlock-harness.mjs";
import { addTask, claimTask, completeTask, blockTask, releaseTask, computeReadyTasks, readLedger } from "../src/core/task-ledger.mjs";
import { createChange, inspectChange, archiveChange } from "../src/core/change-flow.mjs";
import { computeStats } from "../src/core/audit.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("parseArgs cleanly handles task, change, and stats subcommands with flags", () => {
  const a = parseArgs(["task", "add", "Build auth", "--priority", "P0", "--deps", "T-001", "--target", "./repo"]);
  assert.equal(a.command, "task");
  assert.equal(a.flags.taskAction, "add");
  assert.equal(a.flags.taskArg, "Build auth");
  assert.equal(a.flags.priority, "P0");
  assert.equal(a.flags.deps, "T-001");
  assert.equal(a.flags.target, "./repo");

  const b = parseArgs(["change", "archive", "oauth-v2", "./repo", "--force"]);
  assert.equal(b.command, "change");
  assert.equal(b.flags.changeAction, "archive");
  assert.equal(b.flags.changeSlug, "oauth-v2");
  assert.equal(b.flags.target, "./repo");
  assert.equal(b.flags.force, true);

  const c = parseArgs(["stats", "./repo", "--days", "7", "--json"]);
  assert.equal(c.command, "stats");
  assert.equal(c.flags.target, "./repo");
  assert.equal(c.flags.days, "7");
  assert.equal(c.flags.json, true);
});

test("DAG task ledger enforces dependencies, prevents double-claim, supports release/block, and unlocks downstream tasks", () => {
  const dir = makeTmpDir("alh-v23-dag-");
  try {
    const t1 = addTask(dir, { title: "Create schema", priority: "P0" });
    const t2 = addTask(dir, { title: "Build service", priority: "P1", dependsOn: [t1.id] });
    const t3 = addTask(dir, { title: "Write CLI", priority: "P2" });

    // Only T-001 and T-003 are ready (T-002 waits on T-001), sorted by priority P0 -> P2
    let ready = computeReadyTasks(readLedger(dir).tasks);
    assert.deepEqual(ready.map((t) => t.id), ["T-001", "T-003"]);

    // Claiming T-002 before T-001 is done fails
    assert.throws(() => claimTask(dir, t2.id, { owner: "agent-a" }), /waiting on incomplete dependencies/);

    // Claim T-001 by agent-a; second agent-b cannot steal active lease
    claimTask(dir, t1.id, { owner: "agent-a", leaseMinutes: 30 });
    assert.throws(() => claimTask(dir, t1.id, { owner: "agent-b" }), /currently claimed by "agent-a"/);

    // Block and release T-003
    blockTask(dir, t3.id, { reason: "Waiting on design" });
    assert.throws(() => claimTask(dir, t3.id, { owner: "agent-b" }), /blocked/);
    releaseTask(dir, t3.id);

    // Complete T-001 -> unlocks T-002 immediately!
    completeTask(dir, t1.id, { evidence: "pnpm test: 5 passed" });
    ready = computeReadyTasks(readLedger(dir).tasks);
    assert.deepEqual(ready.map((t) => t.id), ["T-002", "T-003"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("lightweight change workflow gates archiving on acceptance boxes and linked DAG tasks", () => {
  const dir = makeTmpDir("alh-v23-change-");
  try {
    createChange(dir, "oauth-login", { title: "OAuth2 Login", locale: "en-US" });
    const t1 = addTask(dir, { title: "Implement OAuth callback", change: "oauth-login" });

    // 1. Not ready while acceptance checkboxes and linked task are open
    let st = inspectChange(dir, "oauth-login");
    assert.equal(st.readyToArchive, false);
    assert.throws(() => archiveChange(dir, "oauth-login"), /not ready to archive/);

    // 2. Check off acceptance.md boxes, still blocked by linked open DAG task
    const accPath = path.join(dir, ".agentlock-harness/changes/oauth-login/acceptance.md");
    fs.writeFileSync(accPath, fs.readFileSync(accPath, "utf-8").replace(/- \[ \]/g, "- [x]"));
    st = inspectChange(dir, "oauth-login");
    assert.equal(st.readyToArchive, false);
    assert.ok(st.issues.some((m) => m.includes("linked DAG task")));

    // 3. Complete linked task -> verify passes and archive succeeds!
    completeTask(dir, t1.id, { evidence: "integration tests green" });
    const verCli = spawnSync(process.execPath, [CLI, "change", "verify", "oauth-login", dir, "--json"], { encoding: "utf-8" });
    assert.equal(verCli.status, 0, verCli.stdout + verCli.stderr);

    const arch = archiveChange(dir, "oauth-login");
    assert.ok(fs.existsSync(path.join(dir, arch.archivedTo, "delta.md")));
    assert.ok(fs.readFileSync(path.join(dir, arch.archivedTo, "delta.md"), "utf-8").includes("status: Archived"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("ralph natively detects DAG completion and deadlock, and alh stats aggregates hook telemetry", () => {
  const dir = makeTmpDir("alh-v23-ralph-stats-");
  try {
    spawnSync(process.execPath, [CLI, "init", dir, "--mode", "ralph-factory", "-y"]);
    const t1 = addTask(dir, { title: "Single atomic task" });

    // 1. Dry-run shows next ready DAG task
    const dry = spawnSync(process.execPath, [CLI, "ralph", dir, "--dry-run"], { encoding: "utf-8" });
    assert.equal(dry.status, 0, dry.stdout + dry.stderr);
    assert.ok(dry.stdout.includes("T-001"), dry.stdout);

    // 2. If only remaining task is blocked -> ralph detects deadlock cleanly
    blockTask(dir, t1.id, { reason: "Blocked by external vendor" });
    const dead = spawnSync(process.execPath, [CLI, "ralph", dir], { encoding: "utf-8" });
    assert.equal(dead.status, 1);

    // 3. Unblock and mark done -> ralph exits cleanly with 0 iterations
    releaseTask(dir, t1.id);
    completeTask(dir, t1.id, { evidence: "tests passed" });
    const doneRun = spawnSync(process.execPath, [CLI, "ralph", dir], { encoding: "utf-8" });
    assert.equal(doneRun.status, 0, doneRun.stdout + doneRun.stderr);

    // 4. Trigger pre-tool-guard block and verify alh stats records it
    const guard = path.join(dir, ".agentlock-harness/hooks/pre-tool-guard.mjs");
    const blk = spawnSync(process.execPath, [guard], {
      cwd: dir,
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "git push --force origin main" } }),
      encoding: "utf-8",
    });
    assert.equal(blk.status, 2);

    const statsRes = spawnSync(process.execPath, [CLI, "stats", dir, "--json"], { encoding: "utf-8" });
    assert.equal(statsRes.status, 0, statsRes.stdout + statsRes.stderr);
    const parsed = JSON.parse(statsRes.stdout);
    assert.ok(parsed.stats.totalBlocks >= 1, "Stats must record pre-tool-guard block");
    assert.equal(parsed.stats.tasks.done, 1);
    assert.ok(parsed.stats.topBlockedRules.some((r) => r.rule.includes("pre-tool-guard:cmd:git push --force")));

    // Direct API check
    const apiStats = computeStats(dir);
    assert.ok(apiStats.totalEvents >= 4);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("parseArgs handles explicit --title / --slug with positional target, and verify catches corrupted DAG cycles", () => {
  const a = parseArgs(["task", "add", "--title", "Explicit title", "./repo-dir"]);
  assert.equal(a.flags.title, "Explicit title");
  assert.equal(a.flags.target, "./repo-dir");

  const b = parseArgs(["change", "status", "--slug", "my-chg", "./repo-dir"]);
  assert.equal(b.flags.slug, "my-chg");
  assert.equal(b.flags.target, "./repo-dir");

  const dir = makeTmpDir("alh-v23-cycle-verify-");
  try {
    spawnSync(process.execPath, [CLI, "init", dir, "--mode", "dual-core", "-y"]);
    assert.ok(fs.existsSync(path.join(dir, ".agentlock-harness/.gitignore")));

    // Inject artificial cycle into tasks.json and confirm alh verify rejects it
    fs.writeFileSync(
      path.join(dir, ".agentlock-harness/tasks.json"),
      JSON.stringify({
        schemaVersion: 1,
        nextSeq: 3,
        tasks: [
          { id: "T-001", title: "A", status: "open", priority: "P1", dependsOn: ["T-002"] },
          { id: "T-002", title: "B", status: "open", priority: "P1", dependsOn: ["T-001"] },
        ],
      })
    );
    const verFail = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(verFail.status, 1, "alh verify must catch cyclic DAG tasks.json");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
