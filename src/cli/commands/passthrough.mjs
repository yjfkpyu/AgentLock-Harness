import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fail } from "../colors.mjs";
import { REPO_ROOT, HARNESS_DIR } from "../../core/harness-writer.mjs";

export function runDocPassthrough(scriptName, rawArgs) {
  const localScript = path.resolve(process.cwd(), "scripts", scriptName);
  const fallbackScript = path.join(REPO_ROOT, "templates/zh-CN/scripts", scriptName);
  const scriptPath = fs.existsSync(localScript) ? localScript : fallbackScript;
  const res = spawnSync(process.execPath, [scriptPath, ...rawArgs], { stdio: "inherit" });
  return res.status ?? 1;
}

export function runCrossReview(flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const scriptPath = path.join(targetDir, HARNESS_DIR, "scripts/cross-review.mjs");
  if (!fs.existsSync(scriptPath)) {
    fail(`目标项目未找到 ${HARNESS_DIR}/scripts/cross-review.mjs（请先使用 dual-core 及以上模式初始化）。`);
    return 1;
  }
  const extra = [];
  if (flags.reviewer) extra.push("--reviewer", String(flags.reviewer));
  if (flags.dryRun) extra.push("--dry-run");
  const res = spawnSync(process.execPath, [scriptPath, ...extra], { cwd: targetDir, stdio: "inherit" });
  return res.status ?? 1;
}
