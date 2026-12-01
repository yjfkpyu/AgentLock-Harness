/**
 * AgentLock Harness v3.5.0 — UI Backend Service Layer
 *
 * Strictly reuses `src/core/*` and `src/cli/commands/*` without duplicating business logic.
 * Zero third-party dependencies. Never writes UI files into target repositories.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { PKG_VERSION } from "../core/version.mjs";
import {
  HARNESS_MODES,
  DOMAIN_PROFILES,
  VALID_HOSTS,
  CLI_AGENTS,
  AGENTS,
  TECH_STACKS,
  parseHostsOption,
} from "../core/catalog.mjs";
import { scanRepository, discoverSpecs, getProfileDocs, VALID_DOCS_STRATEGIES } from "../core/adopt.mjs";
import { detectEnvironment } from "../core/detector.mjs";
import { resolveInstallCommand } from "../core/installer.mjs";
import {
  REPO_ROOT,
  HARNESS_CONFIG_FILE,
  HARNESS_DIR,
  assertSafeDestination,
} from "../core/harness-writer.mjs";
import { checkRulesDrift, compileRules, loadSourceRules } from "../core/rules-compiler.mjs";
import {
  CHANGES_DIR_REL,
  validateSlug,
  createChange,
  inspectChange,
  listChanges,
  archiveChange,
} from "../core/change-flow.mjs";
import {
  readLedger,
  hasDependencyCycle,
  computeReadyTasks,
  addTask,
  claimTask,
  releaseTask,
  blockTask,
  completeTask,
} from "../core/task-ledger.mjs";
import { computeStats } from "../core/audit.mjs";
import { detectWorkingTreeDocDrift } from "../core/doc-drift.mjs";
import { EVAL_CASES, EVAL_SUITES } from "../core/eval-fixtures.mjs";
import {
  VALID_ARMS,
  VALID_EVAL_DRIVERS,
  checkDriverAvailability,
  runEvalSuite,
} from "../core/eval-runner.mjs";
import { runAdopt } from "../cli/commands/adopt.mjs";
import { runInit } from "../cli/commands/init.mjs";
import { runHooks } from "../cli/commands/hooks.mjs";

const CLI_BIN = path.join(REPO_ROOT, "bin/agentlock-harness.mjs");

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]/g;

export function stripAnsi(text) {
  return String(text || "").replace(ANSI_RE, "");
}

function cleanChildEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

export function validateWorkspaceDir(rawPath) {
  if (!rawPath || typeof rawPath !== "string") {
    throw new Error("Workspace path is required.");
  }
  const trimmed = rawPath.trim();
  if (!trimmed) throw new Error("Workspace path cannot be empty.");
  const resolved = path.resolve(trimmed);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Directory does not exist: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`Path is not a directory: ${resolved}`);
  }
  return resolved;
}

async function loadV1Validator() {
  const modPath = path.join(REPO_ROOT, "templates/zh-CN/scripts/validate-docs.mjs");
  return import(pathToFileURL(modPath).href);
}

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
}

export function classifyDirectory(targetDir) {
  const entries = fs.readdirSync(targetDir).filter((name) => name !== ".DS_Store");
  const nonGitEntries = entries.filter((name) => name !== ".git");
  const hasHarness = fs.existsSync(path.join(targetDir, HARNESS_CONFIG_FILE));
  const hasV1 = fs.existsSync(path.join(targetDir, ".agentlock.json")) || fs.existsSync(path.join(targetDir, "docs.config.json"));
  const isEmpty = nonGitEntries.length === 0;
  return {
    isEmpty,
    hasHarness,
    hasV1,
    hasGit: entries.includes(".git"),
    kind: hasHarness ? "adopted" : isEmpty ? "empty" : "brownfield",
    entryCount: nonGitEntries.length,
  };
}

function readEntryBudgets(targetDir, explicitLocale = null) {
  const docsCfg = readJsonSafe(path.join(targetDir, "docs.config.json"));
  const cfgBudgets = docsCfg?.entryBudgets || {};
  const baseLines = {
    "AGENTS.md": 50,
    "SESSION.md": 60,
    "docs/00-context.md": 80,
  };
  const zhChars = {
    "AGENTS.md": 1400,
    "SESSION.md": 1800,
    "docs/00-context.md": 2200,
  };
  const enChars = {
    "AGENTS.md": 3600,
    "SESSION.md": 4000,
    "docs/00-context.md": 4400,
  };

  return Object.keys(baseLines).map((relPath) => {
    const absPath = path.join(targetDir, relPath);
    const exists = fs.existsSync(absPath);
    const content = exists ? fs.readFileSync(absPath, "utf-8") : "";
    const inferredLocale =
      docsCfg?.locale ||
      explicitLocale ||
      (exists && !/[\u3400-\u9fff]/.test(content) ? "en-US" : "zh-CN");
    const isEn = inferredLocale === "en-US";
    const maxLines = cfgBudgets[relPath]?.lines || cfgBudgets[relPath]?.maxLines || baseLines[relPath];
    const maxChars =
      cfgBudgets[relPath]?.characters ||
      cfgBudgets[relPath]?.maxChars ||
      (isEn ? enChars[relPath] : zhChars[relPath]);

    if (!exists) {
      return {
        path: relPath,
        exists: false,
        detectedLocale: inferredLocale,
        lines: 0,
        chars: 0,
        maxLines,
        maxChars,
        lineRatio: 0,
        charRatio: 0,
        status: "missing",
      };
    }
    const lines = content === "" ? 0 : content.replace(/\r\n/g, "\n").split("\n").length;
    const chars = [...content].length;
    const lineRatio = Number((lines / maxLines).toFixed(3));
    const charRatio = Number((chars / maxChars).toFixed(3));
    const worst = Math.max(lineRatio, charRatio);
    const status = worst > 1 ? "over" : worst >= 0.85 ? "warn" : "ok";
    return {
      path: relPath,
      exists: true,
      detectedLocale: inferredLocale,
      lines,
      chars,
      maxLines,
      maxChars,
      lineRatio,
      charRatio,
      status,
    };
  });
}

export function getWorkspaceMeta(targetDir) {
  const dirInfo = classifyDirectory(targetDir);
  const harnessCfg = readJsonSafe(path.join(targetDir, HARNESS_CONFIG_FILE));
  const scan = scanRepository(targetDir);
  return {
    version: PKG_VERSION,
    workspace: targetDir,
    workspaceName: path.basename(targetDir) || targetDir,
    dirInfo,
    harnessConfig: harnessCfg,
    scan,
    catalog: {
      modes: Object.values(HARNESS_MODES),
      profiles: DOMAIN_PROFILES.map((p) => ({
        ...p,
        docs: getProfileDocs(p.value, harnessCfg?.locale || "zh-CN"),
      })),
      docsStrategies: VALID_DOCS_STRATEGIES,
      hosts: VALID_HOSTS,
      cliAgents: CLI_AGENTS,
      agents: AGENTS,
      stacks: TECH_STACKS,
    },
  };
}

export async function getHealthSnapshot(targetDir) {
  const dirInfo = classifyDirectory(targetDir);
  const harnessCfg = readJsonSafe(path.join(targetDir, HARNESS_CONFIG_FILE));
  const explicitLocale = harnessCfg?.locale === "en-US" || harnessCfg?.locale === "zh-CN" ? harnessCfg.locale : null;
  const budgets = readEntryBudgets(targetDir, explicitLocale);
  const specDiscovery = discoverSpecs(targetDir);
  const scan = scanRepository(targetDir);
  const isAdopted = Boolean(dirInfo.hasHarness || dirInfo.hasV1);

  // 1. v1 document validation (only for repos that actually adopted v1 docs.config.json / .agentlock.json)
  let v1Docs = { checked: false, files: 0, errors: [], warnings: [] };
  const hasV1Config = fs.existsSync(path.join(targetDir, "docs.config.json"));
  const hasV1Manifest = fs.existsSync(path.join(targetDir, ".agentlock.json"));
  if (hasV1Config || hasV1Manifest) {
    try {
      const { validate } = await loadV1Validator();
      const res = validate(targetDir, { mode: "project" });
      v1Docs = {
        checked: true,
        files: res.files,
        errors: res.errors || [],
        warnings: res.warnings || [],
      };
    } catch (err) {
      v1Docs = {
        checked: true,
        files: 0,
        errors: [err.message],
        warnings: [],
      };
    }
  }

  // 2. Rules drift status
  const hosts = Array.isArray(harnessCfg?.hosts) ? harnessCfg.hosts : null;
  let rules = { sourceCount: 0, ok: true, driftCount: 0, missing: [], drifted: [], stale: [], sources: [] };
  try {
    const sourceRules = loadSourceRules(targetDir);
    if (sourceRules.length > 0 && harnessCfg?.mode !== "docs-only") {
      const drift = checkRulesDrift(targetDir, { hosts });
      rules = {
        sourceCount: sourceRules.length,
        ok: drift.ok,
        driftCount: drift.missing.length + drift.drifted.length + drift.stale.length,
        missing: drift.missing,
        drifted: drift.drifted,
        stale: drift.stale,
        sources: sourceRules.map((r) => ({
          id: r.id,
          relPath: r.relPath,
          alwaysApply: r.alwaysApply,
          globs: r.globs,
        })),
      };
    }
  } catch (err) {
    rules = { ...rules, ok: false, error: err.message };
  }

  // 3. Git Hooks status
  const hooks = runHooks("status", { target: targetDir, quiet: true });

  // 4. Changes & Tasks summary
  const changes = listWorkspaceChanges(targetDir);
  const ledger = readLedger(targetDir);
  const readyTasks = computeReadyTasks(ledger.tasks);
  let hasCycle = false;
  for (const t of ledger.tasks) {
    if (hasDependencyCycle(ledger.tasks, t.id, t.dependsOn || [])) {
      hasCycle = true;
      break;
    }
  }

  // 5. Audit telemetry stats & working-tree doc-code drift
  const stats = computeStats(targetDir);
  const docDrift = await detectWorkingTreeDocDrift(targetDir);

  // 6. Build explicit, de-duplicated diagnostics list (no black-box counts)
  const critical = [];
  const advisory = [];

  for (const err of v1Docs.errors) {
    critical.push({ category: "v1-docs", message: err });
  }
  if (!rules.ok) {
    const parts = [
      ...(rules.missing || []).map((p) => `missing: ${p}`),
      ...(rules.drifted || []).map((p) => `drifted: ${p}`),
      ...(rules.stale || []).map((p) => `stale: ${p}`),
    ];
    critical.push({
      category: "rules",
      message: rules.error || `Rule drift detected (${parts.slice(0, 4).join(", ")})`,
    });
  }
  if (hasCycle) {
    critical.push({ category: "tasks", message: "DAG task ledger contains a dependency cycle (.agentlock-harness/tasks.json)" });
  }

  for (const w of v1Docs.warnings) {
    advisory.push({ category: "v1-docs", message: w });
  }

  // Entry budgets are advisory (per AgentLock v1 rule); avoid duplicating budget warnings already in v1Docs.warnings
  const v1WarnJoined = v1Docs.warnings.join("\n");
  for (const b of budgets) {
    if (!b.exists) continue;
    if (b.status === "over" && !v1WarnJoined.includes(`${b.path}:`)) {
      advisory.push({
        category: "budget",
        message: `${b.path}: exceeds entry budget (${b.lines}/${b.maxLines}L, ${b.chars}/${b.maxChars}C)`,
      });
    } else if (b.status === "warn" && !v1WarnJoined.includes(`${b.path}:`)) {
      advisory.push({
        category: "budget",
        message: `${b.path}: approaching entry budget (${b.lines}/${b.maxLines}L, ${b.chars}/${b.maxChars}C)`,
      });
    }
  }

  const activeChangesWithPendingAc = changes.active.filter((ch) => !ch.readyToArchive);
  for (const ch of activeChangesWithPendingAc) {
    advisory.push({
      category: "changes",
      message: `Active change "${ch.slug}" has ${ch.acceptance.open} unchecked acceptance item(s)`,
    });
  }
  if (harnessCfg && harnessCfg.mode !== "docs-only" && !harnessCfg.commands?.test) {
    advisory.push({
      category: "backpressure",
      message: "agentlock-harness.json commands.test is empty (code test backpressure inactive)",
    });
  }
  for (const d of docDrift.staleDocs) {
    advisory.push({
      category: "doc-drift",
      message: `${d.document} may be stale (code edited: ${d.matchedCodeFiles.join(", ")})`,
    });
  }

  const level = !isAdopted
    ? "unadopted"
    : critical.length > 0
      ? "error"
      : advisory.length > 0
        ? "warn"
        : "healthy";

  return {
    version: PKG_VERSION,
    workspace: targetDir,
    dirInfo,
    harnessConfig: harnessCfg,
    detectedStacks: scan.detectedStacks,
    budgets,
    v1Docs,
    docDrift,
    specDiscovery,
    rules,
    hooks,
    changesSummary: {
      activeCount: changes.active.length,
      archivedCount: changes.archived.length,
      pendingAcCount: activeChangesWithPendingAc.length,
    },
    tasksSummary: {
      total: ledger.tasks.length,
      ready: readyTasks.length,
      inProgress: ledger.tasks.filter((t) => t.status === "in_progress").length,
      done: ledger.tasks.filter((t) => t.status === "done").length,
      blocked: ledger.tasks.filter((t) => t.status === "blocked").length,
      hasCycle,
    },
    stats,
    diagnostics: {
      critical,
      advisory,
    },
    summaryStatus: {
      level,
      criticalIssues: critical.length,
      advisoryIssues: advisory.length,
    },
  };
}

export function getDoctorReport(modeId = null) {
  const filterIds = modeId && HARNESS_MODES[modeId] ? HARNESS_MODES[modeId].recommendedTools : null;
  const env = detectEnvironment(filterIds);
  return {
    ...env,
    tools: env.tools.map((t) => ({
      ...t,
      resolvedInstallCmd: resolveInstallCommand(t, env.pkgManagers),
    })),
  };
}

export function installSingleTool(toolId, { dryRun = false } = {}) {
  const env = detectEnvironment([toolId]);
  const tool = env.tools[0];
  if (!tool) {
    throw new Error(`Unknown tool id: ${toolId}`);
  }
  if (tool.installed) {
    return { ok: true, alreadyInstalled: true, toolId, version: tool.version };
  }
  const cmd = resolveInstallCommand(tool, env.pkgManagers);
  if (!cmd) {
    throw new Error(`No automatic install command configured for "${toolId}" on ${process.platform}.`);
  }
  if (dryRun) {
    return { ok: true, dryRun: true, toolId, command: cmd };
  }
  const res = spawnSync(cmd, {
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf-8",
    maxBuffer: 16 * 1024 * 1024,
    env: cleanChildEnv(),
    timeout: 180_000,
  });
  return {
    ok: res.status === 0,
    toolId,
    command: cmd,
    exitCode: res.status,
    stdout: stripAnsi(res.stdout || "").slice(-4000),
    stderr: stripAnsi(res.stderr || "").slice(-4000),
  };
}

export function buildAdoptCliCommand(targetDir, opts = {}) {
  const parts = ["alh", "adopt", `"${targetDir}"`];
  if (opts.lean !== false) parts.push("--lean");
  if (opts.mode && opts.mode !== "dual-core") parts.push("--mode", opts.mode);
  if (opts.profile) parts.push("--profile", opts.profile);
  if (opts.docsStrategy === "archive-switch") {
    parts.push("--docs-strategy", "archive-switch");
    if (!opts.dryRun && opts.confirmArchive) parts.push("--confirm-archive");
  }
  if (opts.locale === "en-US") parts.push("--locale", "en-US");
  if (Array.isArray(opts.hosts) && opts.hosts.length > 0) parts.push("--hosts", opts.hosts.join(","));
  if (opts.withSkills) parts.push("--with-skills");
  if (opts.noGitHooks) parts.push("--no-git-hooks");
  if (opts.dryRun) parts.push("--dry-run");
  return parts.join(" ");
}

export function buildInitCliCommand(targetDir, opts = {}) {
  const parts = ["alh", "init", `"${targetDir}"`];
  parts.push("--mode", opts.mode || "dual-core");
  parts.push("--profile", opts.profile || "minimal");
  parts.push("--stack", opts.stack || "node-ts");
  if (opts.locale === "en-US") parts.push("--locale", "en-US");
  if (Array.isArray(opts.hosts) && opts.hosts.length > 0) parts.push("--hosts", opts.hosts.join(","));
  if (opts.lean !== false) parts.push("--lean");
  if (opts.installGitHooks) parts.push("--install-git-hooks");
  if (opts.dryRun) parts.push("--dry-run");
  parts.push("-y");
  return parts.join(" ");
}

export async function runAdoptAction(targetDir, opts = {}, { dryRun = true } = {}) {
  const hosts = Array.isArray(opts.hosts) && opts.hosts.length > 0 ? parseHostsOption(opts.hosts.join(",")) : undefined;
  const docsStrategy = VALID_DOCS_STRATEGIES.includes(opts.docsStrategy) ? opts.docsStrategy : "thin-route";
  const flags = {
    target: targetDir,
    locale: opts.locale === "en-US" ? "en-US" : "zh-CN",
    mode: opts.mode || "dual-core",
    profile: opts.profile || undefined,
    docsStrategy,
    confirmArchive: Boolean(opts.confirmArchive),
    hosts: hosts ? hosts.join(",") : undefined,
    lean: opts.lean !== false,
    withSkills: Boolean(opts.withSkills),
    noGitHooks: Boolean(opts.noGitHooks),
    force: Boolean(opts.force),
    skipEnvCheck: Boolean(opts.skipEnvCheck),
    dryRun,
    json: true,
    silent: true,
  };
  const summary = await runAdopt(flags);
  return {
    ...summary,
    cliCommand: buildAdoptCliCommand(targetDir, { ...opts, docsStrategy, hosts: summary.hosts || hosts, dryRun }),
  };
}

export async function runInitAction(targetDir, opts = {}, { dryRun = false } = {}) {
  const hosts = Array.isArray(opts.hosts) && opts.hosts.length > 0 ? parseHostsOption(opts.hosts.join(",")) : ["codex"];
  // Silence stdout during in-process runInit call
  const origLog = console.log;
  const origErr = console.error;
  const logs = [];
  console.log = (...args) => logs.push(stripAnsi(args.join(" ")));
  console.error = (...args) => logs.push(stripAnsi(args.join(" ")));
  try {
    const result = await runInit({
      target: targetDir,
      yes: true,
      dryRun,
      locale: opts.locale === "en-US" ? "en-US" : "zh-CN",
      mode: opts.mode || "dual-core",
      profile: opts.profile || "minimal",
      stack: opts.stack || "node-ts",
      hosts: hosts.join(","),
      lean: opts.lean !== false,
      noSkills: opts.lean !== false && !opts.withSkills,
      installGitHooks: Boolean(opts.installGitHooks),
      primary: opts.primary || undefined,
      reviewer: opts.reviewer || undefined,
      force: Boolean(opts.force),
    });
    return {
      ...result,
      logs,
      cliCommand: buildInitCliCommand(targetDir, { ...opts, hosts, dryRun }),
    };
  } finally {
    console.log = origLog;
    console.error = origErr;
  }
}

export function compileWorkspaceRules(targetDir) {
  const cfg = readJsonSafe(path.join(targetDir, HARNESS_CONFIG_FILE));
  const hosts = Array.isArray(cfg?.hosts) ? cfg.hosts : null;
  const res = compileRules(targetDir, { hosts, write: true, clean: true });
  return {
    ok: true,
    ...res,
    cliCommand: `alh rules compile "${targetDir}"`,
  };
}

export function toggleWorkspaceHooks(targetDir, { enable, force = false } = {}) {
  const action = enable ? "install" : "uninstall";
  const res = runHooks(action, { target: targetDir, force: Boolean(force), quiet: true });
  return {
    ...res,
    action,
    status: runHooks("status", { target: targetDir, quiet: true }),
    cliCommand: `alh hooks ${action} "${targetDir}"`,
  };
}

export function parseAcceptanceChecklist(markdown) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const items = [];
  lines.forEach((line, idx) => {
    const m = line.match(/^(\s*-\s+\[)([ xX])(\]\s*)(.*)$/);
    if (m) {
      items.push({
        lineIndex: idx,
        checked: m[2].toLowerCase() === "x",
        text: m[4].trim(),
      });
    }
  });
  return items;
}

function normalizeAcceptance(acc) {
  const done = acc?.done ?? 0;
  const open = acc?.open ?? 0;
  return { done, open, checked: done, total: done + open };
}

export function readChangeDetail(targetDir, rawSlug) {
  const slug = validateSlug(rawSlug);
  const inspected = inspectChange(targetDir, slug);
  const changeDir = assertSafeDestination(targetDir, `${CHANGES_DIR_REL}/${slug}`);
  const deltaPath = path.join(changeDir, "delta.md");
  const accPath = path.join(changeDir, "acceptance.md");
  const delta = fs.existsSync(deltaPath) ? fs.readFileSync(deltaPath, "utf-8") : "";
  const acceptance = fs.existsSync(accPath) ? fs.readFileSync(accPath, "utf-8") : "";
  return {
    ...inspected,
    acceptance: normalizeAcceptance(inspected.acceptance),
    delta,
    acceptanceText: acceptance,
    checklist: parseAcceptanceChecklist(acceptance),
  };
}

export function saveChangeDetail(targetDir, rawSlug, { delta, acceptance, toggleLineIndex, checked } = {}) {
  const slug = validateSlug(rawSlug);
  inspectChange(targetDir, slug);
  const changeDir = assertSafeDestination(targetDir, `${CHANGES_DIR_REL}/${slug}`);
  const deltaPath = path.join(changeDir, "delta.md");
  const accPath = path.join(changeDir, "acceptance.md");

  if (typeof delta === "string") {
    fs.writeFileSync(deltaPath, delta, "utf-8");
  }
  if (typeof acceptance === "string") {
    fs.writeFileSync(accPath, acceptance, "utf-8");
  } else if (Number.isInteger(toggleLineIndex) && fs.existsSync(accPath)) {
    const lines = fs.readFileSync(accPath, "utf-8").replace(/\r\n/g, "\n").split("\n");
    if (toggleLineIndex >= 0 && toggleLineIndex < lines.length) {
      lines[toggleLineIndex] = lines[toggleLineIndex].replace(
        /^(\s*-\s+\[)([ xX])(\])/,
        (_, p1, cur, p3) => {
          const next = typeof checked === "boolean" ? (checked ? "x" : " ") : cur === " " ? "x" : " ";
          return `${p1}${next}${p3}`;
        }
      );
      fs.writeFileSync(accPath, lines.join("\n"), "utf-8");
    }
  }
  return readChangeDetail(targetDir, slug);
}

export function createWorkspaceChange(targetDir, { slug, title = "", locale = "zh-CN" } = {}) {
  const res = createChange(targetDir, slug, { title, locale });
  return {
    ...res,
    detail: readChangeDetail(targetDir, res.slug),
    cliCommand: `alh change new ${res.slug}${title ? ` --title "${title.replace(/"/g, '\\"')}"` : ""}`,
  };
}

export function archiveWorkspaceChange(targetDir, slug, { force = false, syncSpec = true } = {}) {
  const res = archiveChange(targetDir, slug, { force: Boolean(force), syncSpec: syncSpec !== false });
  return {
    ...res,
    cliCommand: `alh change archive ${validateSlug(slug)}${syncSpec === false ? " --no-sync-spec" : ""}${force ? " --force" : ""}`,
  };
}

export function listWorkspaceChanges(targetDir) {
  const listed = listChanges(targetDir, { includeArchived: true });
  return {
    active: (listed.active || []).map((c) => ({ ...c, acceptance: normalizeAcceptance(c.acceptance) })),
    archived: listed.archived || [],
  };
}

export function getWorkspaceTasks(targetDir) {
  const ledger = readLedger(targetDir);
  const ready = computeReadyTasks(ledger.tasks);
  const readyIds = new Set(ready.map((t) => t.id));
  let hasCycle = false;
  for (const t of ledger.tasks) {
    if (hasDependencyCycle(ledger.tasks, t.id, t.dependsOn || [])) {
      hasCycle = true;
      break;
    }
  }
  return {
    tasks: ledger.tasks.map((t) => ({
      ...t,
      isReady: readyIds.has(t.id),
    })),
    readyCount: ready.length,
    hasCycle,
  };
}

export function createWorkspaceTask(targetDir, { title, priority = "P1", dependsOn = [], change = null } = {}) {
  const deps = Array.isArray(dependsOn)
    ? dependsOn.map((d) => String(d).trim()).filter(Boolean)
    : String(dependsOn || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  const task = addTask(targetDir, { title, priority, dependsOn: deps, change: change || null });
  return {
    ok: true,
    task,
    cliCommand: `alh task add "${String(title || "").replace(/"/g, '\\"')}" --priority ${priority}${deps.length ? ` --depends ${deps.join(",")}` : ""}`,
  };
}

export function performTaskAction(targetDir, id, action, payload = {}) {
  let task;
  if (action === "claim") {
    task = claimTask(targetDir, id, { owner: payload.owner || "ui-user", force: Boolean(payload.force) });
  } else if (action === "done") {
    task = completeTask(targetDir, id, { evidence: payload.evidence || "" });
  } else if (action === "release") {
    task = releaseTask(targetDir, id);
  } else if (action === "block") {
    task = blockTask(targetDir, id, { reason: payload.reason || "" });
  } else {
    throw new Error(`Unsupported task action: ${action}`);
  }
  return {
    ok: true,
    task,
    cliCommand: `alh task ${action} ${id}`,
  };
}

export function getEvalCatalog() {
  const cases = Object.values(EVAL_CASES).map((cs) => ({
    id: cs.id,
    category: cs.category,
    title: cs.title,
    zhTitle: cs.zhTitle,
    description: cs.description,
  }));
  const drivers = VALID_EVAL_DRIVERS.map((id) => ({
    id,
    ...checkDriverAvailability(id),
    isSimulator: id.startsWith("mock-"),
  }));
  return {
    suites: EVAL_SUITES,
    arms: VALID_ARMS,
    cases,
    drivers,
  };
}

export function listLocalEvalReports(targetDir) {
  const candidates = [];
  const searchDirs = [
    path.join(targetDir, HARNESS_DIR, "eval-reports"),
    path.join(targetDir, "eval-reports"),
    path.join(REPO_ROOT, "tmp"),
  ];
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isFile() && ent.name.endsWith(".json") && ent.name.includes("report")) {
        candidates.push(full);
      } else if (ent.isDirectory()) {
        const nested = path.join(full, "report.json");
        if (fs.existsSync(nested)) candidates.push(nested);
      }
    }
  }
  const seen = new Set();
  const reports = [];
  for (const filePath of candidates) {
    const resolved = path.resolve(filePath);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    const data = readJsonSafe(resolved);
    if (!data || !Array.isArray(data.runs)) continue;
    const stat = fs.statSync(resolved);
    reports.push({
      id: Buffer.from(resolved).toString("base64url"),
      path: resolved,
      name: path.basename(path.dirname(resolved)) + "/" + path.basename(resolved),
      mtime: stat.mtime.toISOString(),
      agent: data.agent,
      cases: data.cases || [],
      arms: data.arms || [],
      isSimulator: Boolean(data.isSimulator || String(data.agent || "").startsWith("mock-")),
      report: data,
    });
  }
  reports.sort((a, b) => b.mtime.localeCompare(a.mtime));
  return reports.slice(0, 20);
}

export function spawnCliStream(args, { cwd = REPO_ROOT } = {}, onEvent = () => {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI_BIN, ...args], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: cleanChildEnv(),
    });
    let stdoutBuf = "";
    let stderrBuf = "";

    const emitLines = (streamName, chunk) => {
      const text = stripAnsi(chunk.toString("utf-8"));
      if (streamName === "stdout") stdoutBuf += text;
      else stderrBuf += text;
      for (const line of text.split(/\r?\n/)) {
        if (line.length > 0) onEvent({ type: "log", stream: streamName, line });
      }
    };

    child.stdout.on("data", (d) => emitLines("stdout", d));
    child.stderr.on("data", (d) => emitLines("stderr", d));

    child.on("error", (err) => {
      onEvent({ type: "error", message: err.message });
      resolve({ ok: false, exitCode: 1, error: err.message });
    });

    child.on("close", (code) => {
      resolve({
        ok: code === 0,
        exitCode: code ?? 1,
        stdout: stdoutBuf.slice(-24000),
        stderr: stderrBuf.slice(-12000),
      });
    });
  });
}

export async function runEvalStream(opts = {}, onEvent = () => {}) {
  const suiteKey = opts.suite && EVAL_SUITES[opts.suite] ? opts.suite : "core";
  const cases = Array.isArray(opts.cases) && opts.cases.length > 0 ? opts.cases : EVAL_SUITES[suiteKey];
  const arms = Array.isArray(opts.arms) && opts.arms.length > 0 ? opts.arms : ["baseline", "v1", "v3"];
  const agent = VALID_EVAL_DRIVERS.includes(opts.agent) ? opts.agent : "mock-oracle";
  const repeats = Math.max(1, Math.min(3, Number.parseInt(opts.repeats || 1, 10) || 1));

  const cliCommand = `alh eval run --suite ${suiteKey} --agent ${agent} --compare ${arms.join(",")}${repeats > 1 ? ` --repeats ${repeats}` : ""}`;
  onEvent({
    type: "start",
    suite: suiteKey,
    cases,
    arms,
    agent,
    repeats,
    totalRuns: cases.length * arms.length * repeats,
    cliCommand,
  });

  const result = await runEvalSuite({
    cases,
    arms,
    agent,
    repeats,
    timeoutSec: Math.max(30, Math.min(600, Number.parseInt(opts.timeout || 360, 10) || 360)),
    locale: opts.locale === "zh-CN" ? "zh-CN" : "en-US",
    onRunComplete: (runRecord, index, total) => {
      onEvent({ type: "progress", index, total, run: runRecord });
    },
  });

  return {
    ...result,
    cliCommand,
  };
}
