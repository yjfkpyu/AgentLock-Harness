#!/usr/bin/env node
/**
 * Heterogeneous Cross-Model Diff Reviewer (v2.3 Read-Only Sandboxed Routing + Zero-PII Audit Telemetry)
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const cwd = process.cwd();
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const revIdx = args.indexOf("--reviewer");

function logAudit(action, rule, durationMs) {
  if (process.env.AGENTLOCK_HARNESS_NO_AUDIT === "1") return;
  try {
    const p = path.resolve(cwd, ".agentlock-harness/audit-logs/events.jsonl");
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.appendFileSync(
      p,
      JSON.stringify({ ts: new Date().toISOString(), source: "cross-review", action, rule, durationMs }) + "\n",
      "utf-8"
    );
  } catch {
    // ignore
  }
}

const cfgPath = path.join(cwd, "agentlock-harness.json");
const cfg = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, "utf-8")) : {};
const reviewer = revIdx !== -1 && args[revIdx + 1] ? args[revIdx + 1] : cfg.agents?.reviewer || "codex";

const DEFAULT_REVIEW_FLAGS = {
  claude: ["-p", "--permission-mode", "plan", "--allowedTools", "Read,Grep,Glob"],
  codex: ["exec", "--sandbox", "read-only"],
  gemini: ["-p", "--approval-mode", "plan"],
};

if (!Object.prototype.hasOwnProperty.call(DEFAULT_REVIEW_FLAGS, reviewer)) {
  console.error(`[cross-review] Unsupported reviewer CLI: ${reviewer}`);
  process.exit(1);
}

const customFlags = cfg?.agentFlags?.review?.[reviewer];
const reviewFlags = Array.isArray(customFlags) ? customFlags : DEFAULT_REVIEW_FLAGS[reviewer];

const diffRes = spawnSync("git", ["diff", "HEAD"], { cwd, encoding: "utf-8", maxBuffer: 16 * 1024 * 1024 });
const diff = (diffRes.stdout || "").trim();

if (dryRun) {
  console.log(
    `[cross-review DRY-RUN] reviewer=${reviewer} | cmd="${reviewer} ${reviewFlags.join(" ")} <PROMPT>" | diffChars=${diff.length}`
  );
  process.exit(0);
}

if (!diff) {
  console.log("[cross-review] No uncommitted git diff found (or not a git repository).");
  process.exit(0);
}

const maxChars = 40000;
const clipped = diff.length > maxChars ? `${diff.slice(0, maxChars)}\n... [DIFF TRUNCATED]` : diff;
const prompt = [
  "You are an independent senior staff reviewer performing a READ-ONLY AgentLock Harness consistency audit.",
  "Do NOT modify any files. Audit the following git diff along: Requirements Contract -> Active Entrypoint & Consumers -> Verification Evidence:",
  "1. Unimplemented requirements, contract drift, or tested internal helpers not wired to real entrypoints.",
  "2. Weakened assertions, fake-green over-mocking, race conditions, resource leaks, or unauthorized scope creep.",
  "3. Separate observed facts from inferences. Classify findings as [BLOCKER] / [WARNING] / [NIT] with file & line.",
  "",
  "```diff",
  clipped,
  "```",
].join("\n");

console.log(`[cross-review] Invoking read-only heterogeneous reviewer "${reviewer}" on ${diff.length} chars of diff...`);
const started = Date.now();
const run = spawnSync(reviewer, [...reviewFlags, prompt], { cwd, stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" });
const code = run.status ?? 1;
logAudit(code === 0 ? "pass" : "fail", `reviewer:${reviewer}`, Date.now() - started);
process.exit(code);
