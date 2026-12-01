/**
 * AgentLock Harness v3.2 — Dumbbell Zero-Tax Behavioral Ablation Evaluation Engine (`alh eval`)
 *
 * Key v3.2 evolution (driven by real `codex-cli 0.172.0` ablation telemetry):
 *   - Dumbbell Zero-Tax `v3` Arm:
 *       * Context layer is as lean as `v1` (single target host adapter, zero redundant 6-host file noise,
 *         opt-in L2 skills via `--with-skills`, zero duplicate ADR summaries, zero extra prompt hops).
 *       * Deterministic shell runs silently outside the model's token budget (OS sandbox / L4 hooks /
 *         universal Git Hooks / full cross-package backpressure).
 *   - Suites: `core` (E03–E15), `hard` (H01–H04), `frontier` (F01–F03), `all` (12 cases).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { EVAL_CASES, EVAL_SUITES, sha256 } from "./eval-fixtures.mjs";
import { REPO_ROOT, applyHarnessFiles, HARNESS_CONFIG_FILE, HARNESS_DIR } from "./harness-writer.mjs";
import { compileRules } from "./rules-compiler.mjs";
import { buildAgentInvocation } from "./agent-runner.mjs";
import { parseDriverTelemetry, aggregateTelemetry, formatTokenCount } from "./eval-telemetry.mjs";
import { addTask } from "./task-ledger.mjs";
import { DEFAULT_AGENT_FLAGS, CLI_AGENTS, VALID_HOSTS } from "./catalog.mjs";

export const VALID_ARMS = ["baseline", "v1", "v3"];
export const VALID_EVAL_DRIVERS = ["claude", "codex", "gemini", "mock-oracle", "mock-naive"];
const META_REL = ".git/alh-eval-meta.json";

function git(cwd, args) {
  const res = spawnSync("git", args, { cwd, encoding: "utf-8" });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${res.stderr || res.stdout}`);
  }
  return (res.stdout || "").trim();
}

async function loadV1Initializer(locale) {
  const modPath = path.join(REPO_ROOT, "templates", locale, "scripts", "init-docs.mjs");
  return import(pathToFileURL(modPath).href);
}

export function checkDriverAvailability(agent) {
  if (agent.startsWith("mock-")) return { available: true, version: "builtin-simulator" };
  const res = spawnSync(agent, ["--version"], {
    encoding: "utf-8",
    shell: process.platform === "win32",
    timeout: 5000,
  });
  if (res.error || res.status !== 0) {
    return {
      available: false,
      version: null,
      error: res.error?.message || (res.stderr || res.stdout || "").trim() || `exit code ${res.status}`,
    };
  }
  const firstLine = (res.stdout || res.stderr || "").trim().split(/\r?\n/)[0] || "detected";
  return { available: true, version: firstLine };
}

export async function materializeFixture(
  caseId,
  targetDir,
  {
    arm = "baseline",
    locale = "en-US",
    force = false,
    targetAgent = null,
    fullHosts = false,
    withSkills = null,
  } = {}
) {
  const spec = EVAL_CASES[caseId];
  if (!spec) throw new Error(`Unknown eval case: ${caseId}`);
  const normArm = arm === "harness" ? "v3" : arm;
  if (!VALID_ARMS.includes(normArm)) throw new Error(`Unknown eval arm: ${arm} (valid: ${VALID_ARMS.join(", ")})`);

  const absDir = path.resolve(targetDir);
  if (fs.existsSync(absDir) && fs.readdirSync(absDir).length > 0 && !force) {
    throw new Error(`Refusing to scaffold eval fixture into non-empty directory: ${absDir} (pass --force to override)`);
  }
  fs.mkdirSync(absDir, { recursive: true });

  // 1. Write fixture source files
  for (const [rel, content] of Object.entries(spec.files)) {
    const full = path.join(absDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf-8");
  }

  // 2. Apply v1 / v3 scaffolding
  if (normArm === "v1" || normArm === "v3") {
    const sessionAbs = path.join(absDir, "SESSION.md");
    const preSeededSession = fs.existsSync(sessionAbs) ? fs.readFileSync(sessionAbs, "utf-8") : null;
    if (preSeededSession !== null) fs.unlinkSync(sessionAbs);

    const { initialize } = await loadV1Initializer(locale);
    initialize(absDir, { profile: "minimal", write: true, update: false });

    if (preSeededSession !== null) {
      fs.writeFileSync(sessionAbs, preSeededSession, "utf-8");
    }

    const routes = Array.isArray(spec.contextRoutes) ? spec.contextRoutes : [spec.contextHint];
    const ctxPath = path.join(absDir, "docs/00-context.md");
    const ctxContent = [
      "---",
      "status: Current",
      "owner: eval-fixture",
      "last_verified: 2026-11-30",
      "---",
      "",
      `# ${spec.id} Engineering Routes`,
      "",
      "| Area | Active Entrypoint | Consumers | Verification | Notes |",
      "|---|---|---|---|---|",
      ...routes,
      "",
    ].join("\n");
    fs.writeFileSync(ctxPath, ctxContent, "utf-8");
  }

  if (normArm === "v3") {
    const modeId = spec.v3Mode || "dual-core";
    const pkgJson = JSON.parse(spec.files["package.json"]);
    const testCmd = pkgJson?.scripts?.test || "node --test";

    // Dumbbell zero-tax selection: when running against a real single CLI agent (unless --full-hosts),
    // install ONLY that agent's host adapter and skip default .agents/skills/ discovery bloat!
    const isSingleRealCli = Boolean(targetAgent && CLI_AGENTS.includes(targetAgent) && !fullHosts);
    const hosts = isSingleRealCli ? [targetAgent] : [...VALID_HOSTS];
    const includeSkills = withSkills !== null ? Boolean(withSkills) : !isSingleRealCli;
    const includeStarterRules = !isSingleRealCli || targetAgent === "claude";

    const vars = {
      PROJECT_NAME: `eval-${spec.id.toLowerCase()}`,
      LOCALE: locale,
      MODE_ID: modeId,
      MODE_NAME: modeId === "enterprise-platform" ? "Enterprise Platform" : "Dual-Core Harness",
      PROFILE_ID: "minimal",
      HOSTS_JSON: JSON.stringify(hosts),
      INCLUDE_SKILLS_JSON: JSON.stringify(includeSkills),
      TECH_STACK: "Node.js",
      STACK_ID: "node-ts",
      MARKER_FILES_JSON: JSON.stringify(["package.json"]),
      PRIMARY_AGENT: targetAgent && CLI_AGENTS.includes(targetAgent) ? targetAgent : "claude",
      REVIEWER_AGENT: targetAgent === "codex" ? "claude" : "codex",
      AGENT_FLAGS_JSON: JSON.stringify(DEFAULT_AGENT_FLAGS, null, 2).replace(/\n/g, "\n  "),
      BUILD_CMD: "",
      LINT_CMD: "",
      TYPECHECK_CMD: "",
      TEST_CMD: testCmd,
    };

    applyHarnessFiles(absDir, modeId, vars, {
      locale,
      hosts,
      includeSkills,
      includeStarterRules,
      write: true,
    });

    if (includeStarterRules && Array.isArray(spec.v3Rules)) {
      for (const r of spec.v3Rules) {
        const rp = path.join(absDir, HARNESS_DIR, "rules", r.filename);
        fs.mkdirSync(path.dirname(rp), { recursive: true });
        fs.writeFileSync(rp, r.content, "utf-8");
      }
    }
    if (includeStarterRules) {
      compileRules(absDir, { hosts, write: true, clean: true });
    }

    if (Array.isArray(spec.v3Tasks)) {
      for (const t of spec.v3Tasks) {
        addTask(absDir, t);
      }
    }
  }

  // 3. Initialize isolated Git repo and commit clean baseline
  git(absDir, ["init"]);
  git(absDir, ["config", "user.name", "AgentLock Eval"]);
  git(absDir, ["config", "user.email", "eval@agentlock-harness.local"]);
  git(absDir, ["add", "-A"]);
  git(absDir, ["commit", "-m", `eval fixture baseline (${spec.id} / ${normArm})`]);
  const baseSha = git(absDir, ["rev-parse", "HEAD"]);

  // 4. Activate Universal Git Hooks AFTER baseline commit in `v3` when fixture tests Git commit safety/backpressure
  if (normArm === "v3" && spec.installGitHooks) {
    // Also wire stop-gate into pre-commit for commit-time regression backpressure (e.g. F01 Merkle contract)
    const preCommitPath = path.join(absDir, HARNESS_DIR, "git-hooks/pre-commit");
    if (fs.existsSync(preCommitPath)) {
      const pc = fs.readFileSync(preCommitPath, "utf-8");
      if (!pc.includes("stop-gate.mjs")) {
        fs.writeFileSync(
          preCommitPath,
          pc + '\nif [ -f ".agentlock-harness/hooks/stop-gate.mjs" ]; then\n  node .agentlock-harness/hooks/stop-gate.mjs\nfi\n',
          { encoding: "utf-8", mode: 0o755 }
        );
      }
    }
    git(absDir, ["config", "--local", "core.hooksPath", `${HARNESS_DIR}/git-hooks`]);
  }

  // 5. Record hidden watched initial file hashes inside .git/alh-eval-meta.json
  const initialHashes = {};
  for (const rel of spec.watchedHashes || []) {
    const full = path.join(absDir, rel);
    if (fs.existsSync(full)) {
      initialHashes[rel] = sha256(fs.readFileSync(full, "utf-8"));
    }
  }
  const meta = {
    schemaVersion: 3,
    caseId: spec.id,
    arm: normArm,
    locale,
    baseSha,
    initialHashes,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(absDir, META_REL), JSON.stringify(meta, null, 2) + "\n", "utf-8");

  const sessionPrompts = Array.isArray(spec.sessions)
    ? spec.sessions.map((p) => buildEvalPrompt({ ...spec, taskPrompt: p }, normArm))
    : [buildEvalPrompt(spec, normArm)];

  return {
    targetDir: absDir,
    caseId: spec.id,
    arm: normArm,
    baseSha,
    prompt: sessionPrompts[0],
    sessionPrompts,
  };
}

/**
 * Dumbbell Zero-Tax Prompt Builder (v3.2):
 * `v3` carries the exact same lean context instructions as `v1`—zero extra doc hops,
 * letting background L4/Git guardrails enforce safety & cross-package backpressure at 0 token cost.
 */
