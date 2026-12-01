#!/usr/bin/env node
/**
 * AgentLock Harness v3.4.1 L4 Guardrail - Stop Gate
 * (Zero-PII Audit Telemetry + Active Spec Change Gate + Smart Docs-Only Code-Backpressure Skip)
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const cwd = process.cwd();

function logAudit(source, action, rule = null) {
  if (process.env.AGENTLOCK_HARNESS_NO_AUDIT === "1") return;
  try {
    const p = path.resolve(cwd, ".agentlock-harness/audit-logs/events.jsonl");
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.appendFileSync(p, JSON.stringify({ ts: new Date().toISOString(), source, action, ...(rule ? { rule } : {}) }) + "\n", "utf-8");
  } catch {
    // ignore
  }
}

function isPureDocPath(rel) {
  const norm = String(rel || "").replace(/\\/g, "/").replace(/^\.\//, "");
  if (!norm) return false;
  // Rule sources compile into host guardrails -> treat as code/governance, NOT pure docs
  if (norm.startsWith(".agentlock-harness/rules/")) return false;
  if (norm === "docs.config.json" || norm === ".agentlock.json" || norm === ".agentlock-harness/ADOPT_REPORT.md") return true;
  return norm.toLowerCase().endsWith(".md");
}

function isDocsOnlyWorkingTree() {
  if (!fs.existsSync(path.join(cwd, ".git"))) return false;
  const st = spawnSync("git", ["status", "--porcelain"], { cwd, encoding: "utf-8", maxBuffer: 4 * 1024 * 1024 });
  if (st.status !== 0) return false;
  const lines = (st.stdout || "")
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);
  // Empty working tree (e.g., pre-push after commits) MUST run full code backpressure
  if (lines.length === 0) return false;

  const files = lines.map((l) => {
    const body = l.slice(3).trim();
    const arrow = body.indexOf(" -> ");
    const raw = arrow !== -1 ? body.slice(arrow + 4) : body;
    return raw.replace(/^"|"$/g, "");
  });
  return files.length > 0 && files.every(isPureDocPath);
}

if (process.env.AGENTLOCK_HARNESS_SKIP_STOP_GATE === "1") {
  process.exit(0);
}

if (!process.stdin.isTTY) {
  try {
    const raw = fs.readFileSync(0, "utf-8").trim();
    if (raw) {
      const payload = JSON.parse(raw);
      if (payload.stop_hook_active === true) {
        logAudit("stop-gate", "allow", "stop-hook-active-guard");
        process.exit(0);
      }
    }
  } catch {
    // ignore
  }
}

const cfgPath = path.join(cwd, "agentlock-harness.json");
if (!fs.existsSync(cfgPath)) process.exit(0);

let cfg;
try {
  cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
} catch {
  process.exit(0);
}

// 1. Active Spec Change Acceptance Gate (zero friction when no active change exists!)
if (cfg.guardrails?.enforceActiveChangeAcceptance !== false) {
  const changesDir = path.join(cwd, ".agentlock-harness/changes");
  if (fs.existsSync(changesDir)) {
    const openChanges = [];
    for (const entry of fs.readdirSync(changesDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "archive" || entry.name.startsWith(".")) continue;
      const accPath = path.join(changesDir, entry.name, "acceptance.md");
      if (!fs.existsSync(accPath)) {
        openChanges.push(`${entry.name} (missing acceptance.md)`);
        continue;
      }
      const txt = fs.readFileSync(accPath, "utf-8");
      const openCount = (txt.match(/^- \[ \]/gm) || []).length;
      const doneCount = (txt.match(/^- \[x\]/gim) || []).length;
      if (openCount > 0) {
        openChanges.push(`${entry.name} (${openCount} unchecked AC item(s) in acceptance.md)`);
      } else if (doneCount === 0) {
        openChanges.push(`${entry.name} (acceptance.md has no checklist items)`);
      }
    }
    if (openChanges.length > 0) {
      logAudit("stop-gate", "block", "active-change-acceptance");
      console.error("[AgentLock Harness StopGate BLOCKED] Active spec change(s) have incomplete acceptance criteria:");
      for (const item of openChanges) console.error(`  - ${item}`);
      console.error("Verify and check off [x] in acceptance.md, then run `alh change archive <slug>` (or set AGENTLOCK_HARNESS_SKIP_STOP_GATE=1 to bypass temporarily).");
      process.exit(2);
    }
  }
}

// 2. v1 Documentation Structure Gate
const v1Validator = path.join(cwd, "scripts/validate-docs.mjs");
if (cfg.guardrails?.enforceDocValidationOnStop !== false && fs.existsSync(v1Validator)) {
  const docRes = spawnSync(process.execPath, [v1Validator, ".", "--mode", "project"], {
    cwd,
    encoding: "utf-8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (docRes.status !== 0) {
    logAudit("stop-gate", "block", "v1-doc-validation");
    console.error("[AgentLock Harness StopGate BLOCKED] v1 documentation structure check failed:");
    console.error((docRes.stdout || docRes.stderr || "").slice(-1500));
    process.exit(2);
  }
}

const markers = Array.isArray(cfg.stackMarkers) ? cfg.stackMarkers : [];
const hasCodebase = markers.length === 0 || markers.some((m) => fs.existsSync(path.join(cwd, m)));
if (!hasCodebase) {
  logAudit("stop-gate", "pass", "no-codebase-markers-yet");
  process.exit(0);
}

// 3. Smart Docs-Only Bypass for Code Backpressure (prevents legacy red tests from blocking pure Markdown edits)
if (cfg.guardrails?.skipCodeBackpressureOnDocsOnly !== false && isDocsOnlyWorkingTree()) {
  logAudit("stop-gate", "pass", "docs-only-skip-code-backpressure");
  process.exit(0);
}

const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

// 4. Code Backpressure Gate (typecheck & test)
for (const key of ["typecheck", "test"]) {
  const cmd = (cfg.commands?.[key] || "").trim();
  if (!cmd) continue;
  const res = spawnSync(cmd, { cwd, env: childEnv, encoding: "utf-8", shell: true, maxBuffer: 16 * 1024 * 1024 });
  if (res.status !== 0) {
    logAudit("stop-gate", "block", `backpressure:${key}`);
    console.error(`[AgentLock Harness StopGate BLOCKED] Backpressure check [${key}] failed (${cmd}):`);
    if (res.stderr) console.error(res.stderr.slice(-1500));
    if (res.stdout) console.error(res.stdout.slice(-1500));
    if (key === "test") {
      console.error(
        "[Hint] Fix the failing tests without weakening assertions. If these are pre-existing brownfield failures while stabilizing your baseline, you may temporarily bypass once via AGENTLOCK_HARNESS_SKIP_STOP_GATE=1."
      );
    }
    process.exit(2);
  }
}

logAudit("stop-gate", "pass");
process.exit(0);
