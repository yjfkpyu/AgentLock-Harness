#!/usr/bin/env node
/**
 * AgentLock Harness Universal Git Pre-Commit Guard
 * (Zero-PII Audit Telemetry + Large Commit Spec Guard + Code-to-Doc Drift Guard)
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const cwd = process.cwd();

function cleanChildEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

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

function findMappedStaleCurrentDocs(stagedFiles, codeFiles) {
  const docMapScript = path.join(cwd, "scripts/doc-map.mjs");
  const docsCfg = path.join(cwd, "docs.config.json");
  if (!fs.existsSync(docMapScript) || !fs.existsSync(docsCfg) || codeFiles.length === 0) return [];

  const args = [docMapScript, ".", "--json"];
  for (const f of codeFiles.slice(0, 80)) {
    args.push("--changed", f);
  }
  const res = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
    env: cleanChildEnv(),
  });
  if (res.status !== 0 || !res.stdout) return [];

  let rows;
  try {
    rows = JSON.parse(res.stdout);
  } catch {
    return [];
  }
  if (!Array.isArray(rows)) return [];

  const stagedSet = new Set(stagedFiles.map((f) => f.replace(/\\/g, "/")));
  const byDoc = new Map();
  for (const row of rows) {
    if (row.status !== "Current") continue;
    if (stagedSet.has(row.document)) continue;
    if (!byDoc.has(row.document)) byDoc.set(row.document, new Set());
    for (const m of row.matches || []) byDoc.get(row.document).add(m);
  }
  return [...byDoc.entries()]
    .map(([document, matches]) => ({ document, matches: [...matches].sort() }))
    .sort((a, b) => a.document.localeCompare(b.document));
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

// 0-Token Code-to-Doc Drift Guard (via code_refs in scripts/doc-map.mjs)
const staleDocs = findMappedStaleCurrentDocs(stagedFiles, codeFiles);
if (staleDocs.length > 0 && process.env.AGENTLOCK_HARNESS_SKIP_DOC_DRIFT !== "1") {
  const summary = staleDocs
    .slice(0, 5)
    .map((d) => `${d.document} (matched: ${d.matches.slice(0, 3).join(", ")})`)
    .join("; ");
  const msg =
    `Staged code edits affect Current doc(s) via code_refs not updated in this commit: ${summary}. ` +
    `Sync affected spec(s) if contracts changed, or bypass once via AGENTLOCK_HARNESS_SKIP_DOC_DRIFT=1.`;
  if (cfg.guardrails?.requireDocSyncOnMappedChanges === true) {
    logAudit("staged-guard", "block", "doc-code-drift");
    console.error(`[AgentLock Harness Git Pre-Commit BLOCKED] ${msg}`);
    process.exit(1);
  } else {
    logAudit("staged-guard", "warn", "doc-code-drift");
    console.error(`[AgentLock Harness Doc-Code Drift Advisory] ${msg}`);
  }
}

logAudit("staged-guard", "pass");
process.exit(0);
