/**
 * AgentLock Harness v2.3 — Zero-Dependency DAG Task Ledger with Atomic File Locking
 *
 * Inspired by Beads' ready/claim model, implemented with zero external databases:
 *   - Git-friendly JSON ledger: `.agentlock-harness/tasks.json`
 *   - True OS-level exclusive lock file (`flag: 'wx'` -> O_CREAT | O_EXCL): `.agentlock-harness/.tasks.lock`
 *   - Stale lock recovery (TTL 30s), strict DAG cycle detection (DFS), and lease-based task claiming
 *     so concurrent Git Worktrees or multi-agent sessions cannot double-claim the same task.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { assertSafeDestination, HARNESS_DIR } from "./harness-writer.mjs";
import { recordEvent } from "./audit.mjs";

export const TASKS_REL = `${HARNESS_DIR}/tasks.json`;
export const TASKS_LOCK_REL = `${HARNESS_DIR}/.tasks.lock`;

const PRIORITY_ORDER = { P0: 0, P1: 1, P2: 2 };
const VALID_PRIORITIES = new Set(["P0", "P1", "P2"]);
const STALE_LOCK_MS = 30_000;

function sleepSync(ms) {
  const arr = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(arr, 0, 0, ms);
}

export function withTaskLock(targetRoot, fn, { retries = 25, retryDelayMs = 20 } = {}) {
  const absRoot = path.resolve(targetRoot);
  const lockPath = assertSafeDestination(absRoot, TASKS_LOCK_REL);
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });

  let fd = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      fd = fs.openSync(lockPath, "wx");
      fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, ts: new Date().toISOString() }) + "\n");
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      // Check stale lock TTL
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > STALE_LOCK_MS) {
          fs.unlinkSync(lockPath);
          continue;
        }
      } catch {
        continue;
      }
      if (attempt === retries) {
        throw new Error(`Task ledger lock busy (${TASKS_LOCK_REL}). Another agent may be updating tasks; retry shortly.`);
      }
      sleepSync(retryDelayMs);
    }
  }

  try {
    return fn();
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
    } catch {
      // ignore
    }
  }
}

export function readLedger(targetRoot) {
  const absRoot = path.resolve(targetRoot);
  const ledgerPath = assertSafeDestination(absRoot, TASKS_REL);
  if (!fs.existsSync(ledgerPath)) {
    return { schemaVersion: 1, nextSeq: 1, tasks: [] };
  }
  const parsed = JSON.parse(fs.readFileSync(ledgerPath, "utf-8"));
  return {
    schemaVersion: parsed.schemaVersion || 1,
    nextSeq: Number.isInteger(parsed.nextSeq) ? parsed.nextSeq : (parsed.tasks?.length || 0) + 1,
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
  };
}

function writeLedgerAtomic(targetRoot, ledger) {
  const absRoot = path.resolve(targetRoot);
  const ledgerPath = assertSafeDestination(absRoot, TASKS_REL);
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  const tmpPath = `${ledgerPath}.alh-${randomUUID()}`;
  const text = JSON.stringify(ledger, null, 2) + "\n";
  try {
    fs.writeFileSync(tmpPath, text, { encoding: "utf-8", flag: "wx" });
    fs.renameSync(tmpPath, ledgerPath);
  } finally {
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
    }
  }
}

export function hasDependencyCycle(tasks, candidateId, candidateDeps) {
  const adj = new Map();
  for (const t of tasks) adj.set(t.id, [...(t.dependsOn || [])]);
  adj.set(candidateId, [...candidateDeps]);

  const visiting = new Set();
  const visited = new Set();

  function dfs(node) {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of adj.get(node) || []) {
      if (dfs(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  }

  for (const id of adj.keys()) {
    if (dfs(id)) return true;
  }
  return false;
}

export function isLeaseExpired(task, nowMs = Date.now()) {
  if (task.status !== "claimed") return false;
  if (!task.leaseUntil) return false;
  const exp = Date.parse(task.leaseUntil);
  return Number.isFinite(exp) && exp <= nowMs;
}

export function computeReadyTasks(tasks, nowMs = Date.now()) {
  const doneSet = new Set(tasks.filter((t) => t.status === "done").map((t) => t.id));
  return tasks
    .filter((t) => {
      const claimable = t.status === "open" || isLeaseExpired(t, nowMs);
      if (!claimable) return false;
      return (t.dependsOn || []).every((dep) => doneSet.has(dep));
    })
    .sort((a, b) => {
      const pa = PRIORITY_ORDER[a.priority] ?? 1;
      const pb = PRIORITY_ORDER[b.priority] ?? 1;
      if (pa !== pb) return pa - pb;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

export function addTask(targetRoot, { title, priority = "P1", dependsOn = [], change = null, id = null } = {}) {
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) throw new Error("Task title is required.");
  const normPriority = VALID_PRIORITIES.has(String(priority).toUpperCase()) ? String(priority).toUpperCase() : "P1";
  const deps = [...new Set((Array.isArray(dependsOn) ? dependsOn : String(dependsOn || "").split(",")).map((s) => s.trim()).filter(Boolean))];

  return withTaskLock(targetRoot, () => {
    const ledger = readLedger(targetRoot);
    const existingIds = new Set(ledger.tasks.map((t) => t.id));

    const taskId = id ? String(id).trim() : `T-${String(ledger.nextSeq).padStart(3, "0")}`;
    if (existingIds.has(taskId)) throw new Error(`Task ID already exists: ${taskId}`);
    for (const dep of deps) {
      if (!existingIds.has(dep)) throw new Error(`Unknown dependency task ID: ${dep}`);
    }
    if (deps.includes(taskId) || hasDependencyCycle(ledger.tasks, taskId, deps)) {
      throw new Error(`Dependency cycle detected when adding ${taskId} -> [${deps.join(", ")}]`);
    }

    const now = new Date().toISOString();
    const task = {
      id: taskId,
      title: cleanTitle,
      status: "open",
      priority: normPriority,
      dependsOn: deps,
      ...(change ? { change: String(change).trim() } : {}),
      owner: null,
      claimedAt: null,
      leaseUntil: null,
      evidence: null,
      blockedReason: null,
      createdAt: now,
      updatedAt: now,
    };

    ledger.tasks.push(task);
    if (!id) ledger.nextSeq += 1;
    else ledger.nextSeq = Math.max(ledger.nextSeq, ledger.tasks.length + 1);
    writeLedgerAtomic(targetRoot, ledger);
    recordEvent(targetRoot, { source: "task", action: "add", rule: task.priority, detail: `${task.id}: ${task.title}` });
    return task;
  });
}

export function claimTask(targetRoot, id, { owner = "agent", leaseMinutes = 60, force = false } = {}) {
  const cleanOwner = String(owner || "").trim() || "agent";
  const mins = Number.isFinite(Number(leaseMinutes)) && Number(leaseMinutes) > 0 ? Number(leaseMinutes) : 60;

  return withTaskLock(targetRoot, () => {
    const ledger = readLedger(targetRoot);
    const task = ledger.tasks.find((t) => t.id === id);
    if (!task) throw new Error(`Task not found: ${id}`);
    if (task.status === "done") throw new Error(`Task ${id} is already done.`);

    const doneSet = new Set(ledger.tasks.filter((t) => t.status === "done").map((t) => t.id));
    const unmetDeps = (task.dependsOn || []).filter((d) => !doneSet.has(d));
    if (unmetDeps.length > 0 && !force) {
      throw new Error(`Task ${id} is waiting on incomplete dependencies: ${unmetDeps.join(", ")}`);
    }

    const nowMs = Date.now();
    if (task.status === "blocked" && !force) {
      throw new Error(`Task ${id} is blocked (${task.blockedReason || "no reason"}). Release or pass --force.`);
    }
    if (task.status === "claimed" && task.owner !== cleanOwner && !isLeaseExpired(task, nowMs) && !force) {
      throw new Error(`Task ${id} is currently claimed by "${task.owner}" until ${task.leaseUntil}.`);
    }

    const nowIso = new Date(nowMs).toISOString();
    task.status = "claimed";
    task.owner = cleanOwner;
    task.claimedAt = nowIso;
    task.leaseUntil = new Date(nowMs + mins * 60 * 1000).toISOString();
    task.blockedReason = null;
    task.updatedAt = nowIso;

    writeLedgerAtomic(targetRoot, ledger);
    recordEvent(targetRoot, { source: "task", action: "claim", rule: cleanOwner, detail: `${task.id} claimed` });
    return task;
  });
}

export function releaseTask(targetRoot, id) {
  return withTaskLock(targetRoot, () => {
    const ledger = readLedger(targetRoot);
    const task = ledger.tasks.find((t) => t.id === id);
    if (!task) throw new Error(`Task not found: ${id}`);
    if (task.status === "done") throw new Error(`Cannot release already-completed task ${id}.`);

    task.status = "open";
    task.owner = null;
    task.claimedAt = null;
    task.leaseUntil = null;
    task.blockedReason = null;
    task.updatedAt = new Date().toISOString();

    writeLedgerAtomic(targetRoot, ledger);
    recordEvent(targetRoot, { source: "task", action: "release", detail: `${task.id} returned to open` });
    return task;
  });
}

export function blockTask(targetRoot, id, { reason = "" } = {}) {
  const cleanReason = String(reason || "").trim();
  if (!cleanReason) throw new Error("Blocking a task requires --reason.");

  return withTaskLock(targetRoot, () => {
    const ledger = readLedger(targetRoot);
    const task = ledger.tasks.find((t) => t.id === id);
    if (!task) throw new Error(`Task not found: ${id}`);
    if (task.status === "done") throw new Error(`Cannot block completed task ${id}.`);

    task.status = "blocked";
    task.blockedReason = cleanReason;
    task.leaseUntil = null;
    task.updatedAt = new Date().toISOString();

    writeLedgerAtomic(targetRoot, ledger);
    recordEvent(targetRoot, { source: "task", action: "block", rule: "task-blocked", detail: `${task.id}: ${cleanReason}` });
    return task;
  });
}

export function completeTask(targetRoot, id, { evidence = "" } = {}) {
  const cleanEvidence = String(evidence || "").trim();

  return withTaskLock(targetRoot, () => {
    const ledger = readLedger(targetRoot);
    const task = ledger.tasks.find((t) => t.id === id);
    if (!task) throw new Error(`Task not found: ${id}`);

    const doneSet = new Set(ledger.tasks.filter((t) => t.status === "done").map((t) => t.id));
    const unmetDeps = (task.dependsOn || []).filter((d) => !doneSet.has(d));
    if (unmetDeps.length > 0) {
      throw new Error(`Cannot mark ${id} done while upstream dependencies remain incomplete: ${unmetDeps.join(", ")}`);
    }

    task.status = "done";
    task.leaseUntil = null;
    task.blockedReason = null;
    task.evidence = cleanEvidence || "unverified-manual-close";
    task.updatedAt = new Date().toISOString();

    writeLedgerAtomic(targetRoot, ledger);
    recordEvent(targetRoot, { source: "task", action: "done", rule: cleanEvidence ? "with-evidence" : "manual", detail: `${task.id} done` });
    return task;
  });
}

export function renderTaskGraph(tasks, nowMs = Date.now()) {
  if (!tasks.length) return "(No tasks in ledger)";
  const readyIds = new Set(computeReadyTasks(tasks, nowMs).map((t) => t.id));
  const lines = [];
  for (const t of tasks) {
    let icon = "[-]";
    if (t.status === "done") icon = "[x]";
    else if (t.status === "blocked") icon = "[!]";
    else if (readyIds.has(t.id)) icon = "[ ]";
    else if (t.status === "claimed") icon = "[~]";

    const deps = t.dependsOn?.length ? ` <- (${t.dependsOn.join(", ")})` : "";
    const owner = t.status === "claimed" && t.owner ? ` @${t.owner}` : "";
    const ch = t.change ? ` {change:${t.change}}` : "";
    const blk = t.status === "blocked" && t.blockedReason ? ` — BLOCKED: ${t.blockedReason}` : "";
    lines.push(`${icon} ${t.id} [${t.priority}] ${t.title}${deps}${owner}${ch}${blk}`);
  }
  return lines.join("\n");
}
