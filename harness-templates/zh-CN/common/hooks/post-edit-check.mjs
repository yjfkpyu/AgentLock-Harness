#!/usr/bin/env node
/**
 * AgentLock Harness v2.3 L4 Guardrail - PostToolUse Budget Check (with Zero-PII Audit Telemetry)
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

const docsCfgPath = path.join(cwd, "docs.config.json");
let budgets = {
  "AGENTS.md": { lines: 60 },
  "SESSION.md": { lines: 65 },
  "docs/00-context.md": { lines: 90 },
};

if (fs.existsSync(docsCfgPath)) {
  try {
    const cfg = JSON.parse(fs.readFileSync(docsCfgPath, "utf-8"));
    if (cfg.entryBudgets) budgets = cfg.entryBudgets;
  } catch {
    // ignore
  }
}

const violations = [];
for (const [rel, rule] of Object.entries(budgets)) {
  const full = path.join(cwd, rel);
  if (!fs.existsSync(full)) continue;
  const lineCount = fs.readFileSync(full, "utf-8").split(/\r?\n/).length;
  const hardLimit = rule.lines ? Math.ceil(rule.lines * 1.5) : 200;
  if (lineCount > hardLimit) {
    violations.push(
      `${rel}: ${lineCount} lines exceeds hard runaway limit ${hardLimit} (budget ${rule.lines}). ` +
        `Trim stale notes or move detailed workflows into .agents/skills/.`
    );
  }
}

if (violations.length > 0) {
  logAudit("post-edit-check", "block", "entry-budget-overflow");
  console.error(`[AgentLock Harness PostEditCheck BLOCKED]\n- ${violations.join("\n- ")}`);
  process.exit(2);
}
logAudit("post-edit-check", "pass");
process.exit(0);
