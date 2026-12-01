---
status: Current
owner: docs-template
last_verified: 2026-09-29
---

# 命令行工具

适用于 CLI、离线脚本及开发工具。优先明确命令、参数、退出码、输入输出和配置优先级。

## 初始化

```sh
node scripts/init-docs.mjs ../my-project --profile cli-tool
```

默认预览；显式 --write 才创建且不覆盖已有文件。基础与增量文件以 [机器清单](../profiles.json) 和 [通用说明](../README.md) 为准，不重复维护最小文件列表。

## 核验重点

沿真实命令注册路径核对实现；关注错误输入、兼容参数和分发后的运行环境。简单工具可把契约合并进已有 README。

已有契约、任务或测试工具直接复用，专题内容可合并到真实项目来源；空白样板不能视为已启用能力。
