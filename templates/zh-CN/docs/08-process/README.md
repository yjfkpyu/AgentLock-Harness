---
status: Current
owner: docs-template
last_verified: 2026-09-29
---

# 按需过程库

默认工作原则已在 AGENTS 中。这里用于解决特定问题，不要求每次开发加载，也不依赖特定智能体产品或插件。

| 情况 | 参考 |
|---|---|
| 项目背景缺失且影响当前方向 | [项目接入与必要澄清](project-intake.md) |
| 解释状态、证据、授权 | [通用约定](conventions.md) |
| 核对已有实现，避免平行重造 | [代码事实调查](code-grounding.md) |
| 新会话或换执行者 | [交接与恢复](session-handoff.md) |
| 背景阅读过多 | [上下文加载](context-loading-strategy.md) |
| 需要进一步细化协作 | [协作方法](ai-collaboration-protocol.md) |
| 跨模块设计与规划 | [设计检查](design-gate.md)、[规划](planning.md)、[复杂任务](workflow.md) |
| 没有合适任务载体 | [轻量任务记录](workflow-contract.md) |
| 缺陷或回归 | [调试](debugging.md)、[测试](tdd.md) |
| 审查与提交 | [审查](review.md)、[Git](git-protocol.md) |
| 重复操作或执行结果不确定 | [工具入口与回执](tool-execution.md) |
| 已明确授权并行或连续执行 | [并行](multi-agent-orchestration.md)、[连续执行](autopilot.md) |
| 重复问题或流程成本 | [流程改进](reflection.md) |

引用链接不是自动阅读指令。必须前置依赖才声明 must_read_with，禁止循环；当前各方法均可独立阅读。

外部 skill 或工具可作为实现方式，但不能自行增加任务范围、授权、重复建账或隐藏门禁。保留原项目已有有效方法，用实际任务结果评价调整。
