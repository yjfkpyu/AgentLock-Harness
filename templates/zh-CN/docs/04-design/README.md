---
status: Draft
owner: project-owner
---

# 按需专题设计

用于长期需要复用的契约、边界、不变式与关键取舍。设计可以随实现和实验迭代，不要求开工前冻结全部章节。

先判断现有 README、Schema、接口文档或专题能否承接；只有独立主题才新增文件。引用代码、注册或调用入口，区分认可规范、已有实现和已验证范围。

| 实际需要 | 可选样板 |
|---|---|
| 对外接口或跨组件行为 | external-api-spec、phase1-minimal-implementation-interfaces |
| 状态、数据和持久化 | data-model、storage-schema |
| 权限、操作和责任 | safety-governance、responsibility-model |
| 复杂交互与失败恢复 | sample-scenarios-architecture-refinement |
| 产品有运行控制机制 | runtime-control-plane-spec |
| 产品本身是智能体或工具平台 | agent-specs，以及实际需要的 MCP、A2A、Skill 专题 |

使用智能体开发普通软件不要求启用最后一行。所有路径与示例需要按真实项目填写；文件存在不代表相应模块存在。样板清单见 [文档索引](../README.md)。
