#!/usr/bin/env node
/**
 * Heterogeneous Cross-Model Diff Reviewer
 * (Read-Only Sandboxed Routing + Spec-Aware Doc-Code Semantic Drift Audit + Zero-PII Audit Telemetry)
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const cwd = process.cwd();
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const revIdx = args.indexOf("--reviewer");

function cleanChildEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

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

function collectMappedSpecContext() {
  const docMapScript = path.join(cwd, "scripts/doc-map.mjs");
  const docsCfg = path.join(cwd, "docs.config.json");
  if (!fs.existsSync(docMapScript) || !fs.existsSync(docsCfg)) return { docs: [], excerptBlock: "" };

  const namesRes = spawnSync("git", ["diff", "HEAD", "--name-only"], { cwd, encoding: "utf-8", maxBuffer: 16 * 1024 * 1024 });
  if (namesRes.status !== 0) return { docs: [], excerptBlock: "" };
  const changed = (namesRes.stdout || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (changed.length === 0) return { docs: [], excerptBlock: "" };

  const mapArgs = [docMapScript, ".", "--json"];
  for (const f of changed.slice(0, 80)) mapArgs.push("--changed", f);
  const mapRes = spawnSync(process.execPath, mapArgs, {
    cwd,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
    env: cleanChildEnv(),
  });
  if (mapRes.status !== 0 || !mapRes.stdout) return { docs: [], excerptBlock: "" };

  let rows;
  try {
    rows = JSON.parse(mapRes.stdout);
  } catch {
    return { docs: [], excerptBlock: "" };
  }
  if (!Array.isArray(rows)) return { docs: [], excerptBlock: "" };

  const docPaths = [...new Set(rows.filter((r) => r.status === "Current").map((r) => r.document))].sort();
  const MAX_SPEC_CHARS = 6000;
  let remaining = MAX_SPEC_CHARS;
  const sections = [];
  for (const rel of docPaths.slice(0, 5)) {
    if (remaining <= 120) break;
    const abs = path.resolve(cwd, rel);
    if (!fs.existsSync(abs)) continue;
    const content = fs.readFileSync(abs, "utf-8");
    const clipped = content.length > remaining ? `${content.slice(0, remaining)}\n... [SPEC TRUNCATED]` : content;
    remaining -= clipped.length;
    sections.push(`### Mapped Current Spec: ${rel}\n\`\`\`markdown\n${clipped}\n\`\`\``);
  }
  return { docs: docPaths, excerptBlock: sections.join("\n\n") };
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
const mappedSpecs = collectMappedSpecContext();

if (dryRun) {
  console.log(
    `[cross-review DRY-RUN] reviewer=${reviewer} | cmd="${reviewer} ${reviewFlags.join(" ")} <PROMPT>" | diffChars=${diff.length} | mappedSpecs=${mappedSpecs.docs.length}${mappedSpecs.docs.length ? ` (${mappedSpecs.docs.join(", ")})` : ""}`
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
  "4. Semantic Doc-Code Drift Audit: Compare changed defaults, timeouts, status codes, error shapes, and invariants against any mapped Current specs below; flag silent behavior changes whose docs were not updated.",
  ...(mappedSpecs.excerptBlock ? ["", "## Mapped Current Specs (via code_refs)", "", mappedSpecs.excerptBlock] : []),
  "",
  "```diff",
  clipped,
  "```",
].join("\n");

console.log(
  `[cross-review] Invoking read-only heterogeneous reviewer "${reviewer}" on ${diff.length} chars of diff (mappedSpecs=${mappedSpecs.docs.length})...`
);
const started = Date.now();
const run = spawnSync(reviewer, [...reviewFlags, prompt], { cwd, stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" });
const code = run.status ?? 1;
logAudit(code === 0 ? "pass" : "fail", `reviewer:${reviewer}`, Date.now() - started);
process.exit(code);
