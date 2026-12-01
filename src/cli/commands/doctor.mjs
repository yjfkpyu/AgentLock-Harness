import { banner, ok, warn, info, c } from "../colors.mjs";
import { PromptSession } from "../prompt.mjs";
import { HARNESS_MODES } from "../../core/catalog.mjs";
import { detectEnvironment } from "../../core/detector.mjs";
import { installMissingTools } from "../../core/installer.mjs";

export async function runDoctor(flags = {}) {
  const modeId = flags.mode && HARNESS_MODES[flags.mode] ? flags.mode : null;
  const filterIds = modeId
    ? [...new Set([...HARNESS_MODES[modeId].recommendedTools, ...HARNESS_MODES[modeId].optionalTools])]
    : null;

  banner(
    "AgentLock Harness Doctor — 开发环境与 AI 工具链自检",
    modeId ? `校验方案: ${HARNESS_MODES[modeId].name}` : "全量探测核心运行时、Docker 沙箱与主流 AI 编程 CLI"
  );

  const env = detectEnvironment(filterIds);
  info(`平台: ${c.bold(env.platform)} (${env.arch}) | Node: ${c.bold(env.nodeVersion)}`);
  console.log("");

  const recSet = modeId ? new Set(HARNESS_MODES[modeId].recommendedTools) : new Set(["git", "node", "pnpm", "claude"]);
  const missingRec = [];

  for (const tool of env.tools) {
    const tag = recSet.has(tool.id) ? c.cyan("[推荐]") : c.dim("[可选]");
    if (tool.installed) {
      ok(`${tool.name.padEnd(20)} ${tag} ${c.dim(tool.version)}`);
    } else {
      warn(`${tool.name.padEnd(20)} ${tag} 未检测到 — 参考安装: ${c.dim(tool.installCmd)}`);
      if (recSet.has(tool.id) || flags.all) missingRec.push(tool);
    }
  }

  console.log("");
  if (missingRec.length === 0) {
    ok(c.green("推荐工具链已全部就绪！"));
    return { env, missing: [] };
  }

  if (flags.fix || flags.dryRun) {
    const promptSession = flags.yes || flags.dryRun ? null : new PromptSession(false);
    try {
      await installMissingTools(missingRec, env.pkgManagers, {
        dryRun: Boolean(flags.dryRun),
        promptSession,
      });
    } finally {
      if (promptSession) promptSession.close();
    }
  } else {
    info(`检测到 ${missingRec.length} 项推荐工具缺失。可运行 ${c.bold("alh doctor --fix")} 安全安装（加 ${c.bold("--dry-run")} 仅预览）。`);
  }

  return { env, missing: missingRec };
}
