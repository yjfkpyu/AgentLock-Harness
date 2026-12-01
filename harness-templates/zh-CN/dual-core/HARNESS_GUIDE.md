# AgentLock Harness v2.3 — 多宿主与协作闭环指南

本项目融合了 **AgentLock v1 轻量文档治理底座** 与 **v2.3 6 宿主确定性护栏 + DAG 任务账本 + 轻量变更流 + 可观测性**：

- **L1 稳定入口**：`AGENTS.md` + `CLAUDE.md` / `GEMINI.md` / `.github/copilot-instructions.md` + `docs/00-context.md`
- **L2 反作弊技能**：`.agents/skills/`（内置反理性化对照表，6 宿主通用）
- **L2.5 路径级规则**：`.agentlock-harness/rules/*.md` → `alh rules compile` 零漂移编译至 6 宿主
- **L3 协作状态**：`SESSION.md` + 零依赖 DAG 任务账本（`alh task`）+ 轻量变更包（`alh change`）
- **L4 确定性护栏与审计**：`.agentlock-harness/hooks/` + 通用 Git Hooks（`alh hooks install`）+ `alh stats`

## 常用命令

```sh
alh task ready .            # 查看无阻塞可执行 DAG 任务
alh change list .           # 查看活跃轻量变更包
alh rules check .           # 检查 6 宿主规则零漂移
alh stats . --days 7        # 查看护栏拦截与 Ralph 良率面板
alh verify . --run-checks   # 全量确定性验收
```
