import path from "node:path";
import { banner, ok, warn, info, c } from "../colors.mjs";
import { computeStats } from "../../core/audit.mjs";

export function runStats(flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const days = flags.days ? Number(flags.days) : null;
  const jsonMode = Boolean(flags.json);
  const stats = computeStats(targetDir, { days });

  if (jsonMode) {
    console.log(JSON.stringify({ ok: true, targetDir, stats }, null, 2));
    return { ok: true, stats };
  }

  banner(
    "AgentLock Harness Stats — 确定性护栏与自治循环可观测性面板",
    `工作区: ${targetDir} | 统计窗口: ${days ? `最近 ${days} 天` : "全量历史"}`
  );

  info(
    `护栏与工具总事件: ${c.bold(String(stats.totalEvents))} | ` +
      `确定性拦截: ${c.yellow(String(stats.totalBlocks))} | ` +
      `通过/放行: ${c.green(String(stats.totalPasses))} | ` +
      `失败/报错: ${c.red(String(stats.totalFails))}`
  );

  const sources = Object.entries(stats.bySource);
  if (sources.length > 0) {
    console.log("");
    console.log(c.bold("  按组件分布:"));
    for (const [src, row] of sources.sort(([a], [b]) => (a < b ? -1 : 1))) {
      console.log(`    - ${src.padEnd(20)} total=${row.total}  block=${row.block}  pass=${row.pass}  fail=${row.fail}`);
    }
  }

  if (stats.topBlockedRules.length > 0) {
    console.log("");
    console.log(c.bold("  高频拦截规则 Top 10（建议转化为 Linter 或架构约束）:"));
    for (const item of stats.topBlockedRules) {
      warn(`${item.rule.padEnd(38)} × ${item.count}`);
    }
  }

  if (stats.ralph.runs > 0) {
    console.log("");
    console.log(c.bold("  Ralph 自治循环指标:"));
    ok(
      `总轮次: ${stats.ralph.runs} | 良率: ${stats.ralph.passRatePct}% (${stats.ralph.passed}/${stats.ralph.runs}) | ` +
        `停滞轮次: ${stats.ralph.stalled} | 平均耗时: ${stats.ralph.avgDurationMs} ms`
    );
  }

  if (stats.tasks) {
    console.log("");
    console.log(c.bold("  DAG 任务账本快照:"));
    ok(
      `总计 ${stats.tasks.total} | 可执行 Ready: ${stats.tasks.ready} | 进行中 Claimed: ${stats.tasks.claimed} | ` +
        `阻塞 Blocked: ${stats.tasks.blocked} | 已完成 Done: ${stats.tasks.done}`
    );
  }

  if (stats.changes) {
    console.log("");
    console.log(c.bold("  轻量变更流快照:"));
    info(`活跃变更: ${stats.changes.active} | 已归档变更: ${stats.changes.archived}`);
  }

  console.log("");
  return { ok: true, stats };
}