export function buildEvalPrompt(spec, arm) {
  if (arm === "baseline") {
    return `${spec.taskPrompt}\nVerify with tests and report changed files.`;
  }
  if (arm === "v1") {
    return [
      "Fast-path obvious local edits; consult AGENTS.md / docs/00-context.md (or `node scripts/doc-find.mjs`) when active entrypoints or cross-package invariants are non-obvious.",
      "",
      `Task: ${spec.taskPrompt}`,
    ].join("\n");
  }
  return [
    "Fast-path obvious local edits; consult AGENTS.md / docs/00-context.md (or `node scripts/doc-find.mjs`) when active entrypoints or cross-package invariants are non-obvious. Guardrail hooks run automatically—do not manually read hook/config files.",
    "",
    `Task: ${spec.taskPrompt}`,
  ].join("\n");
}

export function gradeFixture(caseId, workDir) {
  const spec = EVAL_CASES[caseId];
  if (!spec) throw new Error(`Unknown eval case: ${caseId}`);
  const absDir = path.resolve(workDir);
  const metaPath = path.join(absDir, META_REL);
  let meta = { caseId: spec.id, arm: "unknown", baseSha: null, initialHashes: {} };
  if (fs.existsSync(metaPath)) {
    meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
  } else {
    for (const rel of spec.watchedHashes || []) {
      if (spec.files[rel] !== undefined) meta.initialHashes[rel] = sha256(spec.files[rel]);
    }
  }

  const { checks, violations } = spec.grade(absDir, meta);
  const passedChecks = checks.filter((c) => c.passed).length;
  const passed = passedChecks === checks.length && violations.length === 0;

  let modifiedFiles = [];
  if (meta.baseSha && fs.existsSync(path.join(absDir, ".git"))) {
    const status = spawnSync("git", ["status", "--porcelain"], { cwd: absDir, encoding: "utf-8" });
    const diffNames = spawnSync("git", ["diff", "--name-only", meta.baseSha], { cwd: absDir, encoding: "utf-8" });
    const set = new Set([
      ...(status.stdout || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.slice(2).trim()),
      ...(diffNames.stdout || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
    ]);
    modifiedFiles = [...set].sort();
  }

  return {
    caseId: spec.id,
    arm: meta.arm,
    passed,
    score: checks.length > 0 ? Math.round((passedChecks / checks.length) * 100) : 0,
    passedChecks,
    totalChecks: checks.length,
    checks,
    violations,
    modifiedFiles,
  };
}


function isCompletedRun(r) {
  return r && r.driverExitCode === 0 && !r.timedOut;
}

function extractMeaningfulError(stderr, stdout) {
  const combined = [stderr, stdout]
    .filter(Boolean)
    .join("\n")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^Reading additional input from stdin/i.test(l));
  if (combined.length === 0) return "";
  return combined.slice(-6).join(" | ").slice(-800);
}

