---
status: Current
owner: docs-template
last_verified: 2026-09-29
---

# 并行开发协作

适用于多个开发者或智能体并行工作，不依赖具体智能体产品。

## 初始化

```sh
node scripts/init-docs.mjs ../my-project --profile multi-agent
```

默认预览；显式 --write 才创建且不覆盖已有文件。基础与增量文件以 [机器清单](../profiles.json) 和 [通用说明](../README.md) 为准，不重复维护最小文件列表。

## 核验重点

优先使用已有任务系统和工作区隔离；认领需要原子性，Markdown 不是锁。任务证据独立记录，集成者核验合并结果并维护共享快照。

已有契约、任务或测试工具直接复用，专题内容可合并到真实项目来源；空白样板不能视为已启用能力。
