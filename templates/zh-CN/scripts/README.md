---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# 文档工具

Node.js 18 或以上，无第三方依赖。所有路径参数以项目根为基准，Markdown 链接按所在文件解析。工具不会执行文档中的命令。

CLI 可从符号链接或系统路径别名启动；文档扫描与写入目标仍保持原有符号链接保护。

## 结构校验

```sh
node scripts/validate-docs.mjs . --mode project
node scripts/validate-docs.mjs . --mode template --json
```

默认使用 docs.config.json 的模式与范围；无配置时仅扫描基础入口和 docs，不遍历整仓库。exclude 支持目录名或仓库根相对路径，显式扫描入口也遵守排除规则；符号链接不递归扫描。未知配置字段会报错，不静默回退。两套分发的工具诊断统一使用英文。

- 两种模式均检查入口存在、元数据、链接目标、入口预算提示和必读依赖环。
- template 允许样板占位；project 拒绝 Current 正文的占位内容，提示 Draft / Unverified 的核验状态。
- Current 日期必须有效；不要求日期等于今天，不按日期距今天数判定过期，也不自动刷新日期。日期含义见 [通用约定](../docs/08-process/conventions.md)，真实时效要求仍按项目规则核验。
- kind: task 检查目标、范围、验收与验证标题；已有任务格式不强制转换。
- 普通代码路径与 glob 的固定目录前缀不存在时提示；不声称检查了完整匹配集合或语义一致性。
- 相对链接须位于项目内且目标存在；不联网、不检查页内锚点，不把代码块示例当作真实链接；这是有限的 Markdown 扫描器，不是完整 CommonMark 解析器。

退出码 0 表示未发现结构错误；1 表示结构、配置或命令错误。预算默认提示，--strict 可将所有提示用于门禁。即使通过，仍可能存在未初始化文档、错误实现或未完成验收。

校验器只读，不改正文、元数据或文件修改时间；重复检查不应产生文档差异。检查输出的运行时间若需留存，放入 CI 或任务回执，不回填所有被检查文件。

## 代码影响提示

```sh
node scripts/doc-map.mjs . --changed src/query.js --changed tests/query.test.js
node scripts/doc-map.mjs . --json
```

从启用文档的 code_refs 或兼容字段 code_owns 读取映射；支持仓库根相对路径、*、**、?。Superseded / Archived 不作为当前提示；其他结果显示状态。多个文档匹配正常，无匹配也不证明无需同步。

只输出查询结果，不维护第二份手工映射表，不执行代码或修改项目。

## 轻量检索

```sh
node scripts/doc-find.mjs . --topic "CLI 参数" --changed src/cli/run.js
node scripts/doc-find.mjs . --topic API --limit 5 --max-chars 2400 --json
```

显式指定主题或代码路径；只返回文档路径、状态、匹配理由和小节行号，不输出正文，不创建索引数据库。先根据提示选取必要原文；无命中不证明没有约束。Draft 仍需核验，命中 Current 也不是实现证据。

默认最多 5 条、完整标准输出最多 2,400 个 Unicode 字符，含 JSON 包装和换行；可显式调整为 1–20 条、512–12,000 字符。超出移除末尾结果并计入 omitted，JSON 保持可解析。两种输出相同输入具有相同顺序，不含时间戳。

沿配置范围列举文件，最多读取前 1,000 份文档，每份最多 16 KiB；仅匹配路径、标题、小节和 trigger / scope / code_refs。正文深处可能不被检索。总 glob 匹配工作量有上限；scan.partial 表示读取截断、候选过多、元数据问题或匹配预算耗尽，应缩小 documentRoots 或直接检查目标来源。这里只限制内容读取，目录列举仍按配置范围进行，不适合将整仓库设为检索根。

此命令不调用模型、不执行文档命令、不改文件。输出字符数不是 token 数，也不证明缓存命中。

## 元数据格式

为保持无依赖，解析器只支持顶层字段、普通或引号字符串、JSON 字符串数组、缩进的字符串列表；支持 UTF-8 BOM、LF / CRLF 与行尾注释。复杂嵌套、多行块和 YAML 锚点会报错，应放进独立证据文件或换用项目已有完整 YAML 工具。

## 初始化（在模板库中执行）

```sh
node scripts/init-docs.mjs ../my-project --profile minimal
node scripts/init-docs.mjs ../my-project --profile minimal --write
```

首次初始化默认预览；写入前检查全部目标，已有文件或符号链接会拒绝写入。实际创建使用独占模式；并发或磁盘错误可能留下部分文件，按失败回执检查实际结果。

同一模板与配置生成相同文件内容，不注入当前时间或目标机器路径，也不为沿用模板而刷新其核验日期。已有项目按实际变化维护，不通过重复初始化刷新文档。

所有配置除六份基础文档外，均附带按需项目接入指南，以保证 AGENTS 的条件路由可用；不复制整套过程库，也不将该指南列为默认必读。

初始化器仅随模板库分发；生成项目只带校验、反查、检索与共享解析工具。类型清单位于模板 profiles/profiles.json。项目只需调整 docs.config.json 的扫描范围、必需入口及预算。

## 增量更新（在模板库中执行）

```sh
node scripts/init-docs.mjs ../my-project --update --profile web-saas --json
node scripts/init-docs.mjs ../my-project --update --profile web-saas --write --json
```

初始化记录 `.agentlock.json`：语言、已启用配置、来源指纹、文件归属和内容哈希，不含时间戳。更新合并配置并增加缺少的专题。AGENTS、SESSION、工程入口、项目文档和配置只播种一次；即使仍与样板相同也不替换，不删除文件，不自动重排项目索引。新增专题依据命令回执按需接入原路由。

仅固定清单中的工具资产受管理。未修改资产可升级；已修改或归属未知的工具产生 conflict，写入前停止。预览仍会返回各项状态，应查看 changes；内容不变则不写回，重复执行保持 mtime。没有清单的旧项目按迁移指南手工合并，不扫描认领，也没有 force 覆盖选项。

执行前及每份写入前重新检查目标；拒绝项目内外的符号链接。单个工具替换使用临时文件及 rename；这不能消除外部编辑器的全部竞态，也不提供跨文件事务。失败时 JSON 的 writtenFiles 记录已完成文件，attemptedFiles 与 failedFile 指明已尝试及失败位置；失败位置可能已有部分内容。先检查现场，必要时恢复本次工具至原基线后重试，不能自动认领新的哈希。真实项目文档始终留在其原来源。

## 工具回归（在 AgentLock 仓库根目录执行）

```sh
npm test
```

测试覆盖裁剪后初始化、覆盖保护、两种校验模式、换行与编码、路径边界、代码块、依赖环和映射。业务验证继续使用项目自己的测试与验收流程。
