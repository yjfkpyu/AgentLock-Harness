/**
 * AgentLock Harness v2.3 — Unified Zero-PII Event Telemetry & Stats Aggregator
 *
 * Writes structured JSONL events to `.agentlock-harness/audit-logs/events.jsonl`.
 * Opt-out via `AGENTLOCK_HARNESS_NO_AUDIT=1`.
 * Never logs raw shell commands, credentials, or PII—only source, action, matched rule category, and durationMs.
 */
import fs from "node:fs";
import path from "node:path";
import { HARNESS_DIR } from "./harness-writer.mjs";

export const AUDIT_EVENTS_REL = `${HARNESS_DIR}/audit-logs/events.jsonl`;
export const RALPH_RUNS_REL = `${HARNESS_DIR}/audit-logs/ralph-runs.jsonl`;

export function recordEvent(targetRoot, { source, action, rule = null, detail = null, durationMs = null } = {}) {
  if (process.env.AGENTLOCK_HARNESS_NO_AUDIT === "1") return false;
  try {
    const absRoot = path.resolve(targetRoot);
    const logPath = path.join(absRoot, AUDIT_EVENTS_REL);
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    const entry = {
      ts: new Date().toISOString(),
      source: String(source || "unknown"),
      action: String(action || "event"),
      ...(rule ? { rule: String(rule).slice(0, 120) } : {}),
      ...(detail ? { detail: String(detail).slice(0, 160) } : {}),
      ...(typeof durationMs === "number" && Number.isFinite(durationMs) ? { durationMs: Math.max(0, Math.round(durationMs)) } : {}),
    };
    fs.appendFileSync(logPath, JSON.stringify(entry) + "\n", "utf-8");
    return true;
  } catch {
    return false;
  }
}

function readJsonlSafe(absPath) {
  if (!fs.existsSync(absPath)) return [];
  const lines = fs.readFileSync(absPath, "utf-8").split(/\r?\n/);
  const rows = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === "object") rows.push(obj);
    } catch {
      // ignore corrupted partial lines
    }
  }
  return rows;
}

export function readEvents(targetRoot, { days = null } = {}) {
  const absRoot = path.resolve(targetRoot);
  const cutoffMs =
    typeof days === "number" && Number.isFinite(days) && days > 0
      ? Date.now() - days * 24 * 60 * 60 * 1000
      : null;

  const events = readJsonlSafe(path.join(absRoot, AUDIT_EVENTS_REL));
  const ralphRuns = readJsonlSafe(path.join(absRoot, RALPH_RUNS_REL));

  const filterByTime = (row) => {
    if (cutoffMs === null) return true;
    const rawTs = row.ts || row.timestamp;
    if (!rawTs) return true;
    const ms = Date.parse(rawTs);
    return !Number.isFinite(ms) || ms >= cutoffMs;
  };

  return {
    events: events.filter(filterByTime),
    ralphRuns: ralphRuns.filter(filterByTime),
  };
}

export function computeStats(targetRoot, { days = null } = {}) {
  const absRoot = path.resolve(targetRoot);
  const { events, ralphRuns } = readEvents(absRoot, { days });

  const bySource = {};
  const blockedRules = {};
  let totalBlocks = 0;
  let totalPasses = 0;
  let totalFails = 0;

  for (const ev of events) {
    const src = ev.source || "unknown";
    if (!bySource[src]) bySource[src] = { total: 0, block: 0, pass: 0, fail: 0, other: 0 };
    bySource[src].total++;

    const act = String(ev.action || "").toLowerCase();
    if (act === "block" || act === "blocked") {
      bySource[src].block++;
      totalBlocks++;
      const ruleKey = `${src}:${ev.rule || "unspecified"}`;
      blockedRules[ruleKey] = (blockedRules[ruleKey] || 0) + 1;
    } else if (act === "pass" || act === "allow" || act === "done" || act === "archive") {
      bySource[src].pass++;
      totalPasses++;
    } else if (act === "fail" || act === "error") {
      bySource[src].fail++;
      totalFails++;
    } else {
      bySource[src].other++;
    }
  }

  const topBlockedRules = Object.entries(blockedRules)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 10)
    .map(([rule, count]) => ({ rule, count }));

  // Ralph metrics
  const ralphTotal = ralphRuns.length;
  const ralphPassed = ralphRuns.filter((r) => r.passed === true).length;
  const ralphStalled = ralphRuns.filter((r) => r.stalled === true).length;
  const ralphAvgDurationMs =
    ralphTotal > 0
      ? Math.round(ralphRuns.reduce((sum, r) => sum + (Number(r.durationMs) || 0), 0) / ralphTotal)
      : 0;

  // Task ledger snapshot if present
  const tasksPath = path.join(absRoot, `${HARNESS_DIR}/tasks.json`);
  let tasksSummary = null;
  if (fs.existsSync(tasksPath)) {
    try {
      const ledger = JSON.parse(fs.readFileSync(tasksPath, "utf-8"));
      const list = Array.isArray(ledger.tasks) ? ledger.tasks : [];
      const doneSet = new Set(list.filter((t) => t.status === "done").map((t) => t.id));
      const now = Date.now();
      const readyCount = list.filter((t) => {
        const leaseExpired = t.status === "claimed" && t.leaseUntil && Date.parse(t.leaseUntil) <= now;
        const claimable = t.status === "open" || leaseExpired;
        return claimable && (t.dependsOn || []).every((dep) => doneSet.has(dep));
      }).length;
      tasksSummary = {
        total: list.length,
        open: list.filter((t) => t.status === "open").length,
        ready: readyCount,
        claimed: list.filter((t) => t.status === "claimed").length,
        blocked: list.filter((t) => t.status === "blocked").length,
        done: doneSet.size,
      };
    } catch {
      tasksSummary = null;
    }
  }

  // Active & archived changes snapshot
  const changesDir = path.join(absRoot, `${HARNESS_DIR}/changes`);
  let changesSummary = null;
  if (fs.existsSync(changesDir)) {
    const entries = fs.readdirSync(changesDir, { withFileTypes: true });
    const active = entries.filter((e) => e.isDirectory() && e.name !== "archive").length;
    const archDir = path.join(changesDir, "archive");
    const archived = fs.existsSync(archDir)
      ? fs.readdirSync(archDir, { withFileTypes: true }).filter((e) => e.isDirectory()).length
      : 0;
    changesSummary = { active, archived };
  }

  return {
    days: days || "all",
    totalEvents: events.length,
    totalBlocks,
    totalPasses,
    totalFails,
    bySource,
    topBlockedRules,
    ralph: {
      runs: ralphTotal,
      passed: ralphPassed,
      passRatePct: ralphTotal > 0 ? Math.round((ralphPassed / ralphTotal) * 100) : null,
      stalled: ralphStalled,
      avgDurationMs: ralphAvgDurationMs,
    },
    tasks: tasksSummary,
    changes: changesSummary,
  };
}
