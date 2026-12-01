import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { banner, ok, warn, fail, info, c } from "../colors.mjs";
import { HARNESS_DIR } from "../../core/harness-writer.mjs";

const EXPECTED_HOOKS_PATH = `${HARNESS_DIR}/git-hooks`;

function isGitRepo(targetDir) {
  const res = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: targetDir, encoding: "utf-8" });
  return res.status === 0 && (res.stdout || "").trim() === "true";
}

function getCurrentHooksPath(targetDir) {
  const res = spawnSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: targetDir, encoding: "utf-8" });
  return res.status === 0 ? (res.stdout || "").trim() : "";
}

export function runHooks(action = "status", flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const dryRun = Boolean(flags.dryRun);
  const force = Boolean(flags.force);
  const quiet = Boolean(flags.quiet);

  if (!quiet) banner(`AgentLock Harness Git Hooks — ${action}`, `目标目录: ${targetDir}`);

  if (!isGitRepo(targetDir)) {
    if (!quiet) fail("目标目录不是有效的 Git 仓库（未检测到 .git）。请先执行 git init。");
    return { ok: false, reason: "not-a-git-repo" };
  }

  const current = getCurrentHooksPath(targetDir);
  const hooksDir = path.join(targetDir, EXPECTED_HOOKS_PATH);

  if (action === "status") {
    if (current === EXPECTED_HOOKS_PATH) {
      if (!quiet) ok(`通用 Git Hooks 兜底门禁已启用: core.hooksPath = ${c.bold(current)}`);
    } else if (current) {
      if (!quiet) warn(`当前仓库使用了自定义 core.hooksPath = ${c.bold(current)}（未指向 ${EXPECTED_HOOKS_PATH}）`);
    } else {
      if (!quiet) info(`当前未启用 AgentLock Harness Git Hooks。可运行 ${c.bold("alh hooks install")} 开启跨工具提交/推送硬门禁。`);
    }
    return { ok: true, currentHooksPath: current, active: current === EXPECTED_HOOKS_PATH };
  }

  if (action === "install") {
    if (!fs.existsSync(path.join(hooksDir, "pre-commit"))) {
      if (!quiet) fail(`未找到 ${EXPECTED_HOOKS_PATH}/pre-commit，请先以 dual-core 及以上模式初始化项目。`);
      return { ok: false, reason: "missing-hooks-dir" };
    }
    if (current && current !== EXPECTED_HOOKS_PATH && !force) {
      if (!quiet) warn(`检测到已有自定义 core.hooksPath = "${current}"。为保护现有钩子（如 Husky / Lefthook），已拒绝覆盖。`);
      if (!quiet) info(`如需强制替换请加 --force，或将 ${EXPECTED_HOOKS_PATH}/pre-commit 串联进你现有的 Git Hook 中。`);
      return { ok: false, reason: "existing-custom-hooks-path" };
    }
    if (dryRun) {
      if (!quiet) info(`[DRY-RUN] 将执行: git config --local core.hooksPath ${EXPECTED_HOOKS_PATH}`);
      return { ok: true, dryRun: true };
    }
    const setRes = spawnSync("git", ["config", "--local", "core.hooksPath", EXPECTED_HOOKS_PATH], {
      cwd: targetDir,
      encoding: "utf-8",
    });
    if (setRes.status !== 0) {
      if (!quiet) fail(`设置 core.hooksPath 失败: ${setRes.stderr || ""}`);
      return { ok: false };
    }
    if (!quiet) ok(`已启用跨所有 AI 编程工具的通用 Git Hooks 兜底门禁 (${EXPECTED_HOOKS_PATH})！`);
    if (!quiet) info("pre-commit: 校验暂存敏感路径/企业审批门禁 + 入口预算 + v1 文档结构");
    if (!quiet) info("pre-push:   校验完整代码测试背压 (stop-gate.mjs)");
    return { ok: true, installed: true };
  }

  if (action === "uninstall") {
    if (current !== EXPECTED_HOOKS_PATH) {
      if (!quiet) warn(`当前 core.hooksPath 为 "${current || "(默认)"}", 并非由 AgentLock Harness 接管，未做修改。`);
      return { ok: true, changed: false };
    }
    if (dryRun) {
      if (!quiet) info("[DRY-RUN] 将执行: git config --local --unset core.hooksPath");
      return { ok: true, dryRun: true };
    }
    const unsetRes = spawnSync("git", ["config", "--local", "--unset", "core.hooksPath"], {
      cwd: targetDir,
      encoding: "utf-8",
    });
    if (unsetRes.status !== 0) {
      if (!quiet) fail(`卸载 core.hooksPath 失败: ${unsetRes.stderr || ""}`);
      return { ok: false };
    }
    if (!quiet) ok("已安全卸载 AgentLock Harness Git Hooks，恢复仓库默认 Git Hooks 配置。");
    return { ok: true, uninstalled: true };
  }

  if (!quiet) fail(`未知 hooks 子命令: ${action}（支持: install | status | uninstall）`);
  return { ok: false };
}