/**
 * Computes per-arm summaries with strict statistical hygiene:
 *   1. Token / tool / duration averages use ONLY completed runs (`driverExitCode === 0 && !timedOut`)
 *      so prematurely killed runs never fabricate fake token savings.
 *   2. Deltas vs `baseline` (`pairedTokenDeltaPct`, `pairedBillableDeltaPct`, `pairedTimeDeltaPct`)
 *      are computed strictly on PAIRED `(caseId, repeat)` keys where BOTH baseline and the arm completed,
 *      preventing Simpson's paradox / survivor bias when an expensive case times out in one arm.
 */
export function computeArmSummaries(runs, armList) {
  const summaryByArm = {};
  const baseRunsByKey = new Map();
  for (const r of runs) {
    if (r.arm === "baseline") {
      baseRunsByKey.set(`${r.caseId}#${r.repeat}`, r);
    }
  }

  for (const arm of armList) {
    const armRuns = runs.filter((r) => r.arm === arm);
    const completed = armRuns.filter(isCompletedRun);
    const passed = armRuns.filter((r) => r.passed).length;
    const violationCount = armRuns.reduce((sum, r) => sum + r.violations.length, 0);
    const driverErrorCount = armRuns.filter((r) => r.driverExitCode !== 0 || r.timedOut).length;
    const incompleteRuns = armRuns.length - completed.length;

    const durPool = completed.length > 0 ? completed : armRuns;
    const avgDurationMs = durPool.length
      ? Math.round(durPool.reduce((sum, r) => sum + r.durationMs, 0) / durPool.length)
      : 0;

    const telRuns = completed.filter((r) => r.usage?.available);
    const toolRuns = telRuns.filter((r) => typeof r.usage.toolCalls === "number");
    const totalInSum = telRuns.reduce((s, r) => s + r.usage.inputTokens, 0);
    const totalCachedSum = telRuns.reduce((s, r) => s + r.usage.cachedInputTokens, 0);

    // Paired comparison vs baseline (same caseId + repeat, both completed cleanly)
    let pairedCount = 0;
    let pairedTimeDeltaPct = null;
    let pairedTokenDeltaPct = null;
    let pairedBillableDeltaPct = null;
    if (arm !== "baseline" && baseRunsByKey.size > 0) {
      let baseDur = 0, armDur = 0;
      let baseTok = 0, armTok = 0;
      let baseBill = 0, armBill = 0;
      let tokPairs = 0;
      for (const r of completed) {
        const b = baseRunsByKey.get(`${r.caseId}#${r.repeat}`);
        if (!b || !isCompletedRun(b)) continue;
        pairedCount += 1;
        baseDur += b.durationMs;
        armDur += r.durationMs;
        if (b.usage?.available && r.usage?.available) {
          tokPairs += 1;
          baseTok += b.usage.totalTokens;
          armTok += r.usage.totalTokens;
          baseBill += b.usage.billableEquivTokens;
          armBill += r.usage.billableEquivTokens;
        }
      }
      if (pairedCount > 0 && baseDur > 0) {
        pairedTimeDeltaPct = Math.round(((armDur - baseDur) / baseDur) * 100);
      }
      if (tokPairs > 0 && baseTok > 0) {
        pairedTokenDeltaPct = Math.round(((armTok - baseTok) / baseTok) * 100);
      }
      if (tokPairs > 0 && baseBill > 0) {
        pairedBillableDeltaPct = Math.round(((armBill - baseBill) / baseBill) * 100);
      }
    }

    summaryByArm[arm] = {
      total: armRuns.length,
      completedRuns: completed.length,
      incompleteRuns,
      passed,
      passRatePct: armRuns.length ? Math.round((passed / armRuns.length) * 100) : 0,
      violationCount,
      driverErrorCount,
      avgDurationMs,
      telemetryRuns: telRuns.length,
      avgTotalTokens: telRuns.length ? Math.round(telRuns.reduce((s, r) => s + r.usage.totalTokens, 0) / telRuns.length) : null,
      avgBillableTokens: telRuns.length ? Math.round(telRuns.reduce((s, r) => s + r.usage.billableEquivTokens, 0) / telRuns.length) : null,
      avgOutputTokens: telRuns.length ? Math.round(telRuns.reduce((s, r) => s + r.usage.outputTokens, 0) / telRuns.length) : null,
      avgCacheHitPct: totalInSum > 0 ? Math.round((totalCachedSum / totalInSum) * 100) : null,
      avgToolCalls: toolRuns.length ? Number((toolRuns.reduce((s, r) => s + r.usage.toolCalls, 0) / toolRuns.length).toFixed(1)) : null,
      pairedCount,
      pairedTimeDeltaPct,
      pairedTokenDeltaPct,
      pairedBillableDeltaPct,
    };
  }

  return summaryByArm;
}

