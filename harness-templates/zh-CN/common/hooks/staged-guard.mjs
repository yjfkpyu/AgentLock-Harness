#!/usr/bin/env node
/**
 * AgentLock Harness v3.4 Universal Git Pre-Commit Guard (Zero-PII Audit Telemetry + Large Commit Spec Guard)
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

function readJson(rel) {
  const p = path.resolve(cwd, rel);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch {
    return null;
  }
}

function matchPathRule(filePath, pattern) {
  const norm = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
  const clean = pattern.replace(/\\/g, "/").replace(/\/\*\*$/, "").replace(/\/$/, "");
  if (!clean) return false;
  return norm === clean || norm.endsWith(`/${clean}`) || norm.startsWith(`${clean}/`) || norm.includes(`/${clean}/`);
}

function hasAnySpecOrChangeArtifact() {
  const candidates = [
    "SPEC.md",
    "docs/SPEC.md",
    "docs/06-dev-guide/SPEC.md",
    "docs/specs",
    "docs/adr",
    "openapi.yaml",
    "openapi.yml",
    "openapi.json",
    "swagger.yaml",
    "swagger.json",
    "openspec",
    ".specify",
  ];
  for (const rel of candidates) {
    if (fs.existsSync(path.join(cwd, rel))) return true;
  }
  const changesDir = path.join(cwd, ".agentlock-harness/changes");
  if (fs.existsSync(changesDir)) {
    const entries = fs.readdirSync(changesDir, { withFileTypes: true });
    for (const e of entries) {
      if (e.isDirectory() && e.name !== "archive" && !e.name.startsWith(".")) return true;
      if (e.isDirectory() && e.name === "archive") {
        const arch = fs.readdirSync(path.join(changesDir, "archive"));
        if (arch.length > 0) return true;
      }
    }
  }
  return false;
}

const stagedRes = spawnSync("git", ["diff", "--cached", "--name-only"], { cwd, encoding: "utf-8" });
if (stagedRes.status !== 0) process.exit(0);

const stagedFiles = (stagedRes.stdout || "")
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);
if (stagedFiles.length === 0) process.exit(0);

const cfg = readJson("agentlock-harness.json") || {};
const policy = readJson(".agentlock-harness/governance/policy.json");
const protectedPaths = cfg.guardrails?.protectedPaths || [".env", ".env.production", "secrets/"];
const approvalPaths = policy?.approvalGates?.requireHumanApprovalPaths || [];

const violations = [];
for (const file of stagedFiles) {
  for (const prot of protectedPaths) {
    if (matchPathRule(file, prot)) {
      logAudit("staged-guard", "block", `staged-protected:${prot}`);
      violations.push(`Protected path staged for commit: "${file}" (rule: "${prot}")`);
    }
  }
  if (approvalPaths.length > 0 && process.env.AGENTLOCK_HARNESS_HUMAN_APPROVED !== "1") {
    for (const rule of approvalPaths) {
      if (matchPathRule(file, rule)) {
        logAudit("staged-guard", "block", `staged-policy:${rule}`);
        violations.push(`Enterprise approval-gated path staged: "${file}" (rule: "${rule}"). Set AGENTLOCK_HARNESS_HUMAN_APPROVED=1 after approval.`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`[AgentLock Harness Git Pre-Commit BLOCKED]\n- ${violations.join("\n- ")}`);
  process.exit(1);
}

// Smart Large Cross-Module Commit Spec Guard (advisory by default; hard-block if requireSpecForLargeCommits: true)
const codeFiles = stagedFiles.filter((f) => {
  const norm = f.replace(/\\/g, "/");
  if (norm.startsWith(".agentlock-harness/") || norm.startsWith("docs/") || norm.startsWith(".github/")) return false;
  if (/\.(?:md|txt|json|lock|yaml|yml|toml)$/i.test(norm)) return false;
  return true;
});
const topDirs = new Set(codeFiles.map((f) => f.replace(/\\/g, "/").split("/")[0]).filter(Boolean));
if (codeFiles.length >= 5 && topDirs.size >= 2 && !hasAnySpecOrChangeArtifact()) {
  const msg =
    `Large cross-module commit detected (${codeFiles.length} code files across ${topDirs.size} areas: ${[...topDirs].slice(0, 4).join(", ")}) with no project Spec or change delta. ` +
    `Run \`alh change new <slug>\` to record contract boundaries & acceptance criteria.`;
  if (cfg.guardrails?.requireSpecForLargeCommits === true && process.env.AGENTLOCK_HARNESS_SKIP_SPEC_GUARD !== "1") {
    logAudit("staged-guard", "block", "large-commit-missing-spec");
    console.error(`[AgentLock Harness Git Pre-Commit BLOCKED] ${msg}`);
    process.exit(1);
  } else {
    logAudit("staged-guard", "warn", "large-commit-missing-spec");
    console.error(`[AgentLock Harness Advisory] ${msg}`);
  }
}

logAudit("staged-guard", "pass");
process.exit(0);
