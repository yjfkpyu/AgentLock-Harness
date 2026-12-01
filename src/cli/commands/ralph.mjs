import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { banner, ok, warn, fail, info, c } from "../colors.mjs";
import { HARNESS_CONFIG_FILE, HARNESS_DIR } from "../../core/harness-writer.mjs";
import { buildAgentInvocation } from "../../core/agent-runner.mjs";
import { PKG_VERSION } from "../../core/version.mjs";
import { readLedger, computeReadyTasks, TASKS_REL } from "../../core/task-ledger.mjs";
import { recordEvent } from "../../core/audit.mjs";

function isSprintComplete(targetDir) {
  const sentinel = path.join(targetDir, HARNESS_DIR, "RALPH_DONE");
  if (fs.existsSync(sentinel)) return { done: true, reason: `sentinel-file(${HARNESS_DIR}/RALPH_DONE)` };

  // Check DAG task ledger first if active
  const tasksPath = path.join(targetDir, TASKS_REL);
  if (fs.existsSync(tasksPath)) {
    const ledger = readLedger(targetDir);
    if (ledger.tasks.length > 0) {
      const remaining = ledger.tasks.filter((t) => t.status !== "done");
      if (remaining.length === 0) {
        return { done: true, reason: "all-dag-tasks-done" };
      }
      const ready = computeReadyTasks(ledger.tasks);
      const activeClaimed = ledger.tasks.filter((t) => t.status === "claimed");
      if (ready.length === 0 && activeClaimed.length === 0) {
        return { done: false, deadlocked: true, reason: "all-remaining-dag-tasks-blocked" };
      }
      return { done: false, nextTask: ready[0] || null, remainingCount: remaining.length };
    }
  }

  const contract = path.join(targetDir, HARNESS_DIR, "SPRINT_CONTRACT.md");
  if (fs.existsSync(contract)) {
    const text = fs.readFileSync(contract, "utf-8");
    const openBoxes = (text.match(/^- \[ \]/gm) || []).length;
    const doneBoxes = (text.match(/^- \[x\]/gim) || []).length;
    if (doneBoxes > 0 && openBoxes === 0) {
      return { done: true, reason: "all-sprint-contract-items-checked" };
    }
  }
  return { done: false, reason: null };
}

function getWorkspaceFingerprint(targetDir) {
  const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: targetDir, encoding: "utf-8" });
  const status = spawnSync("git", ["status", "--porcelain"], { cwd: targetDir, encoding: "utf-8" });
  if (head.status !== 0 && status.status !== 0) return null;
  return `${(head.stdout || "").trim()}|${(status.stdout || "").trim()}`;
}

function appendRalphLog(targetDir, record) {
  const logDir = path.join(targetDir, HARNESS_DIR, "audit-logs");
  fs.mkdirSync(logDir, { recursive: true });
  fs.appendFileSync(path.join(logDir, "ralph-runs.jsonl"), JSON.stringify(record) + "\n", "utf-8");
  recordEvent(targetDir, {
    source: "ralph",
    action: record.passed ? "pass" : "fail",
    rule: record.stalled ? "stalled" : record.passed ? "iteration-passed" : "backpressure-failed",
    detail: `iter=${record.iteration} agent=${record.agent}`,
    durationMs: record.durationMs,
  });
}

