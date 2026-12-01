#!/usr/bin/env node
/**
 * AgentLock Harness v2.3 L4 Guardrail - PreToolUse / BeforeTool Guard (with Zero-PII Audit Telemetry)
 */
import fs from "node:fs";
import path from "node:path";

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

function readStdin() {
  if (process.stdin.isTTY) return "";
  try {
    return fs.readFileSync(0, "utf-8");
  } catch {
    return "";
  }
}

function matchPathRule(filePath, pattern) {
  const norm = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
  const clean = pattern.replace(/\\/g, "/").replace(/\/\*\*$/, "").replace(/\/$/, "");
  if (!clean) return false;
  return norm === clean || norm.endsWith(`/${clean}`) || norm.startsWith(`${clean}/`) || norm.includes(`/${clean}/`);
}

const raw = readStdin().trim();
if (!raw) process.exit(0);

let payload = {};
try {
  payload = JSON.parse(raw);
} catch {
  process.exit(0);
}

const cfg = readJson("agentlock-harness.json") || {};
const policy = readJson(".agentlock-harness/governance/policy.json");
const toolName = String(payload.tool_name || payload.toolName || payload.name || "");
const toolInput = payload.tool_input || payload.args || payload.input || {};

const blockedPatterns = cfg.guardrails?.blockedCommandPatterns || [
  "rm -rf /",
  "git push --force",
  "git push -f",
  "--no-verify",
];
const protectedPaths = cfg.guardrails?.protectedPaths || [".env", ".env.production", ".git/", "secrets/"];

if (/bash|shell|command|exec/i.test(toolName) || typeof toolInput.command === "string") {
  const rawCmd = String(toolInput.command || toolInput.cmd || "");
  const normCmd = rawCmd.replace(/\s+/g, " ").trim().toLowerCase();

  for (const pat of blockedPatterns) {
    const normPat = String(pat).replace(/\s+/g, " ").trim().toLowerCase();
    if (normPat && normCmd.includes(normPat)) {
      logAudit("pre-tool-guard", "block", `cmd:${pat}`);
      console.error(`[AgentLock Harness PreToolGuard BLOCKED] Blocked dangerous command matching "${pat}".`);
      process.exit(2);
    }
  }

  for (const prot of protectedPaths) {
    const clean = String(prot).replace(/\/$/, "").toLowerCase();
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const redirRe = new RegExp(`(?:>>?|\btee\b|\bcp\b|\bmv\b|\brm\b)[^\n;]*?(?:^|[\s/"'])${escaped}(?:[\s/"']|/|$)`, "i");
    if (redirRe.test(normCmd)) {
      logAudit("pre-tool-guard", "block", `shell-protected:${prot}`);
      console.error(`[AgentLock Harness PreToolGuard BLOCKED] Shell write/modify targeting protected path "${prot}".`);
      process.exit(2);
    }
  }
}

const targetPath = String(toolInput.file_path || toolInput.path || toolInput.notebook_path || toolInput.target_file || "");
if (targetPath && /write|edit|replace|multiedit|notebook|patch|delete/i.test(toolName)) {
  for (const prot of protectedPaths) {
    if (matchPathRule(targetPath, prot)) {
      logAudit("pre-tool-guard", "block", `protected-path:${prot}`);
      console.error(`[AgentLock Harness PreToolGuard BLOCKED] Direct modification of protected path "${targetPath}" is forbidden.`);
      process.exit(2);
    }
  }

  const approvalPaths = policy?.approvalGates?.requireHumanApprovalPaths || [];
  if (approvalPaths.length > 0 && process.env.AGENTLOCK_HARNESS_HUMAN_APPROVED !== "1") {
    for (const rule of approvalPaths) {
      if (matchPathRule(targetPath, rule)) {
        logAudit("pre-tool-guard", "block", `policy-approval:${rule}`);
        console.error(
          `[AgentLock Harness Policy BLOCKED] Path "${targetPath}" matches enterprise approval gate "${rule}". ` +
            `Obtain explicit human approval (or set AGENTLOCK_HARNESS_HUMAN_APPROVED=1) before editing.`
        );
        process.exit(2);
      }
    }
  }
}

logAudit("pre-tool-guard", "allow");
process.exit(0);
