import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { banner, ok, warn, fail, info } from "../colors.mjs";
import { REPO_ROOT, HARNESS_CONFIG_FILE, HARNESS_DIR, sha256 } from "../../core/harness-writer.mjs";
import { checkRulesDrift } from "../../core/rules-compiler.mjs";
import { readLedger, hasDependencyCycle, computeReadyTasks, TASKS_REL } from "../../core/task-ledger.mjs";
import { listChanges } from "../../core/change-flow.mjs";
import { discoverSpecs } from "../../core/adopt.mjs";
import { detectWorkingTreeDocDrift } from "../../core/doc-drift.mjs";
import { PKG_VERSION } from "../../core/version.mjs";

async function loadV1Validator() {
  const modPath = path.join(REPO_ROOT, "templates/zh-CN/scripts/validate-docs.mjs");
  return import(pathToFileURL(modPath).href);
}

export async function runVerify(flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const strict = Boolean(flags.strict);
  const runChecks = Boolean(flags.runChecks);

  banner(`AgentLock Harness v${PKG_VERSION} Verify — 文档契约 + 规则零漂移 + 多宿主护栏 + 背压`, `目标目录: ${targetDir}`);

  let failures = 0;

  // 1. Run v1 validate-docs.mjs if v1 docs.config.json or AGENTS.md exists
  const hasV1Config = fs.existsSync(path.join(targetDir, "docs.config.json"));
  const hasAdoptReport = fs.existsSync(path.join(targetDir, `${HARNESS_DIR}/ADOPT_REPORT.md`));
  if (hasV1Config || !hasAdoptReport) {
    const { validate } = await loadV1Validator();
    const docResult = validate(targetDir, { mode: flags.docMode || "project" });
    if (docResult.errors.length > 0) {
      for (const err of docResult.errors) fail(`[v1 docs] ${err}`);
      failures += docResult.errors.length;
    } else {
      ok(`v1 文档结构、元数据、链接与入口预算校验通过（共扫描 ${docResult.files} 份文档）`);
    }
    if (docResult.warnings.length > 0) {
      for (const w of docResult.warnings) {
        if (strict) {
          fail(`[v1 docs --strict] ${w}`);
          failures++;
        } else {
          warn(`[v1 docs] ${w}`);
        }
      }
    }
  } else {
    info("当前为存量项目无损接入模式（保留既有文档，跳过强制 v1 模板结构校验；详见 ADOPT_REPORT.md）。");
  }

  // 1b. Working-tree Doc-Code drift check (0-token code_refs mapping)
  const docDrift = await detectWorkingTreeDocDrift(targetDir);
  if (docDrift.checked && docDrift.staleDocs.length > 0) {
    for (const d of docDrift.staleDocs) {
      const msg = `[doc-drift] ${d.document} 可能已过时（工作区改动了关联源码: ${d.matchedCodeFiles.join(", ")}）`;
      if (strict) {
        fail(`${msg} [--strict]`);
        failures++;
      } else {
        warn(msg);
      }
    }
  } else if (docDrift.checked && docDrift.changedCodeFiles.length > 0) {
    ok(`工作区代码改动与 code_refs 规范映射未发现未同步漂移（检查 ${docDrift.changedCodeFiles.length} 份源码改动）`);
  }

  // 2. Check v2.2 Harness layer if installed
  const harnessCfgPath = path.join(targetDir, HARNESS_CONFIG_FILE);
  if (!fs.existsSync(harnessCfgPath)) {
    info(`未检测到 ${HARNESS_CONFIG_FILE}（当前项目为 docs-only 经典模式）。`);
  } else {
    let cfg = null;
    try {
      cfg = JSON.parse(fs.readFileSync(harnessCfgPath, "utf-8"));
      const hostList = Array.isArray(cfg.hosts) ? cfg.hosts : ["claude"];
      ok(
        `v2.2 Harness 配置有效 | Mode: ${cfg.mode} | Hosts: [${hostList.join(", ")}] | ` +
          `主/审: ${cfg.agents.primary}/${cfg.agents.reviewer}`
      );
    } catch (e) {
      fail(`${HARNESS_CONFIG_FILE} 解析失败: ${e.message}`);
      failures++;
    }

    const hostSet = new Set(Array.isArray(cfg?.hosts) ? cfg.hosts : ["claude"]);
    const expectedAssets = [
      ...(cfg?.includeSkills === false
        ? []
        : [
            ".agents/skills/brainstorming/SKILL.md",
            ".agents/skills/code-grounding/SKILL.md",
            ".agents/skills/atomic-tdd/SKILL.md",
            ".agents/skills/cross-model-review/SKILL.md",
            ".agents/skills/worktree-isolation/SKILL.md",
          ]),
      `${HARNESS_DIR}/hooks/pre-tool-guard.mjs`,
      `${HARNESS_DIR}/hooks/post-edit-check.mjs`,
      `${HARNESS_DIR}/hooks/stop-gate.mjs`,
      `${HARNESS_DIR}/hooks/staged-guard.mjs`,
      `${HARNESS_DIR}/hooks/rules-drift-check.mjs`,
      `${HARNESS_DIR}/git-hooks/pre-commit`,
      `${HARNESS_DIR}/git-hooks/pre-push`,
      `${HARNESS_DIR}/scripts/cross-review.mjs`,
    ];
    if (hostSet.has("claude")) expectedAssets.push("CLAUDE.md", ".claude/settings.json");
    if (hostSet.has("codex")) expectedAssets.push(".codex/config.toml");
    if (hostSet.has("gemini")) expectedAssets.push("GEMINI.md", ".gemini/settings.json");
    if (hostSet.has("copilot")) expectedAssets.push(".github/copilot-instructions.md");

    for (const rel of expectedAssets) {
      if (fs.existsSync(path.join(targetDir, rel))) {
        ok(`Harness 资产就绪: ${rel}`);
      } else {
        fail(`缺失 Harness 关键文件: ${rel}`);
        failures++;
      }
    }

    // 3. Single-source path-scoped rules zero-drift verification
    try {
      const drift = checkRulesDrift(targetDir, { hosts: cfg?.hosts });
      if (drift.ruleCount > 0) {
        if (drift.ok) {
          ok(`路径级规则编译零漂移校验通过 (${drift.ruleCount} 源规则 -> ${drift.expectedCount} 份宿主产物)`);
        } else {
          for (const m of drift.missing) fail(`[rules drift] 缺失编译产物: ${m}`);
          for (const d of drift.drifted) fail(`[rules drift] 编译产物已漂移: ${d}`);
          for (const s of drift.stale) warn(`[rules drift] 残留孤儿旧产物: ${s}`);
          failures += drift.missing.length + drift.drifted.length + (strict ? drift.stale.length : 0);
        }
      }
    } catch (e) {
      fail(`[rules] 源规则解析失败: ${e.message}`);
      failures++;
    }

    // 3b. Validate DAG task ledger integrity if tasks.json exists
    const tasksAbs = path.join(targetDir, TASKS_REL);
    if (fs.existsSync(tasksAbs)) {
      try {
        const ledger = readLedger(targetDir);
        const ids = new Set(ledger.tasks.map((t) => t.id));
        let dagBad = false;
        for (const t of ledger.tasks) {
          for (const dep of t.dependsOn || []) {
            if (!ids.has(dep)) {
              fail(`[tasks] 任务 ${t.id} 引用了不存在的上游依赖: ${dep}`);
              failures++;
              dagBad = true;
            }
          }
          if (hasDependencyCycle(ledger.tasks, t.id, t.dependsOn || [])) {
            fail(`[tasks] 检测到 DAG 依赖环涉及任务: ${t.id}`);
            failures++;
            dagBad = true;
            break;
          }
        }
        if (!dagBad) {
          const readyCount = computeReadyTasks(ledger.tasks).length;
          const doneCount = ledger.tasks.filter((t) => t.status === "done").length;
          ok(`DAG 任务账本校验通过 (总计 ${ledger.tasks.length} | Ready ${readyCount} | Done ${doneCount})`);
        }
      } catch (e) {
        fail(`[tasks] ${TASKS_REL} 解析失败: ${e.message}`);
        failures++;
      }
    }


    // 3c. Spec readiness & active change acceptance check
    const specInfo = discoverSpecs(targetDir);
    if (specInfo.hasExistingSpecs) {
      ok(`规范资产已就绪: ${specInfo.specFiles.slice(0, 4).join(", ")}`);
    } else {
      info("项目尚未建立正式 SPEC.md（已启用内置 alh change 轻量契约流，首个变更归档时将自动沉淀）。");
    }

    const chList = listChanges(targetDir, { includeArchived: false });
    if (chList.active.length > 0) {
      for (const ch of chList.active) {
        if (ch.readyToArchive) {
          ok(`[change] 活跃变更 "${ch.slug}" 已满足验收与归档条件 (AC ${ch.acceptance.done}/${ch.acceptance.done})`);
        } else if (strict) {
          fail(`[change --strict] 活跃变更 "${ch.slug}" 未关闭: ${ch.issues.join("; ")}`);
          failures++;
        } else {
          warn(`[change] 活跃变更 "${ch.slug}" 仍在进行中: ${ch.issues.join("; ")}`);
        }
      }
    }

    if (!cfg?.commands?.test || !String(cfg.commands.test).trim()) {
      warn("commands.test 尚未配置：代码背压校验当前未生效，请在 agentlock-harness.json 中补全测试命令。");
    }

    // 4. Git hooks fallback status
    if (fs.existsSync(path.join(targetDir, ".git"))) {
      const ghRes = spawnSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: targetDir, encoding: "utf-8" });
      const hp = (ghRes.stdout || "").trim();
      if (hp === `${HARNESS_DIR}/git-hooks`) {
        ok(`跨工具通用 Git Hooks 兜底门禁已激活 (${hp})`);
      } else {
        info(`Git Hooks 兜底门禁尚未激活（可运行 alh hooks install 启用）。`);
      }
    }

    // 5. Enterprise skills-lock.json SHA-256 supply-chain verification
    const lockPath = path.join(targetDir, `${HARNESS_DIR}/governance/skills-lock.json`);
    if (fs.existsSync(lockPath)) {
      const lock = JSON.parse(fs.readFileSync(lockPath, "utf-8"));
      let lockOk = true;
      for (const entry of lock.skills || []) {
        const sp = path.join(targetDir, entry.path);
        if (!fs.existsSync(sp)) {
          fail(`[skills-lock] 缺失被锁定技能文件: ${entry.path}`);
          failures++;
          lockOk = false;
        } else {
          const actual = sha256(fs.readFileSync(sp, "utf-8"));
          if (actual !== entry.sha256) {
            fail(`[skills-lock] 校验和不匹配（疑似篡改或未重新锁定）: ${entry.path}`);
            failures++;
            lockOk = false;
          }
        }
      }
      if (lockOk) ok(`Enterprise Skills SHA-256 供应链防投毒校验通过 (${(lock.skills || []).length} 项)`);
    }

    // 6. Optional deterministic code backpressure commands
    if (runChecks && cfg?.commands) {
      console.log("");
      info("开始执行代码背压验证命令 (lint / typecheck / test)...");
      for (const key of ["lint", "typecheck", "test"]) {
        const cmd = (cfg.commands[key] || "").trim();
        if (!cmd) {
          warn(`未配置 ${key} 命令，跳过`);
          continue;
        }
        info(`执行 [${key}]: ${cmd}`);
        const childEnv = { ...process.env }; delete childEnv.NODE_TEST_CONTEXT;
        const res = spawnSync(cmd, { cwd: targetDir, env: childEnv, stdio: "inherit", shell: true });
        if (res.status !== 0) {
          fail(`背压命令 [${key}] 失败 (退出码 ${res.status})`);
          if (key === "test") {
            info("提示：请先区分本次改动引入的回归与存量历史遗留失败；切勿弱化或跳过测试断言，可在稳定基线后重新运行 alh verify --run-checks。");
          }
          failures++;
        } else {
          ok(`背压命令 [${key}] 通过`);
        }
      }
    }
  }

  console.log("");
  if (failures > 0) {
    fail(`校验未通过，共发现 ${failures} 项阻塞问题。`);
    return { ok: false, failures };
  }
  ok(`AgentLock Harness v${PKG_VERSION} 全部确定性校验通过！`);
  return { ok: true, failures: 0 };
}
