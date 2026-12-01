---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# 项目类型配置

配置用于选择起步文档，不保存项目事实，也不预设必须采用的架构。默认 minimal 适用于所有软件项目。

机器清单的唯一来源为 [profiles.json](profiles.json)。每种配置共享六份基础文档和一份按需接入指南，再按类型添加少量专题；需要时继续从文档样板库选取。先选择最接近的一项；后续可按真实需要用增量更新添加另一项，不叠加全部清单。

| 配置 | 使用范围 | 说明 |
|---|---|---|
| minimal | 任意软件、脚本、数据、移动端、桌面或固件项目 | 基础入口与按需接入指南 |
| cli-tool | 命令行工具 | [参考](cli-tool/README.md) |
| web-saas | Web 应用和服务 | [参考](web-saas/README.md) |
| library-sdk | 库与 SDK | [参考](library-sdk/README.md) |
| agent-platform | 产品本身包含智能体 | [参考](agent-platform/README.md) |
| software-automation | 软件或工作流自动化产品 | [参考](software-automation/README.md) |
| multi-agent | 多执行者开发协作 | [参考](multi-agent/README.md) |

使用方式与覆盖保护见 [初始化清单](../NEW_PROJECT_CHECKLIST.md)。已有项目按 [迁移指南](../MIGRATION.md) 逐步接入，不直接复制样板替换已确认内容。
