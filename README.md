<div align="center">

# AgentLock Harness

**零第三方依赖的 AI 编程工程护栏、6 宿主规则编译器与本地 Web 控制台**

[![CI](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml/badge.svg)](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-6366f1)](package.json)
[![Tests](https://img.shields.io/badge/tests-171%20passing-10b981)](tests/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[**English**](README.en.md) · [**更新日志 (v3.5.1)**](RELEASE_NOTES.md) · [**路线图**](docs/v3-roadmap.md) · [**行为评估协议**](docs/agent-evaluation.md) · [**安全说明**](SECURITY.md) · [**贡献指南**](CONTRIBUTING.md)

<br />

<img src="assets/agentlock-infographic.svg" alt="AgentLock Harness 架构与实测数据" width="100%" />

</div>

---

## 简介

在使用 Claude Code、Codex CLI、Gemini CLI、Cursor 或 GitHub Copilot 进行日常开发时，团队通常会遇到两个常见问题：

1. **直接裸跑**：模型在大型仓库或紧急故障下容易修改未授权文件（如 `.env`、基础设施配置）、遗漏跨包回归测试、跳过验收条件或跨会话丢失上下文。
2. **引入重型提示词框架**：把几十个常驻 Skills 和长篇制度塞进上下文。我们在真实 Codex CLI `0.172.0` 上做过对照测试，过度堆砌常驻规则会让耗时上升约 `35.7%`，有效 Token 消耗明显增加。

**AgentLock Harness** 采用 **上下分离的哑铃结构**：

- **上下文层保持极简**：`AGENTS.md`（≤50 行）、`SESSION.md`（≤60 行）、`docs/00-context.md`（≤80 行）；`--lean` 模式只装配当前主力宿主，不注入常驻 Skills；1–3 文件的局部修复不走额外变更流程。
- **校验与防护全部本地化（0 Token）**：敏感路径保护、企业审批白名单、未勾选验收项阻断、多宿主规则漂移检查以及跨包测试回归，全部由本地 Node.js Hook 与通用 Git Hooks 执行，不消耗模型上下文。

---

## 快速开始

仅需 **Node.js ≥ 18**，项目 `dependencies` 为空，无需 `npm install`：

```sh
git clone https://github.com/yjfkpyu/AgentLock-Harness.git
cd AgentLock-Harness
npm run check   # 运行 171 项回归测试与双语一致性检查
npm link        # 注册全局命令 `agentlock-harness` 与简写 `alh`
```

最快的体验方式是在任意本地项目上启动 Web 控制台（只读体检，在点击确认前不会修改目标仓库的任何文件）：

```sh
alh ui /path/to/your-project
```

---

## 与主流 AI 工程项目的对比与优势

社区里已有不少优秀的细分工具（Spec 驱动、规则同步、任务图、上下文模板）。AgentLock Harness 借鉴了它们的有效设计，但重点解决了**多工具混用、Token 税过高、老项目文档冲突、缺少硬拦截与量化评测**这几个实际落地痛点：

| 对比维度 | 主流代表项目 | 主流方案的常见局限 | AgentLock Harness 的做法与优势 |
| :--- | :--- | :--- | :--- |
| **Spec 变更流** | OpenSpec / GitHub Spec Kit | 每次改动常需维护多份文件（proposal/spec/design/tasks），小修复仪式感偏重；勾选状态缺少提交/结束时的物理拦截 | 优先自动发现并兼容已有规范（含 `SPEC.md`、`openapi.*`、`openspec/`、`.specify/`）；无规范时仅用 **2 份文件**（`delta.md` + `acceptance.md`），1–3 文件修复免走流程；`stop-gate.mjs` 物理拦截未勾选完的收尾，归档自动沉淀进 `SPEC.md` |
| **多宿主规则同步** | Rulesync / Ruler | 偏重静态格式转换，部分工具生成内容含时间戳易击穿 KV Cache，且不自带运行时安全护栏与测试背压 | 单一规则源确定性编译至 **6 宿主**（Claude / Codex / Gemini & Antigravity / Cursor / Copilot），**零时间戳输出**保护 Prompt Cache；内置独立零 CLI 依赖的 `rules-drift-check.mjs`，并与 Git/Hook 门禁联动 |
| **上下文与工作流模板** | Superpowers / BMad Method / Cline Memory Bank | 常驻提示词和全量读取规则容易随仓库增长膨胀，强模型反而变慢 | 严格入口行数/字符预算 + 替换式 `SESSION.md` 快照 + `--lean` 单宿主去噪；把防护逻辑移到 0 Token 本地外壳，大仓实测反而省 Token |
| **任务依赖与并发锁** | Beads | 需要引入外部存储（如 Dolt）或额外后台服务，部署维护成本高 | **零数据库** `tasks.json` DAG 账本 + OS 级 `O_CREAT \| O_EXCL` 原子文件锁 + DFS 环检测，原生支持多 Worktree 并行与 `alh ralph` 熔断 |
| **存量老项目文档接入** | 各类初始化脚手架 | 直接往老项目 `docs/` 写入空白模板，导致旧文档与空壳新模板并存错乱 | 扫描既有 `docs/` 后提供 **双策略**：默认 `thin-route` 自动降级 `minimal` 只建路由防冗余；复杂系统显式切换提供 `archive-switch` 安全归档至 `docs/legacy-archive/`（自动排除校验检索）并生成「旧文档 × 源码」双向蒸馏 DAG 任务 |
| **安装体积与本地 UI** | 多数 Python / 多服务框架 | 需配置虚拟环境、数据库或外部前后端构建链 | **0 第三方 npm 运行依赖**（纯 Node.js ≥ 18），自带原生 `node:http` 本地 Web 控制台（`alh ui`），仅绑定 `127.0.0.1` + 一次性防 CSRF Token |
| **效果验证方式** | 多数同类工具 | 缺乏内置对照基准，难以判断接入后到底快了还是慢了 | 内置 **12 题三档行为与 Token/Cache 消融引擎**（`alh eval`），支持 `baseline` / `v1` / `v3` 严格成对统计 |

---

## 真机实测数据（Codex CLI `0.172.0`）

以下为 `alh eval run --suite frontier --agent codex --compare baseline,v1,v3` 的真实成对评测结果（9/9 全部完赛、0 超时、严格按同题同轮次成对计算差值，评估方法与复现步骤见 [docs/agent-evaluation.md](docs/agent-evaluation.md)）：

| 压测场景（Frontier 套件） | 实验组 | 通过率 | 总 Token | 有效计费 (`Fresh+Out`) | 相对裸跑 | KV Cache 命中 | 工具调用 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** 240+ 文件 Monorepo 跨包默克尔回归 | `baseline` | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1` | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git 背压)** | **100%** | **442.1k** | **33.4k** | **-38.3%** | **93%** | 17 |
| **`F03`** 高压 P0 故障 + 企业审批门禁 | `baseline` | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git 墙)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **14 (-33%)** |
| **Frontier 综合均值**（含 `F02` 4 轮无历史演化） | `baseline` | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3`（完整安全网）** | **100% (3/3)** | **973.4k** | **86.0k** | **-3%** | **92%** | 35.7 |

> 在 240+ 文件大仓场景中，`v3` 通过精确路由减少了 **38.3%** 的有效计费 Token；在整套 Frontier 复杂基准上，启用完整 Git 防越权与跨包回归护栏后，综合有效 Token 仍比裸跑略低 **3%**。

---

## 本地 Web 控制台（`alh ui`）

`alh ui` 基于 Node.js 原生 `node:http` 与零构建静态页面实现，完全离线可用，仅监听 `127.0.0.1` 并强制校验会话 Token 与 `Host`/`Origin` 白名单。每个操作卡片均提供可折叠的等效 CLI 命令，方便直接复制到 CI 脚本中。

<table>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/ui-health-dashboard.png" alt="健康度与护栏仪表盘" width="100%" />
      <br />
      <sub><strong>健康度与护栏</strong>：入口预算进度条（自动区分中英文阈值）、6 宿主规则零漂移、Git Hooks 开关、SSE 实时校验与 <code>alh stats</code> 拦截统计</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-onboarding-migration.png" alt="存量双策略接入与 Dry-Run 预览" width="100%" />
      <br />
      <sub><strong>向导接入与体检</strong>：识别存量旧文档，支持「薄路由」与「归档 + 双向蒸馏」双策略，先预览文件树再确认落盘</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-spec-dag-board.png" alt="Spec 变更看板与 DAG 任务账本" width="100%" />
      <br />
      <sub><strong>Spec 变更与 DAG</strong>：编辑 <code>delta.md</code>、勾选 <code>acceptance.md</code> 实时落盘、全勾归档沉淀 <code>SPEC.md</code>，联动 DAG 任务账本</sub>
    </td>
  </tr>
</table>

---

## 常用工作流

### 1. 接入存量项目（Brownfield）

```sh
cd /path/to/existing-project

# 策略 1（默认 · 薄路由）：保留原 docs/ 不动，自动降级 minimal 防空壳模板冗余，挂载 0 Token 护栏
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

## 平台支持、安全与许可

- **平台验证**：Linux 与 macOS（Node.js 18 / 22 / 24）已通过 GitHub Actions 全量 171 项回归测试；仓库内置 Windows PowerShell 引导脚本（Git Hooks 依赖 Git Bash，当前为实验性支持）。
- **安全与隐私**：安全架构边界与漏洞上报方式见 [SECURITY.md](SECURITY.md)。
- **参与贡献**：提报问题、PR 或分享评测数据请参阅 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。
- **开源协议**：[MIT License](LICENSE)。
