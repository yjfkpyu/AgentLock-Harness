import path from "node:path";
import { banner, ok, warn, fail, info, c } from "../colors.mjs";
import { parseHostsOption } from "../../core/catalog.mjs";
import { loadSourceRules, compileRules, checkRulesDrift, RULES_SOURCE_DIR } from "../../core/rules-compiler.mjs";

export function runRules(action = "check", flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const hosts = flags.hosts ? parseHostsOption(flags.hosts) : null;
  const dryRun = Boolean(flags.dryRun);
  const jsonMode = Boolean(flags.json);

  if (!jsonMode) {
    banner(`AgentLock Harness Rules — ${action}`, `目标目录: ${targetDir} | 单一规则源: ${RULES_SOURCE_DIR}`);
  }

  if (action === "list") {
    const rules = loadSourceRules(targetDir);
    if (jsonMode) {
      console.log(JSON.stringify({ ok: true, count: rules.length, rules }, null, 2));
      return { ok: true, rules };
    }
    if (rules.length === 0) {
      warn(`未在 ${RULES_SOURCE_DIR} 中发现规则文件。`);
      return { ok: true, rules: [] };
    }
    for (const r of rules) {
      const scope = r.alwaysApply || r.globs.length === 0 ? "alwaysApply" : r.globs.join(", ");
      ok(`${c.bold(r.slug.padEnd(24))} [${c.cyan(scope)}] — ${r.description}`);
    }
    return { ok: true, rules };
  }

  if (action === "compile") {
    const res = compileRules(targetDir, { hosts, write: !dryRun, clean: flags.noClean ? false : true });
    if (jsonMode) {
      console.log(JSON.stringify({ ...res, dryRun }, null, 2));
      return res;
    }
    if (res.ruleCount === 0) {
      warn(`未找到源规则（${RULES_SOURCE_DIR}/*.md）。`);
      return res;
    }
    info(`目标宿主: [${res.hosts.join(", ")}] | 源规则: ${res.ruleCount} 条`);
    for (const f of res.written) ok(`${dryRun ? "[DRY-RUN] 将生成" : "已生成"}: ${f}`);
    for (const f of res.removed) warn(`${dryRun ? "[DRY-RUN] 将清理孤儿" : "已清理孤儿"}: ${f}`);
    if (res.unchanged.length > 0) info(`无变化跳过写回（保持 mtime）: ${res.unchanged.length} 份`);
    return res;
  }

  if (action === "check") {
    const res = checkRulesDrift(targetDir, { hosts });
    if (jsonMode) {
      console.log(JSON.stringify(res, null, 2));
      return res;
    }
    if (res.ruleCount === 0) {
      info(`未配置 ${RULES_SOURCE_DIR}/*.md 源规则，跳过漂移校验。`);
      return res;
    }
    if (res.ok) {
      ok(`全部 ${res.expectedCount} 份编译产物与 ${res.ruleCount} 条单一规则源完全一致（零漂移）！`);
    } else {
      for (const f of res.missing) fail(`缺失编译产物: ${f}`);
      for (const f of res.drifted) fail(`检测到规则漂移（与源规则不一致）: ${f}`);
      for (const f of res.stale) warn(`检测到孤儿旧产物: ${f}`);
      info(`请运行 ${c.bold(`alh rules compile "${targetDir}"`)} 自动重新编译同步。`);
    }
    return res;
  }

  fail(`未知 rules 子命令: ${action}（支持: compile | check | list）`);
  return { ok: false };
}
