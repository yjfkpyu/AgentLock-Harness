import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { banner, step, ok, warn, fail, info, c } from "../colors.mjs";
import { HARNESS_MODES, DEFAULT_AGENT_FLAGS, CLI_AGENTS, parseHostsOption } from "../../core/catalog.mjs";
import {
  VALID_DOCS_STRATEGIES,
  scanRepository,
  renderAdoptedContextMd,
  renderAdoptReportMd,
  planLegacyDocsArchive,
  executeLegacyDocsArchive,
  excludeArchiveInDocsConfig,
  renderMigrationPlanMd,
  seedMigrationTasks,
} from "../../core/adopt.mjs";
import { detectEnvironment } from "../../core/detector.mjs";
import { installMissingTools } from "../../core/installer.mjs";
import {
  REPO_ROOT,
  HARNESS_DIR,
  HARNESS_MANIFEST_FILE,
  HARNESS_CONFIG_FILE,
  applyHarnessFiles,
  assertSafeDestination,
  sha256,
} from "../../core/harness-writer.mjs";
import { compileRules } from "../../core/rules-compiler.mjs";
import { PKG_VERSION } from "../../core/version.mjs";
import { runHooks } from "./hooks.mjs";

async function loadV1Initializer(locale) {
  const modPath = path.join(REPO_ROOT, "templates", locale, "scripts", "init-docs.mjs");
  return import(pathToFileURL(modPath).href);
}

function resolveLeanHosts(scan, env) {
  const detected = new Set();
  for (const f of scan.existingAiFiles || []) {
    if (f.startsWith(".claude") || f === "CLAUDE.md") detected.add("claude");
    if (f.startsWith(".codex")) detected.add("codex");
    if (f.startsWith(".gemini") || f === "GEMINI.md") detected.add("gemini");
    if (f.startsWith(".cursor")) detected.add("cursor");
    if (f.includes("copilot") || f.startsWith(".github/instructions")) detected.add("copilot");
  }
  if (detected.size === 0 && env?.tools) {
    for (const t of env.tools) {
      if (t.installed && CLI_AGENTS.includes(t.id)) detected.add(t.id);
    }
  }
  return detected.size > 0 ? [...detected] : ["codex", "claude"];
}