export function runRalph(flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const dryRun = Boolean(flags.dryRun);
  const cfgPath = path.join(targetDir, HARNESS_CONFIG_FILE);

  banner(`AgentLock Harness v${PKG_VERSION} Ralph — 独立上下文自治循环调度器`, `工作区: ${targetDir}`);

  if (!fs.existsSync(cfgPath)) {
    fail(`未找到 ${HARNESS_CONFIG_FILE}，请先运行 alh init --mode ralph-factory`);
    return { ok: false };
  }

  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
  const promptPath = path.join(targetDir, HARNESS_DIR, "PROMPT.loop.md");
  if (!fs.existsSync(promptPath)) {
    fail(`缺少 ${HARNESS_DIR}/PROMPT.loop.md（请升级至 ralph-factory 或 enterprise-platform 模式）`);
    return { ok: false };
  }

  const maxIterations = Number(flags.maxIterations || cfg.ralph?.maxIterations || 10);
  const maxFailures = Number(cfg.ralph?.maxConsecutiveFailures || 3);
  const maxStalls = Number(cfg.ralph?.maxConsecutiveStalls || 2);
  const agent = flags.agent || cfg.agents?.primary || "claude";
  const basePrompt = fs.readFileSync(promptPath, "utf-8");

  info(`驱动引擎: ${c.bold(agent)} | 最大轮次: ${maxIterations} | 失败熔断: ${maxFailures} | 停滞熔断: ${maxStalls}`);
  if (!process.env.AGENTLOCK_SANDBOX && !dryRun) {
    warn(`提示：当前未检测到沙箱标识 AGENTLOCK_SANDBOX=1，强烈建议在 ${HARNESS_DIR}/sandbox Docker 沙箱中执行无人值守循环。`);
  }

  const preCheck = isSprintComplete(targetDir);
  if (preCheck.done) {
    ok(c.green(`检测到完成条件已满足 (${preCheck.reason})，无需继续循环。`));
    return { ok: true, completed: true, reason: preCheck.reason, iterations: 0 };
  }
  if (preCheck.deadlocked) {
    fail(`DAG 任务账本无可执行的 Ready 任务（剩余任务全部处于 blocked 状态），停止以防空转。`);
    return { ok: false, deadlocked: true, reason: preCheck.reason, iterations: 0 };
  }

  let consecutiveFailures = 0;
  let consecutiveStalls = 0;

  for (let i = 1; i <= maxIterations; i++) {
    const loopState = isSprintComplete(targetDir);
    if (loopState.done) {
      ok(c.green(`完成条件已满足 (${loopState.reason})，自治循环结束。`));
      return { ok: true, completed: true, reason: loopState.reason, iterations: i - 1 };
    }
    if (loopState.deadlocked) {
      fail(`DAG 任务账本剩余任务全部阻塞 (${loopState.reason})，提前退出。`);
      return { ok: false, deadlocked: true, reason: loopState.reason, iterations: i - 1 };
    }

    console.log("");
    info(c.bold(`=== 第 ${i}/${maxIterations} 轮全新上下文循环 ===`));
    let loopPrompt = basePrompt;
    if (loopState.nextTask) {
      info(`当前优先级最高 Ready DAG 任务: ${c.cyan(loopState.nextTask.id)} [${loopState.nextTask.priority}] ${loopState.nextTask.title}`);
      loopPrompt += `\n\n[DAG Task Hint] Next ready task: ${loopState.nextTask.id} (${loopState.nextTask.title}). Claim via \`alh task claim ${loopState.nextTask.id} --owner ${agent}\` and close via \`alh task done ${loopState.nextTask.id} --evidence "..."\`.\n`;
    }

    const { cmd, args, displayArgs } = buildAgentInvocation(agent, "ralph", loopPrompt, cfg);
    if (dryRun) {
      info(`[DRY-RUN] 自治写模式启动命令: ${cmd} ${displayArgs.join(" ")}`);
      info(`[DRY-RUN] 文档契约验证: node scripts/validate-docs.mjs . --mode project`);
      info(`[DRY-RUN] 代码背压命令: ${cfg.commands?.test || "(未配置)"}`);
      info(`[DRY-RUN] 完成检测: tasks.json 全完成 / SPRINT_CONTRACT.md 全勾选 / RALPH_DONE`);
      ok("[DRY-RUN] Ralph 自治循环预览就绪。");
      return { ok: true, dryRun: true, nextTask: loopState.nextTask || null, resolvedCmd: `${cmd} ${displayArgs.join(" ")}` };
    }

    const startedAt = Date.now();
    const beforeFp = getWorkspaceFingerprint(targetDir);
    const res = spawnSync(cmd, args, { cwd: targetDir, stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" });
    let docCheckOk = true;
    let testCheckOk = true;
    let roundOk = res.status === 0;

    if (roundOk && fs.existsSync(path.join(targetDir, "scripts/validate-docs.mjs"))) {
      const docCheck = spawnSync(process.execPath, ["scripts/validate-docs.mjs", ".", "--mode", "project"], {
        cwd: targetDir,
        stdio: "inherit",
      });
      docCheckOk = docCheck.status === 0;
      if (!docCheckOk) roundOk = false;
    }

    const testCmd = (cfg.commands?.test || "").trim();
    if (roundOk && testCmd) {
      info(`执行背压测试: ${testCmd}`);
      const childEnv = { ...process.env }; delete childEnv.NODE_TEST_CONTEXT;
      const testRes = spawnSync(testCmd, { cwd: targetDir, env: childEnv, stdio: "inherit", shell: true });
      testCheckOk = testRes.status === 0;
      if (!testCheckOk) roundOk = false;
    }

    const afterFp = getWorkspaceFingerprint(targetDir);
    const stalled = beforeFp !== null && afterFp === beforeFp;

    appendRalphLog(targetDir, {
      timestamp: new Date().toISOString(),
      iteration: i,
      agent,
      durationMs: Date.now() - startedAt,
      agentExitCode: res.status,
      docCheckOk,
      testCheckOk,
      stalled,
      passed: roundOk,
    });

    const postCheck = isSprintComplete(targetDir);
    if (roundOk && postCheck.done) {
      ok(c.green(`第 ${i} 轮通过背压且命中完成条件 (${postCheck.reason})，自治循环圆满结束！`));
      return { ok: true, completed: true, reason: postCheck.reason, iterations: i };
    }

    if (roundOk) {
      ok(`第 ${i} 轮背压校验全部通过！`);
      consecutiveFailures = 0;
      if (stalled) {
        consecutiveStalls++;
        warn(`本轮未产生任何工作区文件改动（连续停滞 ${consecutiveStalls}/${maxStalls}）`);
        if (consecutiveStalls >= maxStalls) {
          fail(`触发停滞熔断器：连续 ${maxStalls} 轮无任何改动，自动终止以防空转消耗 Token。`);
          return { ok: false, stallCircuitBreakerTripped: true, iterations: i };
        }
      } else {
        consecutiveStalls = 0;
      }
    } else {
      consecutiveFailures++;
      warn(`第 ${i} 轮未通过背压校验（连续失败 ${consecutiveFailures}/${maxFailures}）`);
      if (consecutiveFailures >= maxFailures) {
        fail(`触发失败熔断器：连续失败达到 ${maxFailures} 次，自动终止。请查看 ${HARNESS_DIR}/audit-logs/ralph-runs.jsonl。`);
        return { ok: false, circuitBreakerTripped: true, iterations: i };
      }
    }
  }

  warn(`已达最大轮次上限 (${maxIterations})，请复核 SESSION.md、alh stats 与 Git 历史。`);
  return { ok: true, reachedMaxIterations: true };
}
