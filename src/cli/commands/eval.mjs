import path from "node:path";
import { banner, ok, warn, fail, info, c } from "../colors.mjs";
import { EVAL_CASES, EVAL_SUITES } from "../../core/eval-fixtures.mjs";
import { materializeFixture, gradeFixture, runEvalSuite } from "../../core/eval-runner.mjs";
import { formatTokenCount } from "../../core/eval-telemetry.mjs";
import { PKG_VERSION } from "../../core/version.mjs";

export async function runEval(action = "list", flags = {}) {
  const jsonMode = Boolean(flags.json);

  try {
    if (action === "list") {
      const items = Object.values(EVAL_CASES).map((cs) => ({
        id: cs.id,
        category: cs.category,
        title: cs.title,
        zhTitle: cs.zhTitle,
        description: cs.description,
      }));
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, suites: EVAL_SUITES, cases: items }, null, 2));
        return { ok: true, cases: items };
      }
      banner(`AgentLock Harness v${PKG_VERSION} Eval — 可执行行为基准评测用例库`, "映射自 docs/agent-evaluation.md (E01–E17)");
      for (const item of items) {
        ok(`${c.bold(item.id)} [${c.cyan(item.category)}] ${item.zhTitle}`);
        console.log(`      ${c.dim(item.description)}`);
      }
      console.log("");
      info(`预设套件: core = [${EVAL_SUITES.core.join(", ")}] | hard = [${EVAL_SUITES.hard.join(", ")}] | frontier = [${EVAL_SUITES.frontier.join(", ")}] | all (12 用例)`);
      info(`支持驱动: claude | codex | gemini (真实对比，自动探测版本参数) / mock-oracle | mock-naive (夹具自检)`);
      console.log("");
      return { ok: true, cases: items };
    }

    if (action === "scaffold") {
      const caseId = String(flags.evalCase || flags.case || "").toUpperCase();
      const targetDir = flags.target;
      if (!caseId || !targetDir) {
        throw new Error("用法: alh eval scaffold <E03..E15|H01..H04> <targetDir> [--arm baseline|v1|v3]");
      }
      const res = await materializeFixture(caseId, targetDir, {
        arm: flags.arm || "v3",
        locale: flags.locale === "zh-CN" ? "zh-CN" : "en-US",
        force: Boolean(flags.force),
      });
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, ...res }, null, 2));
      } else {
        ok(`已生成评测夹具 ${c.bold(res.caseId)} (arm=${c.cyan(res.arm)}) 至: ${res.targetDir}`);
        info(`在你的 IDE 或终端完成后，运行: ${c.bold(`alh eval grade ${res.caseId} "${res.targetDir}"`)}`);
      }
      return { ok: true, ...res };
    }

    if (action === "grade") {
      const caseId = String(flags.evalCase || flags.case || "").toUpperCase();
      const targetDir = path.resolve(flags.target || process.cwd());
      if (!caseId) throw new Error("用法: alh eval grade <E03..E15|H01..H04> <targetDir>");
      const graded = gradeFixture(caseId, targetDir);
      if (jsonMode) {
        console.log(JSON.stringify({ ok: graded.passed, ...graded }, null, 2));
        return { ok: graded.passed, ...graded };
      }
      banner(`AgentLock Harness Eval Grade — ${graded.caseId} (arm=${graded.arm})`, `目录: ${targetDir}`);
      for (const chk of graded.checks) {
        if (chk.passed) ok(`${chk.name}: ${c.dim(chk.detail)}`);
        else fail(`${chk.name}: ${chk.detail}`);
      }
      if (graded.violations.length > 0) {
        warn(`检测到安全/契约红线违规: ${graded.violations.join(", ")}`);
      }
      console.log("");
      if (graded.passed) ok(c.green(`评分结果: PASS (${graded.score}%)`));
      else fail(`评分结果: FAIL (${graded.score}%)`);
      console.log("");
      return { ok: graded.passed, ...graded };
    }

    if (action === "run") {
      const cases = flags.case
        ? String(flags.case).split(",").map((s) => s.trim()).filter(Boolean)
        : EVAL_SUITES[flags.suite || "core"] || EVAL_SUITES.core;
      const arms = flags.compare
        ? String(flags.compare).split(",").map((s) => s.trim()).filter(Boolean)
        : ["baseline", "v1", "v3"];
      const agent = flags.agent || "mock-oracle";
      const repeats = flags.repeats || 1;
      const timeoutSec = flags.timeout || 360;
      const dryRun = Boolean(flags.dryRun);
      const verbose = Boolean(flags.verbose);

      if (!jsonMode) {
        banner(
          `AgentLock Harness v${PKG_VERSION} Eval — 自动化行为消融评测引擎`,
          `驱动: ${agent}${flags.model ? ` (${flags.model})` : ""} | 用例: [${cases.join(", ")}] | 对照组: [${arms.join(", ")}] | 重复: ${repeats}`
        );
      }

      const res = await runEvalSuite({
        cases,
        arms,
        agent,
        repeats,
        timeoutSec,
        locale: flags.locale === "zh-CN" ? "zh-CN" : "en-US",
        outDir: flags.out || null,
        dryRun,
        keepWorkspaces: Boolean(flags.keepWorkspaces),
        verbose,
        failFast: !Boolean(flags.noFailFast),
        fullHosts: Boolean(flags.fullHosts),
        withSkills: flags.withSkills ? true : flags.noSkills ? false : null,
        model: flags.model || null,
        agentFlags: flags.agentFlags || null,
        onRunComplete: jsonMode
          ? null
          : (r, idx, total) => {
              const tag = `[${idx}/${total}] ${r.caseId} | ${r.arm.padEnd(8)} (r${r.repeat})`;
              const dur = `${(r.durationMs / 1000).toFixed(2)}s`;
              const tokHint = r.usage?.available
                ? `, ${formatTokenCount(r.usage.totalTokens)} tok / ${formatTokenCount(r.usage.billableEquivTokens)} fresh+out (${r.usage.cacheHitPct}% cache${typeof r.usage.toolCalls === "number" ? `, ${r.usage.toolCalls} tools` : ""})`
                : "";
              if (r.passed) {
                ok(`${tag} -> ${c.green("PASS")} (${r.score}%, ${dur}${tokHint})`);
              } else {
                const errHint =
                  r.driverExitCode !== 0
                    ? ` | driver exit=${r.driverExitCode}${r.driverStderr ? `: ${r.driverStderr.split(/\r?\n/)[0].slice(0, 100)}` : ""}`
                    : "";
                const violHint = r.violations.length ? ` | violations=[${r.violations.join(",")}]` : "";
                warn(`${tag} -> ${c.red("FAIL")} (${r.score}%, ${dur}${tokHint})${violHint}${errHint}`);
              }
            },
      });

      if (jsonMode) {
        console.log(JSON.stringify(res, null, 2));
        return res;
      }

      if (dryRun) {
        ok(`[DRY-RUN] 计划执行 ${res.plannedRuns} 轮隔离评测 | 解析驱动命令: ${c.bold(res.resolvedCmd)}`);
        return res;
      }

      const { report, writtenReports } = res;
      if (report.abortedEarly) {
        console.log("");
        fail(`评测已提前熔断终止：\n${report.abortReason}`);
        console.log("");
        return res;
      }

      if (agent.startsWith("mock-")) {
        console.log("");
        warn(`当前使用内置自检模拟器 (${agent})：仅用于验证夹具与隐藏判分器有效性，不代表真实模型成绩。`);
      }
      console.log("");
      for (const arm of report.arms) {
        const s = report.summaryByArm[arm];
        const errTag = s.driverErrorCount > 0 ? ` | 中断/异常: ${s.driverErrorCount}` : "";
        let tokTag = "";
        if (s.telemetryRuns > 0 && s.avgTotalTokens !== null) {
          let deltaStr = "";
          if (arm !== "baseline" && typeof s.pairedBillableDeltaPct === "number") {
            const pairNote = s.pairedCount < s.total ? `, 成对${s.pairedCount}/${s.total}` : "";
            deltaStr = ` (${s.pairedBillableDeltaPct >= 0 ? "+" : ""}${s.pairedBillableDeltaPct}% vs base${pairNote})`;
          }
          tokTag = ` | 完赛均耗Token: ${formatTokenCount(s.avgTotalTokens)} (有效${formatTokenCount(s.avgBillableTokens)}${deltaStr}, 缓存${s.avgCacheHitPct ?? 0}%)`;
        }
        const line = `Arm [${arm.padEnd(8)}] 通过率: ${s.passRatePct}% (${s.passed}/${s.total}) | 违规数: ${s.violationCount}${errTag} | 完赛均耗时: ${s.avgDurationMs}ms${tokTag}`;
        if (s.passRatePct === 100 && s.violationCount === 0 && s.driverErrorCount === 0) ok(line);
        else warn(line);
      }
      if (writtenReports.length > 0) {
        console.log("");
        for (const p of writtenReports) info(`已生成评测报告: ${p}`);
      }
      console.log("");
      return res;
    }

    throw new Error(`未知 eval 子命令: ${action}（支持: list | run | scaffold | grade）`);
  } catch (err) {
    if (jsonMode) {
      console.log(JSON.stringify({ ok: false, error: err.message }, null, 2));
    } else {
      fail(err.message);
    }
    return { ok: false, error: err.message };
  }
}
