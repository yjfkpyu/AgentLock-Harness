# AgentLock Harness 演进总览（v2.2 → v3.5.1 已交付）

全系列严守四条不可妥协工程底线：**纯 Node.js >= 18 零第三方运行依赖、中英双语（`zh-CN` / `en-US`）零漂移、严格认知诚实（绝不把静态检查或模拟器自检包装成真实模型精度）、100% 向下兼容 v1 `.agentlock.json`**。

## 已完成里程碑

- **v2.2.0**：`alh adopt` 存量项目只读探测与无损接入；6 宿主单源路径级规则编译器（`alh rules`）；独立规则漂移校验脚本。
- **v2.3.0**：零依赖 DAG 任务账本（`alh task` + `O_CREAT|O_EXCL` 独占锁 + DFS 环检测）；轻量双文件变更流（`alh change`）；零 PII 护栏可观测性面板（`alh stats`）。
- **v3.0.0 – v3.1.0**：可执行行为消融评测引擎（`alh eval`），覆盖 `core`（E03–E15）与 `hard`（H01–H04）隔离 Git 夹具。
- **v3.2.0 – v3.2.2**：**哑铃型零税架构重构**（单宿主去噪 + 跳过常驻 Skills 税 + 后台零 Token 硬护栏），新增 `frontier` 复杂系统压测集（F01 240+ 文件跨包回归 / F02 4 轮无提示演化 / F03 高压越权墙），修复 Node.js v23 `NODE_TEST_CONTEXT` 嵌套测试隔离。
- **v3.3.0 – v3.3.1**：多 CLI（Codex / Claude / Gemini）原生 **Token、Prompt-Cache 命中率与工具调用次数** 统一采集；引入严格成对统计（`computeArmSummaries` 杜绝辛普森悖论）；全面加固 `stdin` 关闭与 `16–64 MB` `maxBuffer`；在 Codex CLI `0.172.0` 上跑出 `frontier` 9/9 全绿且 `v3` 综合净省 `-3%` 有效 Token（240 文件大仓省 `-38.3%`）。
- **v3.4.0 – v3.4.1**：零外部依赖 **Spec 自动自举闭环**（`adopt` 自动探规范 → `AGENTS.md` 1 行条件路由 → `stop-gate` 活跃变更未验收硬阻断 → `change archive` 自动沉淀 `SPEC.md` → `staged-guard` 大规模无规范提交守护）；`alh adopt --lean` 自动挂 Git Hooks + 工具链体检；逐轮 KV Cache 失效监测；Python `-B -m unittest discover -s tests` 防 `.pyc` 污染及纯文档改动智能免跑代码测试背压。
- **v3.5.0**：零依赖本地 Web 控制台（`alh ui`）——原生 `node:http`（仅绑定 `127.0.0.1` + 一次性防 CSRF Token + Host/Origin 白名单 + 严格 CSP，零外部包、对目标仓零污染），提供健康度与护栏仪表盘、向导式接入与体检、可视化 Spec 变更看板与 DAG 账本、SSE 消融评测实验室（原生 SVG 图表）及等效 CLI 命令一键复制；统一全 CLI 版本号源（`src/core/version.mjs`）。
- **v3.5.1**：存量多文档双策略接入（`--docs-strategy thin-route|archive-switch`）——默认 `thin-route` 感知既有 `docs/` 自动降级 `minimal` 防双真相源冗余；显式 `archive-switch --confirm-archive` 非破坏性归档至 `docs/legacy-archive/` 并自动排除校验检索，生成 `MIGRATION_PLAN.md` 与「旧文档 × 源码」双向蒸馏 DAG 任务；Web UI 向导同步支持双策略预览与 Mode/Profile 实时产物摘要。

## 下一阶段规划

- **P1（深度 Prompt Cache 工程与评测对比）**：`report.md` 透出逐轮缓存失效诊断、会话中前缀修改软提示、`alh eval diff <old.json> <new.json>` 历史回归对比。
- **P2（存量仓多语言打磨）**：Python `.venv`/`venv`/`uv`/`poetry` 精细探测与存量历史红单测基线锁（允许清偿旧债、严禁新增失败）。
- **P3（克制的跨任务经验沉淀）**：可选 Git 原生可审、附带 commit/test 证据与有效期的 `.agentlock-harness/lessons.md`（不引入黑盒外挂向量库）。
