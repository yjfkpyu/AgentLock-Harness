import { spawnSync } from "node:child_process";
import { ok, warn, fail, info } from "../cli/colors.mjs";

export function resolveInstallCommand(tool, pkgManagers) {
  let cmd = tool.installCmd;
  if (cmd.startsWith("pnpm add -g ") && !pkgManagers.pnpm && pkgManagers.npm) {
    cmd = cmd.replace("pnpm add -g ", "npm install -g ");
  }
  return cmd;
}

export async function installMissingTools(missingTools, pkgManagers, { dryRun = false, promptSession = null } = {}) {
  const receipts = [];
  for (const tool of missingTools) {
    const cmd = resolveInstallCommand(tool, pkgManagers);
    if (dryRun) {
      info(`[DRY-RUN] Would install ${tool.name}: ${cmd}`);
      receipts.push({ id: tool.id, status: "dry-run", cmd });
      continue;
    }

    if (promptSession) {
      const agreed = await promptSession.confirm(`是否自动安装 ${tool.name}？（命令: ${cmd}）`, true);
      if (!agreed) {
        warn(`已跳过 ${tool.name}，稍后可手动执行: ${cmd}`);
        receipts.push({ id: tool.id, status: "skipped", cmd });
        continue;
      }
    }

    info(`正在安装 ${tool.name} ...`);
    const run = spawnSync(cmd, { stdio: "inherit", shell: true });
    if (run.status === 0) {
      ok(`${tool.name} 安装成功`);
      receipts.push({ id: tool.id, status: "installed", cmd });
    } else {
      fail(`${tool.name} 安装失败 (退出码 ${run.status})，请手动执行: ${cmd}`);
      receipts.push({ id: tool.id, status: "failed", cmd });
    }
  }
  return receipts;
}