export async function runAdopt(flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const locale = flags.locale === "en-US" ? "en-US" : "zh-CN";
  const dryRun = Boolean(flags.dryRun);
  const shouldWrite = !dryRun;
  const jsonMode = Boolean(flags.json);
  const leanMode = Boolean(flags.lean);
  const modeId = flags.mode && HARNESS_MODES[flags.mode] ? flags.mode : "dual-core";
  const docsStrategy = VALID_DOCS_STRATEGIES.includes(flags.docsStrategy) ? flags.docsStrategy : "thin-route";
  const confirmArchive = Boolean(flags.confirmArchive);

  const scan = scanRepository(targetDir);
  const envCheck = flags.skipEnvCheck ? null : detectEnvironment(["git", "node", "claude", "codex", "gemini"]);
  const installedCliAgents = envCheck ? envCheck.tools.filter((t) => t.installed && CLI_AGENTS.includes(t.id)).map((t) => t.id) : [];

  const profileId =
    flags.profile ||
    (docsStrategy === "archive-switch" ? scan.stackSuggestedProfile || "minimal" : scan.suggestedProfile || "minimal");
  const hosts = flags.hosts
    ? parseHostsOption(flags.hosts)
    : leanMode
      ? resolveLeanHosts(scan, envCheck)
      : scan.suggestedHosts;
  const includeSkills = flags.withSkills ? true : Boolean(flags.noSkills || leanMode) ? false : true;

  const primaryAgent = flags.primary || installedCliAgents[0] || (hosts.includes("codex") ? "codex" : "claude");
  const reviewerAgent =
    flags.reviewer ||
    installedCliAgents.find((a) => a !== primaryAgent) ||
    (primaryAgent === "codex" ? "claude" : "codex");

  if (!jsonMode) {
    banner(
      `AgentLock Harness v${PKG_VERSION} Adopt — 智能存量探测、规范自举与无损接入`,
      `目标目录: ${targetDir} | 模式: ${modeId}${leanMode ? " (哑铃零税 --lean)" : ""} | 语言: ${locale}${dryRun ? " | DRY-RUN 预览" : ""}`
    );
    step(1, 4, "只读扫描存量仓库技术栈、规范资产、命令与既有 AI 配置");
    ok(`识别技术栈: ${c.bold(scan.detectedStacks.map((s) => s.label).join(" + ") || "Custom")}${scan.monorepo ? " (Monorepo)" : ""}`);
    ok(`探测目录入口: ${scan.entryDirs.join(", ") || "(未发现标准目录)"}`);
    if (scan.specDiscovery?.hasExistingSpecs) {
      ok(`发现既有规范资产: ${c.bold(scan.specDiscovery.specFiles.join(", "))}（已登记至工程路由优先遵循）`);
    } else {
      info(`未检测到既有 SPEC/ADR/OpenAPI：已自动启用内置零依赖 ${c.bold("alh change")} 轻量契约流（归档时自动沉淀至 SPEC.md）。`);
    }
    ok(`推荐命令 (待核验): test="${scan.commands.test || "-"}" | lint="${scan.commands.lint || "-"}" | typecheck="${scan.commands.typecheck || "-"}"`);
    ok(`目标宿主: [${hosts.join(", ")}] | L2 Skills: ${includeSkills ? "启用" : "零税精简 (--no-skills)"} | 推荐 Profile: ${c.bold(profileId)}`);
  }

  // Step 2: Safe v1 documentation core adoption (dual strategy: thin-route vs archive-switch)
  let v1Mode = "initialized";
  let archivePlan = null;
  let archiveResult = null;
  let migrationTasks = [];
  let migrationPlanPath = null;
  const v1ManifestExists = fs.existsSync(path.join(targetDir, ".agentlock.json"));
  const hasUntrackedCoreDocs =
    !v1ManifestExists &&
    ["AGENTS.md", "SESSION.md", "docs/00-context.md", "docs/README.md"].some((f) => fs.existsSync(path.join(targetDir, f)));

  if (!jsonMode) step(2, 4, "安全装配 v1 文档契约底座与确定性 Harness 护栏");

  if (docsStrategy === "archive-switch") {
    archivePlan = planLegacyDocsArchive(targetDir, { profileId, locale });
    if (!archivePlan.ok) {
      if (!jsonMode) fail(archivePlan.reason);
      return { ok: false, error: archivePlan.reason, docsStrategy, archivePlan, scan };
    }
    if (shouldWrite && !confirmArchive) {
      const msg =
        "archive-switch 会移动既有文档至 docs/legacy-archive/，存在更改历史链接的风险。请先预览 (--dry-run) 后显式传入 --confirm-archive 确认执行。";
      if (!jsonMode) fail(msg);
      return { ok: false, error: msg, docsStrategy, archivePlan, scan };
    }

    v1Mode = "archived-and-switched";
    if (shouldWrite) {
      archiveResult = executeLegacyDocsArchive(targetDir, archivePlan);
      const { initialize } = await loadV1Initializer(locale);
      const v1SeedContextPath = path.join(REPO_ROOT, "templates", locale, "docs/00-context.md");
      const v1SeedContextHash = sha256(fs.readFileSync(v1SeedContextPath, "utf-8").replace(/\r\n/g, "\n"));
      initialize(targetDir, { profile: profileId, write: true, update: false });

      if (archiveResult.moved.length > 0) {
        excludeArchiveInDocsConfig(targetDir, archiveResult.archiveDir);
      }

      const targetContextPath = path.join(targetDir, "docs/00-context.md");
      if (fs.existsSync(targetContextPath)) {
        const curHash = sha256(fs.readFileSync(targetContextPath, "utf-8").replace(/\r\n/g, "\n"));
        if (curHash === v1SeedContextHash) {
          const adoptedContext = renderAdoptedContextMd(scan, locale, {
            archiveDir: archiveResult.moved.length > 0 ? archiveResult.archiveDir : null,
          });
          fs.writeFileSync(targetContextPath, adoptedContext, "utf-8");
        }
      }

      if (archiveResult.moved.length > 0) {
        migrationPlanPath = `${HARNESS_DIR}/MIGRATION_PLAN.md`;
        const planAbs = assertSafeDestination(targetDir, migrationPlanPath);
        fs.mkdirSync(path.dirname(planAbs), { recursive: true });
        fs.writeFileSync(
          planAbs,
          renderMigrationPlanMd({
            projectName: scan.projectName,
            archiveDir: archiveResult.archiveDir,
            archivedDocFiles: archiveResult.archivedDocFiles,
            profileId,
            profileDocs: archivePlan.profileDocs,
            locale,
          }),
          "utf-8"
        );

        migrationTasks = seedMigrationTasks(targetDir, {
          archiveDir: archiveResult.archiveDir,
          profileDocs: archivePlan.profileDocs,
          locale,
        });
      }

      if (!jsonMode) {
        ok(
          `已将 ${archiveResult.moved.length} 项既有文档/目录安全归档至 ${c.bold(archiveResult.archiveDir)}（并自动加入 docs.config.json 排除列表）。`
        );
        ok(`已生成双向蒸馏迁移指南 ${c.bold(migrationPlanPath)} 与 ${migrationTasks.length} 项 DAG 迁移任务。`);
      }
    } else if (!jsonMode) {
      info(
        `[DRY-RUN] 归档切换预览：将移动 ${archivePlan.moves.length} 项至 ${archivePlan.archiveDir}/，` +
          `新建 Profile=${profileId}（${archivePlan.profileDocs.length} 份专题骨架）与 ${archivePlan.plannedTasks.length} 项 DAG 蒸馏任务。`
      );
    }
  } else if (hasUntrackedCoreDocs) {
    v1Mode = "preserved-existing";
    if (!jsonMode) {
      warn("检测到未纳管的既有文档（AGENTS.md / SESSION.md / docs/），已严格保留零覆盖，生成 ADOPT_REPORT.md 辅助合并。");
    }
    if (shouldWrite) {
      const reportPath = assertSafeDestination(targetDir, `${HARNESS_DIR}/ADOPT_REPORT.md`);
      fs.mkdirSync(path.dirname(reportPath), { recursive: true });
      fs.writeFileSync(reportPath, renderAdoptReportMd(scan, locale), "utf-8");
    }
  } else {
    const { initialize } = await loadV1Initializer(locale);
    const v1SeedContextPath = path.join(REPO_ROOT, "templates", locale, "docs/00-context.md");
    const v1SeedContextHash = sha256(fs.readFileSync(v1SeedContextPath, "utf-8").replace(/\r\n/g, "\n"));

    const v1Result = initialize(targetDir, {
      profile: profileId,
      write: shouldWrite,
      update: v1ManifestExists,
    });
    v1Mode = v1ManifestExists ? "updated" : "initialized";

    const targetContextPath = path.join(targetDir, "docs/00-context.md");
    if (shouldWrite && fs.existsSync(targetContextPath)) {
      const curHash = sha256(fs.readFileSync(targetContextPath, "utf-8").replace(/\r\n/g, "\n"));
      if (curHash === v1SeedContextHash) {
        const adoptedContext = renderAdoptedContextMd(scan, locale);
        fs.writeFileSync(targetContextPath, adoptedContext, "utf-8");
        if (!jsonMode) ok("已将探测到的真实入口、规范路由与候选命令自动填入 docs/00-context.md（status: Unverified，严守 80 行/2200 字符预算）。");
      } else if (!jsonMode) {
        info("保留用户已编辑的 docs/00-context.md（未覆盖）。");
      }
    } else if (!jsonMode) {
      ok(`v1 文档底座预览完成 (Profile: ${profileId}, 变更 ${v1Result.changes?.length ?? 0} 项)`);
    }
  }

  const vars = {
    PROJECT_NAME: scan.projectName,
    LOCALE: locale,
    MODE_ID: modeId,
    MODE_NAME: HARNESS_MODES[modeId].name,
    PROFILE_ID: profileId,
    HOSTS_JSON: JSON.stringify(hosts),
    INCLUDE_SKILLS_JSON: JSON.stringify(includeSkills),
    TECH_STACK: scan.primaryStack.label,
    STACK_ID: scan.primaryStack.id,
    MARKER_FILES_JSON: JSON.stringify(scan.markerFiles),
    PRIMARY_AGENT: primaryAgent,
    REVIEWER_AGENT: reviewerAgent,
    AGENT_FLAGS_JSON: JSON.stringify(DEFAULT_AGENT_FLAGS, null, 2).replace(/\n/g, "\n  "),
    BUILD_CMD: scan.commands.build,
    LINT_CMD: scan.commands.lint,
    TYPECHECK_CMD: scan.commands.typecheck,
    TEST_CMD: scan.commands.test,
  };

  const harnessUpdate = fs.existsSync(path.join(targetDir, HARNESS_MANIFEST_FILE));
  const harnessResult = applyHarnessFiles(targetDir, modeId, vars, {
    locale,
    hosts,
    includeSkills,
    write: shouldWrite,
    update: harnessUpdate,
    force: Boolean(flags.force),
  });

  if (harnessResult.conflicts.length > 0) {
    if (jsonMode) {
      console.log(JSON.stringify({ ok: false, scan, v1Mode, harnessResult }, null, 2));
    } else {
      fail(`Harness 层存在 ${harnessResult.conflicts.length} 处冲突，已安全中止:`);
      for (const cf of harnessResult.conflicts) console.log(`    - ${cf.path} (${cf.reason})`);
    }
    return { ok: false, scan, v1Mode, harnessResult };
  }

  if (shouldWrite && harnessUpdate && modeId !== "docs-only") {
    const cfgPath = path.join(targetDir, HARNESS_CONFIG_FILE);
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
      let changed = false;
      for (const k of ["build", "lint", "typecheck", "test"]) {
        if ((!cfg.commands?.[k] || !cfg.commands[k].trim()) && scan.commands[k]) {
          cfg.commands = cfg.commands || {};
          cfg.commands[k] = scan.commands[k];
          changed = true;
        }
      }
      if (changed) fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf-8");
    }
  }

  // Step 3: Compile single-source path-scoped rules across all selected hosts
  if (!jsonMode) step(3, 4, "编译单一规则源 (.agentlock-harness/rules/) 到全部已选宿主");
  let rulesResult = null;
  if (modeId !== "docs-only") {
    if (dryRun && !fs.existsSync(path.join(targetDir, `${HARNESS_DIR}/rules`))) {
      rulesResult = { ok: true, dryRun: true, hosts, ruleCount: 2, plannedStarterRules: ["00-testing-integrity.md", "01-security-boundaries.md"], written: [], unchanged: [], removed: [] };
      if (!jsonMode) {
        ok(`[DRY-RUN] 正式接入后将自动植入 2 条起步路径级规则并编译至 [${hosts.join(", ")}]`);
      }
    } else {
      rulesResult = compileRules(targetDir, { hosts, write: shouldWrite, clean: true });
      if (!jsonMode) {
        ok(
          `路径级规则编译${shouldWrite ? "完成" : "预览"} | 源规则 ${rulesResult.ruleCount} 条 | ` +
            `写入 ${rulesResult.written.length} 份 | 未变 ${rulesResult.unchanged.length} 份`
        );
      }
    }
  }

  // Step 4: Auto-activate Universal Git Hooks & check local CLI toolchain readiness
  if (!jsonMode) step(4, 4, "激活通用 Git 硬门禁并体检本机 AI 工具链");
  let gitHooksStatus = "skipped";
  if (modeId !== "docs-only" && scan.isGitRepo && !flags.noGitHooks) {
    if (shouldWrite) {
      const hRes = runHooks("install", { target: targetDir, force: Boolean(flags.force), quiet: jsonMode });
      gitHooksStatus = hRes.ok ? "installed" : "preserved-custom";
    } else {
      gitHooksStatus = "planned";
      if (!jsonMode) ok("[DRY-RUN] 正式接入时将自动挂载本地 Git Hooks 兜底门禁（可传 --no-git-hooks 关闭）。");
    }
  } else if (!jsonMode && !scan.isGitRepo) {
    info("当前目录尚未初始化 Git 仓库，跳过 Git Hooks 挂载（执行 git init 后运行 alh hooks install 即可启用）。");
  }

  const missingTools = [];
  if (envCheck) {
    const neededIds = new Set(["git", "node", ...hosts.filter((h) => CLI_AGENTS.includes(h))]);
    for (const t of envCheck.tools) {
      if (neededIds.has(t.id) && !t.installed) {
        missingTools.push({ id: t.id, name: t.name, installCmd: t.installCmd });
      }
    }
    if (!jsonMode) {
      if (missingTools.length === 0) {
        ok("本机核心工具链与已选 CLI 宿主均已就绪。");
      } else {
        for (const mt of missingTools) {
          warn(`本机未检测到 ${mt.name} — 建议安装: ${c.dim(mt.installCmd)}`);
        }
        if (!flags.fix) {
          info(`提示：运行 ${c.bold("alh doctor --fix")} 或在接入时加 ${c.bold("--fix")} 可自动安装缺失工具。`);
        }
      }
    }
    if (flags.fix && missingTools.length > 0) {
      await installMissingTools(missingTools, envCheck.pkgManagers, { dryRun });
    }
  }

  if (!jsonMode && !scan.commands.test) {
    warn("未在项目中探测到自动化测试命令 (commands.test 为空)：请在 agentlock-harness.json 中补全测试命令以激活代码背压拦截。");
  }

  const summary = {
    ok: true,
    dryRun,
    leanMode,
    includeSkills,
    docsStrategy,
    v1Mode,
    modeId,
    profileId,
    hosts,
    gitHooksStatus,
    specDiscovery: scan.specDiscovery,
    missingTools,
    archivePlan,
    archiveResult,
    migrationPlanPath,
    migrationTasks,
    scan,
    harnessWritten: harnessResult.writtenFiles,
    harnessPlanned: harnessResult.actions
      .filter((a) => a.action === "create" || a.action === "update")
      .map((a) => a.path),
    rulesResult,
  };

  if (jsonMode && !flags.silent) {
    console.log(JSON.stringify(summary, null, 2));
  } else if (!jsonMode) {
    console.log("");
    ok(c.green(dryRun ? "存量项目接入预览完成（--dry-run 未写入文件）。" : "存量项目智能无损接入完成！"));
    info(`建议运行 ${c.bold(`alh verify "${targetDir}"`)} 核验文档契约、规范状态、规则零漂移与护栏状态。`);
    console.log("");
  }
  return summary;
}
