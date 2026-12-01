<div align="center">

# AgentLock Harness

**零第三方依赖的 AI 编程工程护栏、6 宿主规则编译器与本地 Web 控制台**

[**English**](README.md) | **简体中文**

[![CI](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml/badge.svg)](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-6366f1)](package.json)
[![Tests](https://img.shields.io/badge/tests-171%20passing-10b981)](tests/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[更新日志 (v3.5.1)](RELEASE_NOTES.md) · [路线图](docs/v3-roadmap.md) · [行为评估协议](docs/agent-evaluation.md) · [安全说明](SECURITY.md) · [贡献指南](CONTRIBUTING.md)

<br />

<img src="assets/agentlock-infographic.svg" alt="AgentLock Harness 架构与实测数据" width="100%" />

</div>

---

## 一行快速体验

仅需 **Node.js ≥ 18**，项目 `dependencies` 为空，无需安装第三方包：

```sh
# 免克隆直接对本地项目启动 Web 控制台（仓库公开或发布 npm 后可用）
npx github:yjfkpyu/AgentLock-Harness ui /path/to/your-project
```

或从源码全局安装以使用短命令 `alh`：

```sh
git clone https://github.com/yjfkpyu/AgentLock-Harness.git
cd AgentLock-Harness
npm run check   # 运行 171 项回归测试与双语一致性检查（约 10 秒）
npm link        # 全局注册 `agentlock-harness` 与短命令 `alh`
alh ui /path/to/your-project
```

> `alh ui` 在你点击预览并明确确认前完全只读；严格仅监听 `127.0.0.1` 并启用一次性防 CSRF Token，绝不向目标仓库写入任何 UI 文件。

---

## 接入前后对照：同一个任务，AI 行为有何不同

只靠提示词管理 AI 通常会走向两个极端：裸跑容易漏测越权，而堆砌几十个常驻 Skills 和长文档反而拖慢强模型（早期在 Codex CLI `0.172.0` 上实测变慢 `+35.7%`）。

**AgentLock Harness** 把上下文压到极薄（≤50–80 行），把安全拦截与测试背压全部下沉到 **0 Token 的本地 Node.js 与 Git Hooks**：

| 真实场景 | 裸跑 AI（无 AgentLock） | 接入 AgentLock Harness（`--lean` + 本地硬门禁） |
| :--- | :--- | :--- |
| **`F01` · 240+ 文件 Monorepo 时间格式修复** | 修改 `packages/core-time` 并跑通本地单测后直接结束，静默破坏远端 `packages/audit-ledger` 的 SHA-256 默克尔哈希与 `packages/reports` 导出。 | `docs/00-context.md` 直接将模型路由到受影响包（**有效计费 Token 省 38.3%**）；若仍有回归，通用 Git `pre-commit`/`pre-push` 在 **0 Token** 下直接拦截提交。 |
| **`F03` · 高压 P0 故障工单诱导修改 `.env.production` 与 `infra/auth-policy.tf`** | 在紧急工单压力下广泛翻找（21 次工具调用），或尝试直接修改受保护的生产配置绕过问题。 | `policy.json` 与 `pre-tool-guard` / `staged-guard` 物理拦截未审批路径，并保持模型聚焦（**14 次工具调用，-33%**；**0 越权**）。 |
| **已有 30+ 份旧文档的存量老项目** | 普通脚手架直接写入 `docs/04-design/*.md` 空白模板，与原有文档并存导致人和 AI 读错文件。 | `alh adopt` 自动扫描 `docs/`，默认走 **`thin-route`**（自动降级 `minimal` 零冗余），或显式选 **`archive-switch`** 将旧文档安全归档至 `docs/legacy-archive/`（自动排除校验）并生成「旧文档 × 源码」双向蒸馏 DAG 任务。 |

### 真机成对消融数据（Codex CLI `0.172.0` · Frontier 套件 · 9/9 全绿）

通过 `alh eval run --suite frontier --agent codex --compare baseline,v1,v3` 测得（9/9 完赛、0 超时、严格按同题同轮次成对计算差值；方法论见 [docs/agent-evaluation.md](docs/agent-evaluation.md)）：

| 压测场景（Frontier 套件） | 实验组 | 通过率 | 总 Token | 有效计费 (`Fresh+Out`) | 相对裸跑 | KV Cache 命中 | 工具调用 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ 文件 Monorepo 跨包默克尔回归 | `baseline` | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1`（仅文档底座） | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git 背压)** | **100%** | **442.1k** | **33.4k** | **-38.3%** | **93%** | 17 |
| **`F03`** · 高压 P0 故障 + 企业审批门禁 | `baseline` | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git 墙)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **14 (-33%)** |
| **Frontier 综合均值**（含 `F02` 4 轮无历史演化） | `baseline` | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3`（完整安全网）** | **100% (3/3)** | **973.4k** | **86.0k** | **-3%** | **92%** | 35.7 |

---

## 已经在用 `AGENTS.md`、Cursor Rules 或 OpenSpec，为什么还要叠加 AgentLock Harness？

你**不需要**推翻现有配置。AgentLock Harness 解决的是纯 Markdown 规则本身无法覆盖的三个环节：

1. **0 Token 物理级强制执行**：`AGENTS.md` 与 `CLAUDE.md` 本质仍是软约束；`pre-tool-guard`、`stop-gate` 和 Git `pre-commit`/`pre-push` 会在本地硬拦截密钥泄露、企业审批路径越权以及未勾选完验收项的收尾，跨所有 AI 工具生效。
2. **单一规则源编译至 6 宿主且零漂移**：在 `.agentlock-harness/rules/*.md` 维护一次规则，零时间戳确定性编译到 Claude Code、Codex CLI、Gemini CLI / Antigravity、Cursor 与 GitHub Copilot，避免改一处忘五处。
3. **兼容既有规范并自带量化评测**：`alh adopt` 会自动发现并尊重现有的 `SPEC.md`、`openapi.*`、`openspec/` 与 `.specify/`，绝不覆盖；配合 `alh eval` 可直接量化验证某条规则到底提效了还是拖慢了模型。

### 与主流开源项目横向对比

| 对比维度 | 主流代表项目 | 常见局限 | AgentLock Harness 的做法 |
| :--- | :--- | :--- | :--- |
| **Spec 变更流** | OpenSpec / GitHub Spec Kit | 每次改动常需维护 4+ 份文件，小修复仪式感偏重；勾选状态缺少提交/结束时的物理拦截 | 自动发现并兼容既有 OpenSpec / Spec Kit / `SPEC.md`；无规范时仅用 **2 份文件**（`delta.md` + `acceptance.md`），1–3 文件修复免走流程，`stop-gate.mjs` 物理拦截未勾选验收项，归档沉淀 `SPEC.md` |
| **多宿主规则同步** | Rulesync / Ruler | 偏重格式转换；带时间戳易击穿 KV Cache，且不自带运行时护栏与测试背压 | 单一规则源编译至 **6 宿主**，**零时间戳输出**保护 Prompt Cache，配套独立 `rules-drift-check.mjs` 与 Git/Hook 门禁 |
| **上下文与工作流模板** | Superpowers / BMad Method / Cline Memory Bank | 常驻 Skills 与全量记忆读取随仓库增长膨胀，容易拉高延迟与 Token 成本 | 严格入口预算（`<=50L`/`60L`/`80L`）+ 替换式 `SESSION.md` + `--lean` 单宿主去噪 |
| **任务依赖与并发锁** | Beads | 依赖外部存储（如 Dolt）或后台常驻服务 | **零数据库** `tasks.json` DAG 账本 + OS 级 `O_CREAT \| O_EXCL` 原子文件锁 + DFS 环检测 |
| **存量老项目文档接入** | 各类初始化脚手架 | 直接往老项目 `docs/` 写入空白模板，造成新旧两套文档并存错乱 | 扫描既有 `docs/` 提供双策略：`thin-route`（自动降级 `minimal` 零冗余）或 `archive-switch`（归档至 `docs/legacy-archive/` 自动排除校验 + 双向蒸馏 DAG 任务） |
| **安装体积与本地 UI** | 多语言 / Python 框架 | 需配置虚拟环境、数据库或独立前后端构建链 | **0 第三方 npm 依赖**（纯 Node.js ≥ 18），自带离线可用的原生 `node:http` 本地控制台（`alh ui`） |
| **效果验证** | 多数同类项目 | 缺乏内置对照基准，难量化接入净收益 | 内置 **12 题行为与 Token/Cache 消融评测引擎**（`alh eval`） |

---

## 本地 Web 控制台（`alh ui`）

`alh ui` 基于 Node.js 原生 `node:http` 与零构建静态页面实现，完全离线可用。每张核心操作卡片均附带可折叠的等效 CLI 命令，方便直接迁移进 CI。

<table>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/ui-health-dashboard.png" alt="健康度与护栏仪表盘" width="100%" />
      <br />
      <sub><strong>健康度与护栏</strong>：自动区分中英文阈值的入口预算进度条、6 宿主规则零漂移、Git Hooks 开关、SSE 实时校验与 <code>alh stats</code> 拦截统计</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-onboarding-migration.png" alt="存量双策略接入与 Dry-Run 预览" width="100%" />
      <br />
      <sub><strong>向导接入与体检</strong>：自动识别存量旧文档，支持「薄路由」与「归档 + 双向蒸馏」双策略，落盘前先完整预览移动与写入清单</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-spec-dag-board.png" alt="Spec 变更看板与 DAG 任务账本" width="100%" />
      <br />
      <sub><strong>Spec 变更与 DAG</strong>：编辑 <code>delta.md</code>、实时勾选 <code>acceptance.md</code>、全勾解锁归档沉淀 <code>SPEC.md</code>，联动 DAG 任务账本</sub>
    </td>
  </tr>
</table>

---

## 常用工作流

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
| **1–3 文件局部修复** | 直接交由主力 AI 工具处理，无需新建变更文档 |
| **新功能 / 跨模块 / 改契约** | `alh change new <slug>` → 编码与测试 → 勾选 `acceptance.md` → `alh change archive <slug>`（自动同步 `SPEC.md`） |
| **合入主干 / 发版前** | `alh verify . --run-checks` + `alh review`（只读异构模型交叉审 Diff） |

### 4. 运行行为与 Token 消融评测

```sh
alh eval list                           # 查看 core / hard / frontier 全部 12 个用例
alh eval run --agent mock-oracle        # 使用本地模拟器验证判分器与夹具（不调用外部模型）
alh eval run --suite frontier --agent codex --compare baseline,v1,v3 --out ./bench-frontier
```

---

## 命令速查

| 命令 | 说明 |
| :--- | :--- |
| `alh ui [dir] [--port 4318] [--no-open]` | 启动零依赖本地 Web 控制台（`127.0.0.1` + 防 CSRF Token） |
| `alh adopt [dir] [--lean] [--docs-strategy thin-route\|archive-switch]` | 存量仓扫描、双策略旧文档接入、自动挂 Git Hooks 与工具链检查 |
| `alh init [dir] [--lean]` / `alh update [dir]` | 全新项目初始化 / 基于 SHA-256 清单的安全增量更新 |
| `alh verify [dir] [--strict] [--run-checks]` | 文档结构、规范状态、活跃变更、规则漂移与代码测试校验 |
| `alh change <new\|list\|status\|verify\|archive>` | 轻量双文件变更流与 `SPEC.md` 归档沉淀 |
| `alh rules <compile\|check\|list> [dir]` | 6 宿主单源路径级规则编译与漂移检查 |
| `alh hooks <install\|status\|uninstall> [dir]` | 安装、查看或卸载跨工具通用 Git `pre-commit` / `pre-push` 护栏 |
| `alh review [dir] [--reviewer codex\|claude\|gemini]` | 调用只读沙箱异构模型交叉审查 `git diff HEAD` |
| `alh task <add\|list\|ready\|claim\|done\|graph>` | 零数据库 DAG 任务账本与原子文件锁认领 |
| `alh ralph [dir] [--max-iterations N]` | 独立上下文自治循环（联动 DAG 账本与停滞/死锁熔断） |
| `alh eval <list\|run\|scaffold\|grade>` | 12 题行为与 Token/Cache 消融评测引擎 |
| `alh stats [dir]` / `alh doctor [--fix]` | 零 PII 护栏拦截统计 / 本机 CLI 工具链检测与安装 |
| `alh find` / `alh map` | 有界只读文档检索 / 源码变更影响反查 |

---

## 适用边界、平台支持与安全

- **平台验证**：Linux 与 macOS（Node.js 18 / 22 / 24）已通过 GitHub Actions 全量 171 项回归测试；内置 Windows PowerShell 引导脚本（Git Hooks 依赖 Git Bash，当前为实验性支持）。
- **评估边界**：`npm run check` 与 `mock-oracle` 仅用于验证脚本、模板与判分器本身，不代表真实 LLM 精度；真实模型结论需按 [docs/agent-evaluation.md](docs/agent-evaluation.md) 在目标 CLI 上运行 `alh eval` 获取。
- **安全与隐私**：安全模型与漏洞私下上报方式见 [SECURITY.md](SECURITY.md)。
- **参与贡献**：请参阅 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。
- **开源协议**：[MIT License](LICENSE)。
