---
status: Current
owner: docs-template
last_verified: 2026-09-29
---

# 软件自动化

适用于软件操作、工作流执行、浏览器 / 桌面自动化或本地执行器。

## 初始化

```sh
node scripts/init-docs.mjs ../my-project --profile software-automation
```

默认预览；显式 --write 才创建且不覆盖已有文件。基础与增量文件以 [机器清单](../profiles.json) 和 [通用说明](../README.md) 为准，不重复维护最小文件列表。

## 核验重点

从代表任务检查动作前提、实际反馈、失败恢复、幂等与撤销边界。区分模拟成功和外部系统实际完成，重试前核对未知副作用。

已有契约、任务或测试工具直接复用，专题内容可合并到真实项目来源；空白样板不能视为已启用能力。
