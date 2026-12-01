---
status: Current
owner: docs-template
last_verified: 2026-09-29
---

# 智能体产品

仅适用于产品本身具备智能体、工具调用或任务执行机制；使用 AI 开发普通软件不需要启用。

## 初始化

```sh
node scripts/init-docs.mjs ../my-project --profile agent-platform
```

默认预览；显式 --write 才创建且不覆盖已有文件。基础与增量文件以 [机器清单](../profiles.json) 和 [通用说明](../README.md) 为准，不重复维护最小文件列表。

## 核验重点

根据实际实现说明执行入口、状态、工具权限、取消与恢复，区分规划输出和已执行结果。MCP、A2A、技能与记忆仅在产品确有这些能力时增加。

已有契约、任务或测试工具直接复用，专题内容可合并到真实项目来源；空白样板不能视为已启用能力。
