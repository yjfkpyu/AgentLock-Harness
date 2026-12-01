---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# 文档样板索引

本页供选取专题时查阅，不是每次任务的必读内容。真实项目的索引只列启用的文档；初始化器会生成精简索引。所有样板中的项目事实都需要核验后填写。

默认入口：[协作规则](../AGENTS.md)、[当前快照](../SESSION.md)、[任务路由](00-context.md)。维护时参考 [维护规则](../DOCS_MAINTENANCE.md) 和 [通用约定](08-process/conventions.md)。

## 需求与架构

| 样板 | 何时有价值 |
|---|---|
| [愿景](01-vision/README.md) | 需要对齐产品定位与成功标准 |
| [PRD](02-requirements/PRD.md) / [用例](02-requirements/use-cases.md) | 行为要求需要长期复用 |
| [术语](02-requirements/glossary.md) | 存在容易混淆的项目概念 |
| [总体架构](03-architecture/system-architecture.md) | 需要解释实际模块、连接与边界 |
| [集成架构](03-architecture/integration-architecture.md) | 存在外部依赖与兼容约束 |
| [方法框架](03-architecture/composite-ai-framework.md) | 有独立且稳定的方法需要解释，普通项目可省略 |

## 专题契约

| 样板 | 何时有价值 |
|---|---|
| [详细设计选取](04-design/README.md) | 决定本项目启用哪些专题 |
| [外部接口](04-design/external-api-spec.md) / [最小接口](04-design/phase1-minimal-implementation-interfaces.md) | 对外行为、兼容或跨组件协作 |
| [数据模型](04-design/data-model.md) / [存储](04-design/storage-schema.md) | 状态、持久化及迁移 |
| [安全边界](04-design/safety-governance.md) / [责任](04-design/responsibility-model.md) | 需要明确权限、操作与责任 |
| [代表场景](04-design/sample-scenarios-architecture-refinement.md) | 复杂流程需要核对输入到副作用的完整路径 |
| [运行控制](04-design/runtime-control-plane-spec.md) | 产品确有运行控制与恢复机制 |
| [Agent](04-design/agent-specs.md) / [能力组合](04-design/task-capability-architecture-and-evolution.md) | 产品本身具备这些机制 |
| [A2A](04-design/a2a-integration-spec.md) / [MCP](04-design/mcp-interface-spec.md) / [Skill](04-design/skill-syntax-spec.md) | 产品实际提供或消费对应协议，不能仅因使用 AI 开发而启用 |

## 范围与决策

| 样板 | 维护边界 |
|---|---|
| [功能登记册](05-project/feature-registry.md) | 功能范围与状态摘要；已有系统可替代 |
| [后续候选](05-project/evolution-backlog.md) | 未来需求及触发条件 |
| [路线图](05-project/roadmap.md) | 阶段目标与取舍 |
| [ADR](05-project/adr/README.md) / [技术选型](05-project/tech-stack.md) | 决策理由，避免重复登记同一取舍 |
| [风险](05-project/risk-register.md) | 需要长期追踪的具体风险 |
| [代码反查](05-project/doc-code-map.md) | 按变更路径查询相关规范 |
| [阶段视图](05-project/stage-view.md) / [交付视图](05-project/master-delivery-tracker.md) | 可选派生视图，不另建手工状态表 |

## 工程与过程

| 样板 | 用途 |
|---|---|
| [工程约束](06-dev-guide/SPEC.md) / [工程入口](06-dev-guide/project-scaffold.md) | 项目特有约束与真实注册路径 |
| [编码约定](06-dev-guide/coding-standards.md) | 现有工具无法表达的必要规则 |
| [测试策略](06-dev-guide/testing-strategy.md) / [部署](06-dev-guide/deployment-architecture.md) | 风险分级验证和交付证据 |
| [交互面](07-frontend/README.md) / [角色](07-frontend/user-personas.md) | 项目实际存在的交互和权限 |
| [过程库](08-process/README.md) / [一致性审查](08-process/review.md) | 调查、交接、调试、审查等按需方法 |
| [轻量检索与工具](../scripts/README.md) | 按主题或代码路径查文档，校验结构与安全增量更新 |
| [讨论](discussions/README.md) / [计划](plans/README.md) / [候选设计](proposed-design/README.md) | 尚未稳定的工作材料 |
| [临时参考](temp-reference/README.md) | 外部输入的隔离位置，不作为默认事实 |

历史设计清单仅作 [旧入口指针](design-checklist.md)。文档多不等于覆盖充分；每个重要主题应能定位真实代码、认可契约和相应证据。