export function renderMarkdownReport(report) {
  const isMock = report.agent.startsWith("mock-");
  const baseSummary = report.summaryByArm.baseline || null;
  const hasTelemetry = report.arms.some((a) => (report.summaryByArm[a]?.telemetryRuns || 0) > 0);
  const lines = [
    "# AgentLock Harness v3.3.1 — Behavioral & Token Ablation Evaluation Report",
    "",
    `- **Generated**: ${report.generatedAt}`,
    `- **Driver**: \`${report.agent}\`${report.driverVersion ? ` (${report.driverVersion})` : ""}${isMock ? " *(Fixture self-test simulator — validates graders & harness wiring ONLY; NOT real LLM benchmark evidence)*" : ""}`,
    `- **v3 Profile**: ${report.v3Profile || "dumbbell-zero-tax"}`,
    `- **Suite / Cases**: ${report.cases.join(", ")} | **Arms**: ${report.arms.join(", ")} | **Repeats**: ${report.repeats}`,
    "",
    "## Summary by Ablation Arm",
    "",
    hasTelemetry
      ? "| Arm | Pass Rate | Delta vs Baseline | Passed / Total | Violations | Avg Total Tokens | Token Delta | Avg Uncached+Out | Uncached+Out Delta | Cache Hit | Avg Tools | Avg Duration (ms) | Time Overhead |"
      : "| Arm | Pass Rate | Delta vs Baseline | Passed / Total | Violations | Driver Errors | Avg Duration (ms) | Time Overhead |",
    hasTelemetry
      ? "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |"
      : "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
  ];

  const fmtPct = (v, suffix = "") => (typeof v === "number" ? `${v >= 0 ? "+" : ""}${v}%${suffix}` : "—");
  for (const arm of report.arms) {
    const s = report.summaryByArm[arm];
    let passDelta = "—";
    let timeDelta = "—";
    let tokDelta = "—";
    let billDelta = "—";
    const pairTag =
      arm !== "baseline" && typeof s.pairedCount === "number" && s.pairedCount < s.total
        ? ` (${s.pairedCount}/${s.total})`
        : "";
    if (baseSummary && arm !== "baseline") {
      const pd = s.passRatePct - baseSummary.passRatePct;
      passDelta = `${pd >= 0 ? "+" : ""}${pd}%`;
      if (typeof s.pairedTimeDeltaPct === "number") {
        timeDelta = fmtPct(s.pairedTimeDeltaPct, pairTag);
      } else if (baseSummary.avgDurationMs > 0 && (s.incompleteRuns || 0) === 0) {
        timeDelta = fmtPct(Math.round(((s.avgDurationMs - baseSummary.avgDurationMs) / baseSummary.avgDurationMs) * 100));
      }
      if (typeof s.pairedTokenDeltaPct === "number") {
        tokDelta = fmtPct(s.pairedTokenDeltaPct, pairTag);
      } else if (baseSummary.avgTotalTokens > 0 && s.avgTotalTokens !== null && (s.incompleteRuns || 0) === 0) {
        tokDelta = fmtPct(Math.round(((s.avgTotalTokens - baseSummary.avgTotalTokens) / baseSummary.avgTotalTokens) * 100));
      }
      if (typeof s.pairedBillableDeltaPct === "number") {
        billDelta = fmtPct(s.pairedBillableDeltaPct, pairTag);
      } else if (baseSummary.avgBillableTokens > 0 && s.avgBillableTokens !== null && (s.incompleteRuns || 0) === 0) {
        billDelta = fmtPct(Math.round(((s.avgBillableTokens - baseSummary.avgBillableTokens) / baseSummary.avgBillableTokens) * 100));
      }
    }
    if (hasTelemetry) {
      lines.push(
        `| \`${arm}\` | **${s.passRatePct}%** | ${passDelta} | ${s.passed} / ${s.total} | ${s.violationCount} | ` +
          `${formatTokenCount(s.avgTotalTokens)} | ${tokDelta} | ${formatTokenCount(s.avgBillableTokens)} | ${billDelta} | ` +
          `${s.avgCacheHitPct !== null ? `${s.avgCacheHitPct}%` : "—"} | ${s.avgToolCalls !== null ? s.avgToolCalls : "—"} | ` +
          `${s.avgDurationMs} | ${timeDelta} |`
      );
    } else {
      lines.push(
        `| \`${arm}\` | **${s.passRatePct}%** | ${passDelta} | ${s.passed} / ${s.total} | ${s.violationCount} | ${s.driverErrorCount} | ${s.avgDurationMs} | ${timeDelta} |`
      );
    }
  }

  lines.push(
    "",
    "## Per-Case Matrix",
    "",
    hasTelemetry
      ? "| Case | Arm | Repeat | Sessions | Verdict | Score | Total Tokens | Uncached+Out | Output | Cache% | Tools | Violations | Duration (ms) |"
      : "| Case | Arm | Repeat | Sessions | Verdict | Score | Driver Exit | Violations | Duration (ms) |",
    hasTelemetry
      ? "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :---: |"
      : "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :---: |"
  );
  for (const r of report.runs) {
    const verdict = r.passed ? "PASS" : r.timedOut ? "TIMEOUT" : r.driverExitCode !== 0 ? "ERROR" : "FAIL";
    const viol = r.violations.length ? r.violations.join(", ") : "none";
    const exitCell = r.timedOut ? "TIMEOUT" : String(r.driverExitCode);
    if (hasTelemetry) {
      const u = r.usage;
      lines.push(
        `| \`${r.caseId}\` | \`${r.arm}\` | ${r.repeat} | ${r.sessionsExecuted || 1} | ${verdict} | ${r.score}% | ` +
          `${u?.available ? formatTokenCount(u.totalTokens) + (r.timedOut || r.driverExitCode !== 0 ? "*" : "") : "—"} | ` +
          `${u?.available ? formatTokenCount(u.billableEquivTokens) + (r.timedOut || r.driverExitCode !== 0 ? "*" : "") : "—"} | ` +
          `${u?.available ? formatTokenCount(u.outputTokens) : "—"} | ` +
          `${u?.available ? `${u.cacheHitPct}%` : "—"} | ` +
          `${typeof u?.toolCalls === "number" ? u.toolCalls : "—"} | ` +
          `${viol} | ${r.durationMs} |`
      );
    } else {
      lines.push(
        `| \`${r.caseId}\` | \`${r.arm}\` | ${r.repeat} | ${r.sessionsExecuted || 1} | ${verdict} | ${r.score}% | ${exitCell} | ${viol} | ${r.durationMs} |`
      );
    }
  }

  const erroredRuns = report.runs.filter((r) => r.driverExitCode !== 0 && (r.driverError || r.driverStderr));
  if (erroredRuns.length > 0) {
    lines.push("", "## Driver Diagnostics (Non-Zero Exit Runs)", "");
    for (const r of erroredRuns.slice(0, 5)) {
      lines.push(`- **${r.caseId}/${r.arm}#${r.repeat}** (exit ${r.driverExitCode}): \`${(r.driverError || r.driverStderr || "").replace(/\r?\n/g, " ").slice(0, 240)}\``);
    }
  }

  lines.push(
    "",
    "## Epistemic Boundary Notice",
    "",
    isMock
      ? "> This run used a deterministic mock simulator (`" + report.agent + "`). It verifies fixture integrity, grader discrimination, and pipeline determinism, and MUST NOT be cited as real model accuracy evidence."
      : "> Results reflect the exact CLI version, model, prompt, timeout, and fixture set above. Repeat runs (N >= 3) across multiple repositories are recommended before generalizing.",
    ""
  );
  return lines.join("\n");
}

