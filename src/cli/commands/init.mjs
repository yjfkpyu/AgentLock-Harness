import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { banner, step, ok, warn, fail, info, c } from "../colors.mjs";
import { PromptSession } from "../prompt.mjs";
import {
  HARNESS_MODES,
  DOMAIN_PROFILES,
  HOST_PROFILES,
  CLI_AGENTS,
  AGENTS,
  TECH_STACKS,
  DEFAULT_AGENT_FLAGS,
  parseHostsOption,
} from "../../core/catalog.mjs";
import { detectEnvironment } from "../../core/detector.mjs";
import { installMissingTools } from "../../core/installer.mjs";
import { REPO_ROOT, HARNESS_MANIFEST_FILE, applyHarnessFiles } from "../../core/harness-writer.mjs";
import { compileRules } from "../../core/rules-compiler.mjs";
import { PKG_VERSION } from "../../core/version.mjs";
import { runHooks } from "./hooks.mjs";

async function loadV1Initializer(locale) {
  const modPath = path.join(REPO_ROOT, "templates", locale, "scripts", "init-docs.mjs");
  return import(pathToFileURL(modPath).href);
}

export async function runInit(flags = {}) {
  const nonInteractive = Boolean(flags.yes);
  const isUpdate = Boolean(flags.update);
  const dryRun = Boolean(flags.dryRun);
  const shouldWrite = !dryRun;
  const targetDir = path.resolve(flags.target || process.cwd());
  const locale = flags.locale === "en-US" ? "en-US" : "zh-CN";

  banner(
    isUpdate
      ? `AgentLock Harness v${PKG_VERSION} Update — 安全增量升级（保留用户文档与自定义配置）`
      : `AgentLock Harness v${PKG_VERSION} Init — 6 宿主双轴工程脚手架初始化向导`,
    `目标目录: ${targetDir} | 语言: ${locale}${dryRun ? " | 模式: DRY-RUN 预览" : ""}`
  );

  const prompt = new PromptSession(nonInteractive);
  try {
    step(1, 6, "选择执行工程方案（Harness Mode — 决定护栏、技能、循环与治理层级）");
    const modeChoices = Object.values(HARNESS_MODES).map((m) => ({
      value: m.id,
      label: locale === "en-US" ? m.enName : m.name,
      description: m.description,
    }));
    const modeId =
      flags.mode && HARNESS_MODES[flags.mode]
        ? flags.mode
        : await prompt.select("请选择 AI 研发工程模式:", modeChoices, 1);
    const mode = HARNESS_MODES[modeId];

    step(2, 6, "选择业务领域模板（Domain Profile — 继承自 AgentLock v1 七大领域配置）");
    const profileId =
      flags.profile && DOMAIN_PROFILES.some((p) => p.value === flags.profile)
        ? flags.profile
        : await prompt.select("请选择项目领域模板:", DOMAIN_PROFILES, 0);

    step(3, 6, "选择需要原生适配与规则编译的宿主（Claude / Codex / Gemini / Cursor / Copilot）");
    let hosts;
    if (flags.hosts) {
      hosts = parseHostsOption(flags.hosts);
    } else if (modeId === "docs-only") {
      hosts = ["claude", "codex", "gemini"];
    } else {
      const hostChoice = await prompt.select("请选择目标智能体宿主组合:", HOST_PROFILES, 0);
      hosts = parseHostsOption(hostChoice);
    }

    step(4, 6, "配置技术栈背压命令与异构双核模型");
    const stackId =
      flags.stack && TECH_STACKS.some((s) => s.value === flags.stack)
        ? flags.stack
        : await prompt.select(
            "选择项目技术栈（供 Stop Gate 与 Ralph 循环自动执行背压验证）:",
            TECH_STACKS.map((s) => ({ value: s.value, label: s.label })),
            0
          );
    const stack = TECH_STACKS.find((s) => s.value === stackId) || TECH_STACKS[0];

    let buildCmd = stack.buildCmd;
    let lintCmd = stack.lintCmd;
    let typecheckCmd = stack.typecheckCmd;
    let testCmd = stack.testCmd;
    if (stackId === "custom" && !nonInteractive) {
      buildCmd = await prompt.text("构建命令（可留空）", "");
      lintCmd = await prompt.text("静态检查 (Lint) 命令（可留空）", "");
      typecheckCmd = await prompt.text("类型检查命令（可留空）", "");
      testCmd = await prompt.text("单元测试命令（可留空）", "");
    }

    const primaryAgent =
      flags.primary ||
      (modeId === "docs-only" ? "claude" : await prompt.select("主战开发智能体:", AGENTS, 0));
    const reviewerChoices = AGENTS.filter((a) => a.value !== primaryAgent);
    const reviewerAgent =
      flags.reviewer ||
      (modeId === "docs-only" ? "codex" : await prompt.select("独立异构审查智能体:", reviewerChoices, 0));

    step(5, 6, "检测所选方案工具链并可选安全安装");
    const cliHostTools = hosts.filter((h) => CLI_AGENTS.includes(h));
    const recTools = [...new Set([...mode.recommendedTools, ...cliHostTools])];
    const env = detectEnvironment(recTools);
    const missing = env.tools.filter((t) => !t.installed);
    if (missing.length === 0) {
      ok("当前方案与终端宿主推荐工具链已全部就绪。");
    } else {
      warn(`缺失 ${missing.length} 项推荐工具: ${missing.map((m) => m.id).join(", ")}`);
      if (!nonInteractive && !dryRun) {
        const doInstall = await prompt.confirm("是否立即逐项确认并安装缺失工具？", false);
        if (doInstall) {
          await installMissingTools(missing, env.pkgManagers, { promptSession: prompt });
        } else {
          info(`稍后随时可运行: alh doctor --mode ${modeId} --fix`);
        }
      } else if (flags.autoInstall) {
        await installMissingTools(missing, env.pkgManagers, { dryRun });
      }
    }

    step(6, 6, "执行三层安全装配：v1 文档底座 + v2.2 多宿主 Harness + 路径级规则编译");
    const { initialize } = await loadV1Initializer(locale);
    const v1ManifestExists = fs.existsSync(path.join(targetDir, ".agentlock.json"));
    const useV1Update = isUpdate || v1ManifestExists;

    let v1Result;
    try {
      v1Result = initialize(targetDir, {
        profile: profileId,
        write: shouldWrite,
        update: useV1Update,
      });
    } catch (err) {
      fail(`v1 文档底座检查未通过，已安全中止: ${err.message}`);
      if (/Refusing to overwrite existing file/i.test(err.message)) {
        info("提示：若是存量老项目接入，推荐改用 alh adopt（自动无损探测并保留已有文档）！");
      }
      return { ok: false, error: err.message };
    }

    const v1Conflicts = (v1Result.changes || []).filter((r) => r.action === "conflict");
    if (v1Conflicts.length > 0) {
      fail(`v1 文档层检测到 ${v1Conflicts.length} 处冲突，已阻止覆盖:`);
      for (const row of v1Conflicts) console.log(`    - ${row.path} (${row.reason || "conflict"})`);
      return { ok: false, v1Result, harnessResult: null };
    }

    ok(
      `v1 文档底座${shouldWrite ? "已装配" : "预览完成"} | Profile: ${profileId} | ` +
        `写入 ${v1Result.writtenFiles?.length ?? 0} 份（已有项目事实文档与 SESSION 零覆盖）`
    );

    const vars = {
      PROJECT_NAME: flags.name || path.basename(targetDir),
      LOCALE: locale,
      MODE_ID: mode.id,
      MODE_NAME: locale === "en-US" ? mode.enName : mode.name,
      PROFILE_ID: profileId,
      HOSTS_JSON: JSON.stringify(hosts),
      INCLUDE_SKILLS_JSON: JSON.stringify(!Boolean(flags.noSkills || flags.lean)),
      TECH_STACK: stack.label,
      STACK_ID: stack.value,
      MARKER_FILES_JSON: JSON.stringify(stack.markerFiles),
      PRIMARY_AGENT: primaryAgent,
      REVIEWER_AGENT: reviewerAgent,
      AGENT_FLAGS_JSON: JSON.stringify(DEFAULT_AGENT_FLAGS, null, 2).replace(/\n/g, "\n  "),
      BUILD_CMD: buildCmd,
      LINT_CMD: lintCmd,
      TYPECHECK_CMD: typecheckCmd,
      TEST_CMD: testCmd,
    };

    const harnessResult = applyHarnessFiles(targetDir, modeId, vars, {
      locale,
      hosts,
      includeSkills: !Boolean(flags.noSkills || flags.lean),
      write: shouldWrite,
      update: isUpdate || fs.existsSync(path.join(targetDir, HARNESS_MANIFEST_FILE)),
      force: Boolean(flags.force),
    });

    if (harnessResult.conflicts.length > 0) {
      fail(`v2 Harness 层检测到 ${harnessResult.conflicts.length} 处冲突，已阻止覆盖:`);
      for (const cf of harnessResult.conflicts) console.log(`    - ${cf.path} (${cf.reason})`);
      return { ok: false, v1Result, harnessResult };
    }

    if (modeId === "docs-only") {
      info("已选择 docs-only 经典模式：跳过 v2 Hooks / Skills / 多宿主规则编译器。");
    } else {
      ok(
        `v2.2 多宿主 Harness 层${shouldWrite ? "已装配" : "预览完成"} | Mode: ${modeId} | ` +
          `Hosts: [${harnessResult.hosts.join(", ")}] | 写入 ${harnessResult.writtenFiles.length} 份`
      );
      if (shouldWrite) {
        const compiled = compileRules(targetDir, { hosts: harnessResult.hosts, write: true, clean: true });
        ok(`路径级规则自动编译完成 | 源规则 ${compiled.ruleCount} 条 -> 宿主产物 ${compiled.written.length + compiled.unchanged.length} 份`);
      }
    }

    if (shouldWrite && modeId !== "docs-only" && fs.existsSync(path.join(targetDir, ".git"))) {
      const wantGitHooks =
        Boolean(flags.installGitHooks) ||
        (!nonInteractive && (await prompt.confirm("检测到 Git 仓库，是否同时安装跨工具通用 Git Hooks 兜底门禁 (pre-commit / pre-push)？", true)));
      if (wantGitHooks) {
        runHooks("install", { target: targetDir });
      }
    }

    console.log("");
    if (dryRun) {
      info("当前为 --dry-run 预览模式，未写入目标目录。去掉 --dry-run 即可正式落盘。");
    } else {
      ok(c.green(`AgentLock Harness v${PKG_VERSION} 工程脚手架初始化成功！`));
      info("推荐下一步:");
      console.log(`    1. 完善 ${c.bold("AGENTS.md")} 与 ${c.bold("docs/00-context.md")} 中的真实入口与约束`);
      console.log(`    2. 运行 ${c.bold(`alh verify "${targetDir}"`)} 验证文档契约 + 规则零漂移 + 多宿主护栏`);
      if (modeId !== "docs-only") {
        console.log(`    3. 新增局部规范至 ${c.bold(".agentlock-harness/rules/*.md")} 后运行 ${c.bold(`alh rules compile "${targetDir}"`)}`);
      }
    }
    console.log("");
    return { ok: true, modeId, profileId, locale, hosts: harnessResult.hosts, v1Result, harnessResult };
  } finally {
    prompt.close();
  }
}
