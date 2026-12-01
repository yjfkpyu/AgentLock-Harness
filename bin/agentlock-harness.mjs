#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runInit } from "../src/cli/commands/init.mjs";
import { runAdopt } from "../src/cli/commands/adopt.mjs";
import { runRules } from "../src/cli/commands/rules.mjs";
import { runTask } from "../src/cli/commands/task.mjs";
import { runChange } from "../src/cli/commands/change.mjs";
import { runStats } from "../src/cli/commands/stats.mjs";
import { runEval } from "../src/cli/commands/eval.mjs";
import { runDoctor } from "../src/cli/commands/doctor.mjs";
import { runVerify } from "../src/cli/commands/verify.mjs";
import { runRalph } from "../src/cli/commands/ralph.mjs";
import { runHooks } from "../src/cli/commands/hooks.mjs";
import { runUi } from "../src/cli/commands/ui.mjs";
import { runDocPassthrough, runCrossReview } from "../src/cli/commands/passthrough.mjs";
import { c } from "../src/cli/colors.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf-8"));

const BOOLEAN_FLAGS = new Set([
  "yes",
  "help",
  "version",
  "dryRun",
  "strict",
  "runChecks",
  "fix",
  "all",
  "force",
  "update",
  "autoInstall",
  "installGitHooks",
  "noClean",
  "archived",
  "keepWorkspaces",
  "verbose",
  "noFailFast",
  "noSkills",
  "withSkills",
  "fullHosts",
  "lean",
  "noGitHooks",
  "noSyncSpec",
  "skipEnvCheck",
  "confirmArchive",
  "noOpen",
  "json",
]);

const TASK_ACTIONS_WITH_ARG = new Set(["add", "claim", "release", "block", "done"]);
const CHANGE_ACTIONS_WITH_SLUG = new Set(["new", "status", "verify", "archive"]);
const EVAL_ACTIONS_WITH_CASE = new Set(["scaffold", "grade"]);

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      const rawKey = eqIdx === -1 ? arg.slice(2) : arg.slice(2, eqIdx);
      const key = rawKey.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      if (eqIdx !== -1) {
        const val = arg.slice(eqIdx + 1);
        flags[key] = BOOLEAN_FLAGS.has(key) ? val !== "false" && val !== "0" : val;
      } else if (BOOLEAN_FLAGS.has(key)) {
        flags[key] = true;
      } else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith("-")) {
        flags[key] = argv[++i];
      } else {
        flags[key] = true;
      }
    } else if (arg === "-y") {
      flags.yes = true;
    } else if (arg === "-h") {
      flags.help = true;
    } else if (arg === "-v") {
      flags.version = true;
    } else {
      positional.push(arg);
    }
  }

  const command = positional[0] || "help";
  if (command === "hooks") {
    flags.hooksAction = positional[1] || "status";
    if (!flags.target && positional[2]) flags.target = positional[2];
  } else if (command === "rules") {
    flags.rulesAction = positional[1] || "check";
    if (!flags.target && positional[2]) flags.target = positional[2];
  } else if (command === "task") {
    flags.taskAction = positional[1] || "list";
    const explicitTaskArg = flags.taskAction === "add" ? Boolean(flags.title) : Boolean(flags.id);
    if (TASK_ACTIONS_WITH_ARG.has(flags.taskAction) && !explicitTaskArg) {
      if (positional[2]) flags.taskArg = positional[2];
      if (!flags.target && positional[3]) flags.target = positional[3];
    } else if (!flags.target && positional[2]) {
      flags.target = positional[2];
    }
  } else if (command === "change") {
    flags.changeAction = positional[1] || "list";
    if (CHANGE_ACTIONS_WITH_SLUG.has(flags.changeAction) && !flags.slug) {
      if (positional[2]) flags.changeSlug = positional[2];
      if (!flags.target && positional[3]) flags.target = positional[3];
    } else if (!flags.target && positional[2]) {
      flags.target = positional[2];
    }
  } else if (command === "eval") {
    flags.evalAction = positional[1] || "list";
    if (EVAL_ACTIONS_WITH_CASE.has(flags.evalAction) && !flags.case) {
      if (positional[2]) flags.evalCase = positional[2];
      if (!flags.target && positional[3]) flags.target = positional[3];
    } else if (!flags.target && positional[2]) {
      flags.target = positional[2];
    }
  } else if (!flags.target && positional[1]) {
    flags.target = positional[1];
  }
  return { command, positional, flags };
}