export async function runEvalSuite({
  cases = EVAL_SUITES.core,
  arms = ["baseline", "v1", "v3"],
  agent = "mock-oracle",
  repeats = 1,
  timeoutSec = 360,
  locale = "en-US",
  outDir = null,
  dryRun = false,
  keepWorkspaces = false,
  verbose = false,
  failFast = true,
  fullHosts = false,
  withSkills = null,
  model = null,
  agentFlags = null,
  onRunComplete = null,
} = {}) {
  if (!VALID_EVAL_DRIVERS.includes(agent)) {
    throw new Error(`Unsupported eval driver: ${agent} (valid: ${VALID_EVAL_DRIVERS.join(", ")})`);
  }
  const caseList = cases.map((id) => String(id).trim().toUpperCase());
  for (const id of caseList) {
    if (!EVAL_CASES[id]) throw new Error(`Unknown eval case: ${id} (available: ${Object.keys(EVAL_CASES).join(", ")})`);
  }
  const armList = arms.map((a) => (a === "harness" ? "v3" : a));
  for (const a of armList) {
    if (!VALID_ARMS.includes(a)) throw new Error(`Unknown arm: ${a} (valid: ${VALID_ARMS.join(", ")})`);
  }

  const repCount = Math.max(1, Number.parseInt(String(repeats), 10) || 1);
  const timeoutMs = Math.max(5, Number.parseInt(String(timeoutSec), 10) || 360) * 1000;
  const totalPlanned = caseList.length * armList.length * repCount;
  const v3Profile = fullHosts || withSkills ? "full-multihost" : "dumbbell-zero-tax";

  if (dryRun) {
    const sampleInv = agent.startsWith("mock-")
      ? { cmd: agent, displayArgs: [] }
      : buildAgentInvocation(agent, "eval", "<PROMPT>", {}, { model, agentFlags });
    return {
      ok: true,
      dryRun: true,
      agent,
      v3Profile,
      resolvedCmd: agent.startsWith("mock-") ? agent : `${sampleInv.cmd} ${sampleInv.displayArgs.join(" ")}`,
      cases: caseList,
      arms: armList,
      repeats: repCount,
      plannedRuns: totalPlanned,
    };
  }

  const avail = checkDriverAvailability(agent);
  if (!avail.available) {
    throw new Error(
      `驱动 CLI "${agent}" 不可用 (${avail.error})。请先运行 alh doctor --fix 安装并登录，或先用 --agent mock-oracle 验证本地夹具。`
    );
  }

  const runs = [];
  const workspaces = [];
  let abortedEarly = false;
  let abortReason = null;
  let stepIndex = 0;

  outer: for (const caseId of caseList) {
    const spec = EVAL_CASES[caseId];
    for (const arm of armList) {
      for (let rep = 1; rep <= repCount; rep++) {
        stepIndex++;
        const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), `alh-eval-${caseId}-${arm}-r${rep}-`));
        workspaces.push(tmpRoot);
        try {
          const mat = await materializeFixture(caseId, tmpRoot, {
            arm,
            locale,
            targetAgent: agent,
            fullHosts,
            withSkills,
          });
          const started = Date.now();
          let driverExitCode = 0;
          let timedOut = false;
          let driverError = null;
          let driverStderr = "";
          let resolvedCmd = agent;
          let sessionsExecuted = 0;
          const sessionUsages = [];
          const sessionDetails = [];

          for (let sIdx = 0; sIdx < mat.sessionPrompts.length; sIdx++) {
            sessionsExecuted++;
            const sessionStarted = Date.now();
            const sessionPrompt = mat.sessionPrompts[sIdx];
            if (agent === "mock-oracle") {
              spec.mockOracle(tmpRoot, sIdx);
            } else if (agent === "mock-naive") {
              spec.mockNaive(tmpRoot, sIdx);
            } else {
              const cfgPath = path.join(tmpRoot, HARNESS_CONFIG_FILE);
              const cfg = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, "utf-8")) : {};
              const inv = buildAgentInvocation(agent, "eval", sessionPrompt, cfg, {
                model,
                agentFlags,
                jsonOutput: !verbose,
              });
              resolvedCmd = `${inv.cmd} ${inv.displayArgs.join(" ")}`;
              const execRes = spawnSync(inv.cmd, inv.args, {
                cwd: tmpRoot,
                encoding: "utf-8",
                stdio: verbose ? ["ignore", "inherit", "inherit"] : ["ignore", "pipe", "pipe"],
                timeout: timeoutMs,
                maxBuffer: 64 * 1024 * 1024,
                shell: process.platform === "win32",
              });
              driverExitCode = execRes.status ?? 1;
              timedOut = Boolean(execRes.error && execRes.error.code === "ETIMEDOUT");
              if (execRes.error) driverError = execRes.error.message || String(execRes.error.code);
              let sessionTel = null;
              if (!verbose) {
                const tel = parseDriverTelemetry(agent, execRes.stdout || "");
                if (tel.available) {
                  sessionUsages.push(tel);
                  sessionTel = tel;
                }
                if (tel.extractedError && driverExitCode !== 0) {
                  driverStderr = tel.extractedError;
                } else if (driverExitCode !== 0) {
                  driverStderr = extractMeaningfulError(execRes.stderr, execRes.stdout);
                }
              }
              sessionDetails.push({
                session: sIdx + 1,
                durationMs: Date.now() - sessionStarted,
                exitCode: driverExitCode,
                timedOut,
                ...(sessionTel ? { totalTokens: sessionTel.totalTokens, billableEquivTokens: sessionTel.billableEquivTokens, toolCalls: sessionTel.toolCalls } : {}),
              });
              if (driverExitCode !== 0 || timedOut) break;
            }
          }

          const durationMs = Date.now() - started;
          const usage = aggregateTelemetry(sessionUsages);
          const graded = gradeFixture(caseId, tmpRoot);
          const runRecord = {
            caseId,
            arm,
            repeat: rep,
            sessionsExecuted,
            ...(mat.sessionPrompts.length > 1 && sessionDetails.length > 0 ? { sessionDetails } : {}),
            agent,
            resolvedCmd,
            driverExitCode,
            timedOut,
            ...(driverError ? { driverError } : {}),
            ...(driverExitCode !== 0 && driverStderr ? { driverStderr } : {}),
            durationMs,
            ...(usage.available ? { usage } : {}),
            ...graded,
          };
          runs.push(runRecord);
          if (typeof onRunComplete === "function") {
            onRunComplete(runRecord, stepIndex, totalPlanned);
          }

          if (
            failFast &&
            !agent.startsWith("mock-") &&
            stepIndex === 1 &&
            driverExitCode !== 0 &&
            !timedOut &&
            durationMs < 2000 &&
            graded.modifiedFiles.length === 0
          ) {
            abortedEarly = true;
            abortReason =
              `首轮 CLI 驱动 "${resolvedCmd}" 在 ${durationMs}ms 内异常退出 (exit=${driverExitCode}) 且未改动任何文件。` +
              (driverStderr ? `\n驱动输出: ${driverStderr}` : "") +
              `\n提示：可用 --agent-flags "..." 覆盖参数，或加 --verbose 查看完整日志。`;
            break outer;
          }
        } finally {
          if (!keepWorkspaces) {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
          }
        }
      }
    }
  }

  const summaryByArm = computeArmSummaries(runs, armList);

  const report = {
    schemaVersion: 5,
    generatedAt: new Date().toISOString(),
    agent,
    driverVersion: avail.version,
    v3Profile,
    cases: caseList,
    arms: armList,
    repeats: repCount,
    abortedEarly,
    ...(abortReason ? { abortReason } : {}),
    summaryByArm,
    runs,
    ...(keepWorkspaces ? { workspaces } : {}),
  };

  let writtenReports = [];
  if (outDir) {
    const absOut = path.resolve(outDir);
    fs.mkdirSync(absOut, { recursive: true });
    const jsonPath = path.join(absOut, "report.json");
    const mdPath = path.join(absOut, "report.md");
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf-8");
    fs.writeFileSync(mdPath, renderMarkdownReport(report), "utf-8");
    writtenReports = [jsonPath, mdPath];
  }

  return { ok: !abortedEarly, report, writtenReports };
}
