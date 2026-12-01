---
status: Current
owner: docs-template
last_verified: 2026-09-29
---

# 库与 SDK

适用于被其他项目集成的库、SDK 和插件。重点说明公共 API、兼容承诺、错误模型和版本策略。

## 初始化

```sh
node scripts/init-docs.mjs ../my-project --profile library-sdk
```

默认预览；显式 --write 才创建且不覆盖已有文件。基础与增量文件以 [机器清单](../profiles.json) 和 [通用说明](../README.md) 为准，不重复维护最小文件列表。

## 核验重点

沿导出入口检查消费者与示例，避免只实现内部函数而未公开可用。关注兼容测试和包分发结果，内部重构不应无意改变公共行为。

已有契约、任务或测试工具直接复用，专题内容可合并到真实项目来源；空白样板不能视为已启用能力。