function showHelp() {
  console.log(`
${c.bold(c.cyan(`AgentLock Harness v${PKG.version}`))} (${c.dim("agentlock-harness / alh")})
零依赖 6 宿主 Agentic & Harness Engineering 平台（集成文档治理、存量接入、路径级规则编译、DAG 任务账本、轻量变更流、可观测性与行为消融评测引擎）

${c.bold("核心命令:")}
  ${c.cyan("ui [dir] [--port 4318] [--no-open]")}             零依赖本地 Web 控制台（127.0.0.1 + 防 CSRF Token）
  ${c.cyan("adopt [dir]")}                                    存量老项目零填表自动探测与无损接入
  ${c.cyan("init [dir]")} / ${c.cyan("update [dir]")}                      双轴初始化 / 安全增量升级
  ${c.cyan("rules <compile|check|list> [dir]")}               单源路径级规则编译器（6 宿主零漂移同步）
  ${c.cyan("task <add|list|ready|claim|done|block|release|graph>")} 零依赖 DAG 任务账本 + 原子文件锁认领
  ${c.cyan("change <new|list|status|verify|archive>")}        轻量 Brownfield 双文件变更流（delta + acceptance）
  ${c.cyan("eval <list|run|scaffold|grade>")}                 可执行 E03–E15 行为基准与「裸跑 vs v1 vs v3」消融评测引擎
  ${c.cyan("stats [dir] [--days N]")}                         统一护栏拦截、Ralph 良率与任务吞吐可观测性面板
  ${c.cyan("hooks <install|status|uninstall> [dir]")}         管理跨工具通用 Git Hooks 兜底门禁
  ${c.cyan("doctor")} / ${c.cyan("verify [dir]")} / ${c.cyan("review [dir]")} / ${c.cyan("ralph [dir]")} 环境体检 / 确定性校验 / 异构只读审校 / 自治循环
  ${c.cyan("find")} / ${c.cyan("map")}                                     调用 v1 有界只读文档检索 / 代码影响反查

${c.bold("v3.0 评测快速示例:")}
  alh eval list
  alh eval run --agent mock-oracle --compare baseline,v1,v3 --out ./eval-report
  alh eval run --suite frontier --agent codex --compare baseline,v1,v3 --out ./bench-codex-frontier
  alh eval scaffold E08 ./manual-e08 --arm v3
  alh eval grade E08 ./manual-e08
`);
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const sub = rawArgs[0];
  if (sub === "find") process.exit(runDocPassthrough("doc-find.mjs", rawArgs.slice(1)));
  if (sub === "map") process.exit(runDocPassthrough("doc-map.mjs", rawArgs.slice(1)));

  const { command, flags } = parseArgs(rawArgs);
  if (flags.version) {
    console.log(PKG.version);
    process.exit(0);
  }
  if (flags.help || command === "help") {
    showHelp();
    process.exit(0);
  }

  switch (command) {
    case "init": {
      const res = await runInit(flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "adopt": {
      const res = await runAdopt(flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "update": {
      const res = await runInit({ ...flags, update: true });
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "rules": {
      const res = runRules(flags.rulesAction, flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "task": {
      const res = runTask(flags.taskAction, flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "change": {
      const res = runChange(flags.changeAction, flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "eval": {
      const res = await runEval(flags.evalAction, flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "stats": {
      const res = runStats(flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "hooks": {
      const res = runHooks(flags.hooksAction, flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "ui": {
      const res = await runUi(flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "doctor":
      await runDoctor(flags);
      break;
    case "verify": {
      const res = await runVerify(flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "ralph": {
      const res = runRalph(flags);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case "review":
      process.exit(runCrossReview(flags));
      break;
    default:
      console.error(c.red(`未知命令: ${command}`));
      showHelp();
      process.exit(1);
  }
}

const isDirectRun =
  process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isDirectRun) {
  main().catch((err) => {
    console.error(c.red(`执行异常: ${err.message}`));
    process.exit(1);
  });
}
