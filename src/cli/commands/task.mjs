import path from "node:path";
import { banner, ok, warn, fail, info, c } from "../colors.mjs";
import {
  readLedger,
  computeReadyTasks,
  addTask,
  claimTask,
  releaseTask,
  blockTask,
  completeTask,
  renderTaskGraph,
} from "../../core/task-ledger.mjs";

export function runTask(action = "list", flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const jsonMode = Boolean(flags.json);

  try {
    if (action === "add") {
      const title = flags.title || flags.taskArg;
      const deps = flags.deps || flags.dependsOn || [];
      const task = addTask(targetDir, {
        title,
        priority: flags.priority || "P1",
        dependsOn: deps,
        change: flags.change || null,
        id: flags.id || null,
      });
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, task }, null, 2));
      } else {
        ok(`已添加 DAG 任务 ${c.bold(task.id)} [${task.priority}]: ${task.title}${task.dependsOn.length ? ` (依赖: ${task.dependsOn.join(", ")})` : ""}`);
      }
      return { ok: true, task };
    }

    if (action === "list" || action === "graph") {
      const ledger = readLedger(targetDir);
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, count: ledger.tasks.length, tasks: ledger.tasks }, null, 2));
        return { ok: true, tasks: ledger.tasks };
      }
      banner(`AgentLock Harness Task Ledger (${ledger.tasks.length})`, `工作区: ${targetDir}`);
      console.log(renderTaskGraph(ledger.tasks));
      console.log("");
      return { ok: true, tasks: ledger.tasks };
    }

    if (action === "ready") {
      const ledger = readLedger(targetDir);
      const ready = computeReadyTasks(ledger.tasks);
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, count: ready.length, tasks: ready }, null, 2));
        return { ok: true, tasks: ready };
      }
      banner(`可执行无阻塞任务 (Ready: ${ready.length}/${ledger.tasks.length})`, `工作区: ${targetDir}`);
      if (ready.length === 0) {
        info("当前无可执行 Ready 任务（可能全部完成、均已被认领或处于阻塞状态）。");
      } else {
        for (const t of ready) {
          ok(`${c.bold(t.id)} [${c.cyan(t.priority)}] ${t.title}${t.change ? c.dim(` {change:${t.change}}`) : ""}`);
        }
      }
      console.log("");
      return { ok: true, tasks: ready };
    }

    if (action === "claim") {
      const id = flags.taskArg || flags.id;
      if (!id) throw new Error("请指定要认领的任务 ID，例如: alh task claim T-001 --owner claude");
      const task = claimTask(targetDir, id, {
        owner: flags.owner || "agent",
        leaseMinutes: flags.lease || 60,
        force: Boolean(flags.force),
      });
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, task }, null, 2));
      } else {
        ok(`原子认领成功: ${c.bold(task.id)} -> 持有者 ${c.cyan(task.owner)}（租约截止 ${task.leaseUntil}）`);
      }
      return { ok: true, task };
    }

    if (action === "release") {
      const id = flags.taskArg || flags.id;
      if (!id) throw new Error("请指定要释放的任务 ID，例如: alh task release T-001");
      const task = releaseTask(targetDir, id);
      if (jsonMode) console.log(JSON.stringify({ ok: true, task }, null, 2));
      else ok(`已释放任务 ${c.bold(task.id)}，状态恢复为 open。`);
      return { ok: true, task };
    }

    if (action === "block") {
      const id = flags.taskArg || flags.id;
      if (!id) throw new Error("请指定要标记阻塞的任务 ID，例如: alh task block T-001 --reason '缺少 API 契约'");
      const task = blockTask(targetDir, id, { reason: flags.reason });
      if (jsonMode) console.log(JSON.stringify({ ok: true, task }, null, 2));
      else warn(`任务 ${c.bold(task.id)} 已标记阻塞: ${task.blockedReason}`);
      return { ok: true, task };
    }

    if (action === "done") {
      const id = flags.taskArg || flags.id;
      if (!id) throw new Error("请指定完成的任务 ID，例如: alh task done T-001 --evidence 'pnpm test passed'");
      const task = completeTask(targetDir, id, { evidence: flags.evidence });
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, task }, null, 2));
      } else {
        ok(`任务 ${c.bold(task.id)} 已完成 | 证据: ${c.dim(task.evidence)}`);
      }
      return { ok: true, task };
    }

    throw new Error(`未知 task 子命令: ${action}（支持: add | list | ready | claim | release | block | done | graph）`);
  } catch (err) {
    if (jsonMode) {
      console.log(JSON.stringify({ ok: false, error: err.message }, null, 2));
    } else {
      fail(err.message);
    }
    return { ok: false, error: err.message };
  }
}
