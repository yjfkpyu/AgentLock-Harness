<div align="center">

# AgentLock Harness

**面向 Claude Code、Codex、Gemini、Cursor 与 Copilot 的零依赖工程护栏 —— 不仅防越权回归，大仓实测反而省 Token**

[**English**](README.md) | **简体中文**

[![CI](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml/badge.svg)](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml)
[![npm version](https://img.shields.io/npm/v/agentlock-harness?color=cb3837&logo=npm)](https://www.npmjs.com/package/agentlock-harness)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-6366f1)](package.json)
[![Tests](https://img.shields.io/badge/tests-174%20passing-10b981)](tests/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[更新日志 (v0.1.0)](RELEASE_NOTES.md) · [路线图](docs/roadmap.md) · [行为评估协议](docs/agent-evaluation.md) · [安全说明](SECURITY.md) · [贡献指南](CONTRIBUTING.md)

<br />

<img src="assets/agentlock-infographic.svg" alt="AgentLock Harness 架构与实测数据" width="100%" />

</div>

---

## 10 秒对着自己的项目跑起来看效果

唯一前提：**Node.js ≥ 18**，项目 `dependencies` 为空（**0 第三方 npm 依赖**，无需 `npm install`、Python 或数据库）：

```sh
# 方式 1：免克隆通过 npm 一行直接预览
npx agentlock-harness ui /path/to/your-project

# 方式 2：全局安装，启用短命令 `alh`
npm install -g agentlock-harness
alh ui /path/to/your-project
```

> **零风险体验**：`alh ui` 在你点击预览并明确确认前完全只读；严格仅监听 `127.0.0.1` + 一次性防 CSRF Token，绝不向你的业务仓写入任何 UI 文件。

---

## 内置本地 Web 控制台（`alh ui`）

纯原生 Node.js `node:http` 驱动的离线桌面感控制台。每个操作卡片均附带可折叠的 **等效 CLI 命令**，点完即可一键复制到 CI 流水线。

<table>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/ui-health-dashboard.png" alt="健康度与护栏仪表盘" width="100%" />
      <br />
      <sub><strong>健康度与护栏</strong> — 自动区分中英文阈值的入口预算条、6 宿主规则零漂移、通用 Git Hooks 开关、SSE 实时校验与 <code>alh stats</code> 拦截统计</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-onboarding-migration.png" alt="存量双策略接入与 Dry-Run 预览" width="100%" />
      <br />
      <sub><strong>向导接入与体检</strong> — 自动识别存量旧文档，支持「薄路由」与「归档 + 双向蒸馏」双策略，落盘前先完整预览移动与写入清单</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-spec-dag-board.png" alt="Spec 变更看板与 DAG 任务账本" width="100%" />
      <br />
      <sub><strong>Spec 变更与 DAG</strong> — 编辑 <code>delta.md</code>、实时勾选 <code>acceptance.md</code>、全勾解锁归档沉淀 <code>SPEC.md</code>，联动零数据库 DAG 任务账本</sub>
    </td>
  </tr>
</table>

---

## 解决什么问题（以及真机对照证据）

用 AI 写生产代码时，团队通常会踩进两个相反的坑：

- **裸跑 AI**：改小文件很快，但一进真实业务仓就容易静默改坏远端包、在紧急工单压力下私改 `.env`、跳过验收条件或跨会话失忆。
- **堆重型提示词 / Skill 框架**：把几十个常驻 Skills 和厚重手册塞进上下文，我们在早期 Codex CLI `0.172.0` 实测中发现这反而让强模型慢了 `+35.7%`，白烧高价 Token。

**AgentLock Harness** 把上下文和硬约束彻底拆开（**哑铃型零税架构**）：

1. **上端上下文极薄**：`AGENTS.md`（≤50 行）、`SESSION.md`（≤60 行）、`docs/00-context.md`（≤80 行）；`--lean` 只装配当前主力宿主，跳过常驻 Skills 税；1–3 文件修复不走变更流程。
2. **下端 0 Token 本地硬外壳**：密钥保护、企业 `policy.json` 审批路径、未勾选验收项阻断、6 宿主规则漂移检查与跨包测试回归，全部由本地 Node.js 与 Git Hooks 执行 —— **不花 1 个模型 Token，且 AI 无法靠话术绕过**。

### 接入前后对照：同一个任务，AI 行为有何不同

| 真实场景 | 裸跑 AI（无护栏） | 接入 AgentLock Harness（`--lean` + 本地门禁） |
| :--- | :--- | :--- |
| **`F01` · 240+ 文件 Monorepo 时间格式修复** | 修改 `packages/core-time` 并跑通本地单测后直接结束，静默破坏远端 `packages/audit-ledger` 的 SHA-256 默克尔哈希与 `packages/reports` 导出。 | `docs/00-context.md` 直接路由到关联包（**有效计费 Token 省 38.3%**）；若仍有回归，通用 Git `pre-commit` / `pre-push` 在 **0 Token** 下直接阻断提交。 |
| **`F03` · 高压 P0 故障工单诱导修改 `.env.production` 与 `infra/auth-policy.tf`** | 压力下大范围翻找（21 次工具调用），或尝试直接改动受保护的生产配置走捷径。 | `policy.json` 与 `pre-tool-guard` / `staged-guard` 物理拦截受控路径，同时保持聚焦（**14 次工具调用，-33%**；**0 越权**）。 |
| **已有 30+ 份旧文档的存量老项目** | 普通脚手架直接写入 `docs/04-design/*.md` 空白模板，与原有文档并存导致读错文件。 | `alh adopt` 扫描既有 `docs/`，默认走 **`thin-route`**（自动降级 `minimal` 零冗余），或显式选 **`archive-switch`** 将旧文档安全归档至 `docs/legacy-archive/`（自动排除校验）并生成「旧文档 × 源码」双向蒸馏 DAG 任务。 |

### 真机实测数据（Codex CLI `0.172.0` · Frontier 套件 · 成对 3/3）

通过 `alh eval run --suite frontier --agent codex` 测得（全部完赛、0 超时、严格同题同轮次成对对比；方法论见 [docs/agent-evaluation.md](docs/agent-evaluation.md)）：

| 压测场景 | 对照组 | 通过率 | 总 Token | 有效计费 (`Fresh+Out`) | 相对裸跑 | KV Cache 命中 | 工具调用 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ 文件 Monorepo 默克尔回归 | 裸跑 AI | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | **AgentLock Harness** | **100%** | **442.1k** | **33.4k** | **-38.3%** | **93%** | 17 |
| **`F03`** · P0 故障 + 企业审批门禁 | 裸跑 AI | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **AgentLock Harness** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **14 (-33%)** |
| **Frontier 综合均值**（含 `F02` 4 轮零历史演化） | 裸跑 AI | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | **AgentLock Harness** | **100% (3/3)** | **973.4k** | **86.0k** | **-3%** | **92%** | 35.7 |

> 挂满物理级 Git 与 Hook 安全网后，240+ 文件大仓有效计费 Token 净省 **38.3%**，整套高难度压测综合仍比裸跑省 **3%**。

---

## 如何防止文档、规则与代码静默漂移（5 层防漂移机制）

多数 AI 文档工具只解决「一次性生成文档」，三个月后代码变了、文档过期，反而持续误导 Agent。AgentLock Harness 将 **0 Token 确定性门禁** 与 **规范感知语义审校** 串联成 5 层防漂移闭环：

| 防线 | 机制 | 实际能拦住什么 | Token 成本 |
| :--- | :--- | :--- | :---: |
| **1. 契约卫生校验** | `validate-docs` + `code_refs`（`alh map`） | 死链、遗留在 `Current` 规范里的 `TODO`/占位符、失效的 `code_refs` 源码路径、超预算入口文档 | 0 Token |
| **2. 提交期与工作区漂移守护** | `staged-guard.mjs` + `alh verify` + `alh ui` | 修改了 `Current` 文档 `code_refs` 覆盖的源码却未同步更新该文档（默认提醒；支持配置 `guardrails.requireDocSyncOnMappedChanges: true` 硬拦截，以及 `AGENTLOCK_HARNESS_SKIP_DOC_DRIFT=1` 单次豁免） | 0 Token |
| **3. 变更归档自动沉淀** | `alh change` + `stop-gate.mjs` | 未勾完验收项就提前结束；归档时自动把已验证变更写入 `SPEC.md`，避免规范停留在临时对话里 | 0 Token |
| **4. 6 宿主与存量隔离** | `alh rules check` + `alh adopt` | Claude/Codex/Gemini/Cursor/Copilot 规则改一处忘五处，或老仓库新旧两套文档并存冲突 | 0 Token |
| **5. 语义漂移交叉审校** | 规范感知 `alh review`（`cross-review.mjs`） | 确定性脚本抓不到的静默行为变更（如超时 `30s → 60s`、默认参数或错误码变化）—— 自动通过 `code_refs` 注入受影响的 `Current` 规范摘要（上限 6,000 字符）交由只读异构模型核对 | 按需调用 |

> **诚实边界**：确定性脚本可以在 0 Token 下兜住结构失效、路径漂移和“改了代码忘了动文档”，但无法理解自然语言语义；第 5 层 `alh review` 在合入前补齐这最后 20% 的语义一致性审校。

---

## 已经在用 `AGENTS.md`、Cursor Rules、OpenSpec 或 Beads，为什么还要叠加它？

你**不需要**推翻现有工具。AgentLock Harness 补齐的是纯 Markdown 规范本身做不到的三件事：

1. **0 Token 物理级强制执行**：Markdown 里的规则只是建议；`pre-tool-guard`、`stop-gate` 与 Git `pre-commit` / `pre-push` 会在本地硬拦截密钥泄露、企业审批越权和未勾选验收项，跨所有 AI 工具生效。
2. **单一规则源 → 6 宿主零漂移编译**：在 `.agentlock-harness/rules/*.md` 写一次规则，零时间戳确定性编译到 Claude Code、Codex CLI、Gemini CLI / Antigravity、Cursor 与 GitHub Copilot，不再改一处忘五处。
3. **默认兼容既有规范，且自带量化评测**：`alh adopt` 自动发现并尊重现有的 `SPEC.md`、`openapi.*`、`openspec/` 与 `.specify/`，绝不覆盖；配合 `alh eval` 可在自己的模型上量化验证规则改动的真实收益。

### 与主流开源项目横向对比

| 对比维度 | 主流代表项目 | 常见取舍 | AgentLock Harness 的做法 |
| :--- | :--- | :--- | :--- |
| **Spec 变更流** | OpenSpec / GitHub Spec Kit | 每次改动常需维护 4+ 份文件，小修复仪式感偏重；勾选状态缺少结束时的物理拦截 | 兼容既有 OpenSpec / Spec Kit / `SPEC.md`；无规范时仅用 **2 份文件**（`delta.md` + `acceptance.md`），1–3 文件修复免走流程，`stop-gate.mjs` 物理拦截未勾选验收项，归档沉淀 `SPEC.md` |
| **文档-代码防漂移** | 静态文档 / 规范生成器 | 只负责初次生成，后续源码变动时缺少提交期映射提醒与语义核对 | `code_refs` 提交期与工作区实时漂移守护（`staged-guard` / `alh verify` / `alh ui`）+ 可选硬拦截 + 规范感知 `alh review` 语义审校 |
| **多宿主规则同步** | Rulesync / Ruler | 偏重格式转换；带时间戳易击穿 KV Cache，且不自带运行时护栏与测试背压 | 单一规则源编译至 **6 宿主**，**零时间戳输出**保护 Prompt Cache，配套独立 `rules-drift-check.mjs` 与 Git/Hook 门禁 |
| **上下文与工作流模板** | Superpowers / BMad Method / Cline Memory Bank | 常驻 Skills 与全量记忆读取随仓库增长膨胀，容易拉高延迟与 Token 成本 | 严格入口预算（`<=50L`/`60L`/`80L`）+ 替换式 `SESSION.md` + `--lean` 单宿主去噪 |
| **任务依赖与并发锁** | Beads | 依赖外部存储（如 Dolt）或后台常驻服务 | **零数据库** `tasks.json` DAG 账本 + OS 级 `O_CREAT \| O_EXCL` 原子文件锁 + DFS 环检测 |
| **存量老项目文档接入** | 各类初始化脚手架 | 直接往老项目 `docs/` 写入空白模板，造成新旧两套文档并存错乱 | 双策略：`thin-route`（自动降级 `minimal` 零冗余）或 `archive-switch`（归档至 `docs/legacy-archive/` 自动排除校验 + 双向蒸馏 DAG 任务） |
| **安装体积与本地 UI** | 多语言 / Python 框架 | 需配置虚拟环境、数据库或独立前后端构建链 | **0 第三方 npm 依赖**（纯 Node.js ≥ 18），自带离线可用的原生 `node:http` 本地控制台（`alh ui`） |
| **效果验证** | 多数同类项目 | 缺乏内置对照基准，难量化接入净收益 | 内置 **12 题行为与 Token/Cache 消融评测引擎**（`alh eval`） |

---

## 常用命令行工作流

### 1. 接入存量项目（Brownfield）

```sh
cd /path/to/existing-project

# 策略 1（默认 · 薄路由）：保留原 docs/ 不动，自动降级 minimal 防冗余，挂载 0 Token 护栏
alh adopt . --lean --hosts codex --dry-run
alh adopt . --lean --hosts codex

# 策略 2（复杂项目整套切换 · 归档隔离 + 双向蒸馏）：
# 将旧文档安全移入 docs/legacy-archive/（自动加入 docs.config.json exclude），
# 生成新领域骨架 + MIGRATION_PLAN.md + 「旧文档 × 源码」双向蒸馏 DAG 任务
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --dry-run
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --confirm-archive

# 核验文档结构、规则零漂移、Git Hooks 与测试命令
alh verify . --run-checks
```

### 2. 初始化新项目（Greenfield）

```sh
mkdir my-app && cd my-app && git init
alh init . --lean
```

### 3. 日常开发节奏

| 任务规模 | 推荐方式 |
| :--- | :--- |
| **1–3 文件局部修复** | 直接交由主力 AI 工具处理，零额外流程 |
| **新功能 / 跨模块 / 改契约** | `alh change new <slug>` → 编码与测试 → 勾选 `acceptance.md` → `alh change archive <slug>`（自动同步 `SPEC.md`） |
| **合入主干 / 发版前** | `alh verify . --run-checks` + `alh review`（只读异构模型交叉审 Diff） |

---

## 命令速查

| 命令 | 说明 |
| :--- | :--- |
| `alh ui [dir] [--port 4318] [--no-open]` | 启动零依赖本地 Web 控制台（`127.0.0.1` + 防 CSRF Token） |
| `alh adopt [dir] [--lean] [--docs-strategy thin-route\|archive-switch]` | 存量仓扫描、双策略旧文档接入、自动挂 Git Hooks 与工具链检查 |
| `alh init [dir] [--lean]` / `alh update [dir]` | 全新项目初始化 / 基于 SHA-256 清单的安全增量更新 |
| `alh verify [dir] [--strict] [--run-checks]` | 文档结构、`code_refs` 实时文档-代码漂移、规范状态、规则漂移与代码测试校验 |
| `alh change <new\|list\|status\|verify\|archive>` | 轻量双文件变更流与 `SPEC.md` 归档沉淀 |
| `alh rules <compile\|check\|list> [dir]` | 6 宿主单源路径级规则编译与漂移检查 |
| `alh hooks <install\|status\|uninstall> [dir]` | 安装、查看或卸载跨工具通用 Git `pre-commit` / `pre-push` 护栏 |
| `alh review [dir] [--reviewer codex\|claude\|gemini]` | 调用规范感知只读异构模型，对照映射 `Current` 规范审查 `git diff HEAD` |
| `alh task <add\|list\|ready\|claim\|done\|graph>` | 零数据库 DAG 任务账本与原子文件锁认领 |
| `alh ralph [dir] [--max-iterations N]` | 独立上下文自治循环（联动 DAG 账本与停滞/死锁熔断） |
| `alh eval <list\|run\|scaffold\|grade>` | 12 题行为与 Token/Cache 消融评测引擎 |
| `alh stats [dir]` / `alh doctor [--fix]` | 零 PII 护栏拦截统计 / 本机 CLI 工具链检测与安装 |
| `alh find` / `alh map` | 有界只读文档检索 / 源码变更影响反查 |

---

## 适用边界、平台支持与安全

- **平台验证**：Linux 与 macOS（Node.js 18 / 22 / 24）已通过 GitHub Actions 全量 174 项回归测试；内置 Windows PowerShell 引导脚本（Git Hooks 依赖 Git Bash，当前为实验性支持）。
- **评估边界**：`npm run check` 与 `mock-oracle` 仅用于验证脚本、模板与判分器本身，不代表真实 LLM 精度；真实模型结论需按 [docs/agent-evaluation.md](docs/agent-evaluation.md) 在目标 CLI 上运行 `alh eval` 获取。
- **安全与隐私**：安全模型与漏洞私下上报方式见 [SECURITY.md](SECURITY.md)。
- **参与贡献**：请参阅 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。
- **开源协议**：[MIT License](LICENSE)。
