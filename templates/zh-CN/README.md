# 面向智能体协作的软件开发文档模板

用于提高长期软件开发的质量、稳定性与可接续性，适用于服务、应用、CLI、库、数据系统、桌面软件、固件及混合项目。

核心目标：

- 修改前找到已有实现、调用方、测试和约束，减少凭印象另起一套实现。
- 区分需求、现有行为和验证结果，不把计划、文件存在或旧测试记录当作完成证据。
- 新会话从少量入口恢复当前工作，再核对实际工作区。
- 把重复操作交给脚本，把设计与问题求解空间留给智能体。
- 根据项目需要启用文档，避免维护多个进度和事实副本。

## 快速使用

新项目先预览初始化结果（Node.js 18 或以上，无第三方依赖）：

```sh
node scripts/init-docs.mjs ../my-project --profile minimal
node scripts/init-docs.mjs ../my-project --profile minimal --write
node ../my-project/scripts/validate-docs.mjs ../my-project --mode project
```

首次初始化默认只预览；写入前检查全部目标文件，已有文件不会被覆盖。已有项目参考 [迁移指南](MIGRATION.md)，不要用模板替换真实项目事实。

基础集合为六份文档：`AGENTS.md`、`SESSION.md`、`docs/00-context.md`、`docs/README.md`、`DOCS_MAINTENANCE.md`、`docs/08-process/conventions.md`。它们分别承担执行约束、当前快照、任务路由、按需索引、维护规则和术语定义；每次任务默认只读取前三者的相关内容。

最小配置另外分发一份 [项目接入指南](docs/08-process/project-intake.md)，共七份 Markdown 文档（不计脚本说明）；它只在项目背景缺失且影响当前方向时读取。文件随项目保存，不意味着每次加载。初始化产生的是待核验样板，按 [初始化清单](NEW_PROJECT_CHECKLIST.md) 建立真实说明；没有实现或验证时明确写“未实现”“未验证”。

## 分层加载

| 层次 | 职责与读取方式 |
|---|---|
| 全局约定：AGENTS | 保留跨任务约束、关键边界和触发入口 |
| 当前状态与路由：SESSION、docs/00-context | 定位本次工作、实现与相关资料，读取适用部分 |
| 专题与证据：具体规范、过程指南、代码、测试 | 命中任务或问题后深入到相关小节，不沿链接递归遍历 |

已有入口足以回答问题时停止展开；每一层只维护自己的信息，不把细节换个入口继续全量加载。入口预算与维护原则见 [维护规则](DOCS_MAINTENANCE.md)。

## 按需扩展

[项目类型配置](profiles/README.md) 提供小型起步集合。[完整文档索引](docs/README.md) 保留专题样板；未启用的文件不属于项目事实。使用智能体开发软件，不要求产品本身具备 Agent、MCP、A2A 或技能体系。

已有 Issue、OpenSpec、项目看板或 ADR 可继续使用，不为满足模板重复建账。复杂流程、并行协作和连续自主执行均按实际任务启用。

## 检查与工具

```sh
node scripts/validate-docs.mjs . --mode template
node scripts/doc-map.mjs . --changed src/example.js
node scripts/doc-find.mjs . --topic API --changed src/example.js
```

持有初始化清单的项目可用 `init-docs.mjs <target> --update --profile <name>` 预览增补，`--write` 才执行；项目文档与快照保留。详见 [脚本说明](scripts/README.md)。结构校验不能证明业务实现正确；代码反查只提示影响面；验证记录只证明其对应版本、环境与范围。

本库的规模不代表单次上下文预算。评价标准是任务正确率、返工和交接成本；不以文件数量、填表完整度或强制流程数量衡量成熟度。
