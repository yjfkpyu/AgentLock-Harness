#!/usr/bin/env node
/**
 * AgentLock Harness v2.3 Standalone Path-Scoped Rules Drift Checker (with Zero-PII Audit Telemetry)
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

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

const rulesDir = path.join(cwd, ".agentlock-harness/rules");
const manifestPath = path.join(cwd, ".agentlock-harness/rules.manifest.json");
if (!fs.existsSync(rulesDir)) process.exit(0);

const normalizeLF = (t) => t.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
const sha256 = (t) => createHash("sha256").update(t).digest("hex");

const sourceFiles = fs
  .readdirSync(rulesDir, { withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith(".md") && e.name !== "INDEX.md")
  .map((e) => `.agentlock-harness/rules/${e.name}`)
  .sort();

if (sourceFiles.length === 0 && !fs.existsSync(manifestPath)) process.exit(0);

if (!fs.existsSync(manifestPath)) {
  logAudit("rules-drift-check", "block", "missing-manifest");
  console.error("[AgentLock Harness RulesDrift BLOCKED] Missing .agentlock-harness/rules.manifest.json. Run: alh rules compile");
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
const issues = [];

const expectedSources = manifest.sources || {};
for (const rel of sourceFiles) {
  const actualHash = sha256(normalizeLF(fs.readFileSync(path.join(cwd, rel), "utf-8")));
  if (!expectedSources[rel]) issues.push(`New uncompiled source rule: ${rel}`);
  else if (expectedSources[rel] !== actualHash) issues.push(`Source rule modified since last compile: ${rel}`);
}
for (const oldSrc of Object.keys(expectedSources)) {
  if (!sourceFiles.includes(oldSrc)) issues.push(`Deleted source rule still present in manifest: ${oldSrc}`);
}

for (const [rel, expectedHash] of Object.entries(manifest.files || {})) {
  const abs = path.join(cwd, rel);
  if (!fs.existsSync(abs)) issues.push(`Missing compiled host rule: ${rel}`);
  else if (sha256(fs.readFileSync(abs, "utf-8")) !== expectedHash) issues.push(`Drifted compiled host rule: ${rel}`);
}

if (issues.length > 0) {
  logAudit("rules-drift-check", "block", "rules-drift");
  console.error("[AgentLock Harness RulesDrift BLOCKED]\n- " + issues.join("\n- "));
  console.error("Run `alh rules compile` to synchronize all host rule targets.");
  process.exit(1);
}
logAudit("rules-drift-check", "pass");
process.exit(0);
