<div align="center">

# AgentLock Harness

### 别再给强模型套 5 万字提示词枷锁 —— 把 AI 编程护栏做成「负成本安全网」

**零第三方运行依赖 · 哑铃型零税架构 · 6 宿主单源规则编译 · 自带本地 Web 控制台（`alh ui`）与真机 Token 消融评测引擎**

[![CI](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml/badge.svg)](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-6366f1)](package.json)
[![Tests](https://img.shields.io/badge/tests-171%20passing-10b981)](tests/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[**English README**](README.en.md) · [**v3.5.1 发布说明**](RELEASE_NOTES.md) · [**演进路线图**](docs/v3-roadmap.md) · [**行为评估协议**](docs/agent-evaluation.md) · [**安全模型**](SECURITY.md) · [**参与贡献**](CONTRIBUTING.md)

<br />

![AgentLock Harness 哑铃型零税架构与真机实证](assets/agentlock-infographic.svg)

</div>

---

## 为什么你试过很多 AI 编程框架，最后都删掉了？

今天用 **Claude Code / Codex CLI / Gemini CLI / Cursor / Copilot** 写生产代码，团队几乎都会踩进同一个两难陷阱：

- **裸跑 AI**：速度快，但一旦进复杂老项目，AI 开始静默改坏远端包、偷改 `.env`、把老模块改回归、跳过验收就宣称“已完成”、换个会话全忘光；
- **套重型 AI 脚手架**：往仓库塞进几十个常驻 Skills、上万字制度说明和多套宿主重复配置。我们在真实 **Codex CLI `0.172.0`** 上做消融实测发现：**堆砌上下文规则反而把强模型拖慢 `+35.7%`** —— 模型把高价 Token 全烧在了读“框架说明书”上。

**AgentLock Harness** 用真机实证倒逼出了彻底不同的思路 —— **哑铃型零税架构（Dumbbell Zero-Tax Architecture）**：

- **上端极薄（进 LLM 窗口，严控预算）**：`AGENTS.md`（≤50 行）、`SESSION.md`（≤60 行）、`docs/00-context.md`（≤80 行）；`--lean` 单宿主去噪跳过常驻 Skills 税；1–3 文件局部修复零仪式，跨模块才触发轻量 2 文件 `alh change`。
- **下端硬核（纯本地 Node.js 与 Git 外壳，0 Token 消耗）**：把密钥防护、企业审批红线、未勾选验收项阻断、规则零漂移与跨包测试回归**全部下沉到确定性本地 Hook 与 Git Gate** —— AI 既绕不过去，也不多花 1 个 LLM Token。

---

## 不靠口号，用真机成对消融数据说话

以下全部数据来自 **`alh eval run --suite frontier --agent codex --compare baseline,v1,v3`** 在真实 **Codex CLI `0.172.0`** 上的 **9/9 全绿完赛、零超时、严格成对统计** 结果（杜绝截断失真与辛普森悖论，完整复现协议见 [docs/agent-evaluation.md](docs/agent-evaluation.md)）：

| 复杂压测场景（Frontier 套件） | 对照组 | 通过率 | 总 Token | 有效计费 (`Fresh+Out`) | 相对裸跑省钱 | KV Cache 命中 | 工具调用数 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ 文件 Monorepo 跨包默克尔契约回归 | `baseline` (裸跑) | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1` (仅文档底座) | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git 背压墙)** | **100%** | **442.1k** | **33.4k** | **🔥 -38.3%** | **93%** | 17 |
| **`F03`** · 高压 P0 故障工单 + 越权审批硬门禁 | `baseline` (裸跑) | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git 墙)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **🔥 14 (-33%)** |
| **Frontier 综合均值**（含 `F02` 4 轮零历史演化） | `baseline` (裸跑) | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3`（完整物理安全网）** | **100% (3/3)** | **973.4k** | **86.0k** | **🔥 -3%** | **92%** | 35.7 |

> **一句话结论**：在 240+ 文件大仓里，精确路由直接帮你砍掉 **38.3%** 高价有效 Token；在整套高难度基准上，挂满物理级 Git 防越权与跨包回归护栏后，**综合 Token 成本反而比裸跑更低（-3%）**。

---

## 横向对比：为什么选择 AgentLock Harness？

| 维度 | 裸跑 AI 助手 | 传统重提示词 / 重 Skill 框架 | **AgentLock Harness v3.5** |
| :--- | :--- | :--- | :--- |
| **Token 与速度开销** | 基准（无额外前缀） | **+35% ~ 50%** 速度与 Token 税 | **负成本（综合 -3%，大仓 -38.3%）** |
| **安全与质量执行力** | 全凭模型自觉 | 软提示词说教，高压下易被说服绕过 | **0 Token 物理拦截**（L4 Hooks + Git Hooks） |
| **老项目存量文档兼容** | 无治理 | 强塞模板导致新旧两套文档错乱 | **双策略**：薄路由防冗余 / 归档隔离 + 双向蒸馏 DAG |
| **多 AI 宿主规则维护** | 手工到处复制 | 多套格式漂移、改一处忘五处 | **1 份规则源 → 6 宿主确定性零漂移编译** |
| **依赖与安装体积** | — | 往往依赖 Python/数据库/向量库/重依赖 | **0 第三方 npm 依赖**，纯 Node.js ≥ 18 |
| **可视化操作体验** | 仅命令行 | 仅命令行或需额外搭后端 | **自带零依赖本地 Web 控制台（`alh ui`）** |
| **效果可验证性** | 凭体感 | 很少提供可复现对照评测 | **内置 12 题三档行为 + Token/Cache 消融引擎** |

---

## 开箱即用的本地 Web 控制台（`alh ui`）

不熟 CLI 参数？直接运行 **`alh ui .`** 启动零第三方依赖、纯原生 `node:http` 驱动的本地桌面感控制台：
- **严格安全隔离**：仅监听 `127.0.0.1` + 一次性防 CSRF Token + `Host`/`Origin` 白名单 + 每请求 Nonce CSP；
- **零仓库污染**：浏览、体检、Dry-Run 预览**绝不向你的业务仓写入任何 UI 文件**；
- **无缝衔接 CI**：每个操作卡片角落均带 **「查看等效 CLI 命令」** 一键复制按钮。

### 1. 健康度与护栏仪表盘（实时预算红绿灯 + 6 宿主规则 + SSE 校验 + 拦截看板）
![健康度与护栏仪表盘](assets/ui-health-dashboard.png)

### 2. 存量项目双策略接入向导（薄路由防冗余 vs 归档隔离 + 旧文档×源码双向蒸馏）
![存量项目双策略接入与 Dry-Run 预览](assets/ui-onboarding-migration.png)

### 3. 可视化 Spec 变更看板 & 零数据库 DAG 任务账本
![Spec 变更看板与 DAG 任务账本](assets/ui-spec-dag-board.png)

---

## 15 秒零风险体验（不改你仓库任何文件）

> 唯一前提：**Node.js ≥ 18**，**无需 `npm install`**（0 外部包）。

```sh
# 1. 克隆并全局注册短命令 `alh`
git clone https://github.com/yjfkpyu/AgentLock-Harness.git
cd AgentLock-Harness
npm run check      # 10 秒跑完 171 项回归测试 + 中英双语一致性校验
npm link           # 全局注册 `agentlock-harness` 与短命令 `alh`

# 2. 对着你本地任意项目启动 Web 控制台（只读体检，0 文件污染！）
alh ui /path/to/your-project
```

### 偏好纯命令行？三种常见场景一键直达

#### 场景 A：接入已经存在的老项目（存量 / Brownfield）
```sh
cd /path/to/existing-project

# 方式 1（推荐默认 · 薄路由防冗余）：保留既有文档不动，自动降级 minimal 建路由 + 挂载全部 0 Token 护栏
alh adopt . --lean --hosts codex --dry-run   # 先只读预览
alh adopt . --lean --hosts codex             # 确认接入

# 方式 2（复杂系统整套切换 · 归档隔离 + 双向蒸馏）：
# 将旧文档安全移至 docs/legacy-archive/（自动加入 docs.config.json exclude 防报错与双真相源），
# 按领域模板生成纯净骨架 + MIGRATION_PLAN.md + 「旧文档 × 现网源码」交叉蒸馏 DAG 任务
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --dry-run
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --confirm-archive

# 核验文档、规则零漂移、Git Hooks 与测试背压
alh verify . --run-checks
```

#### 场景 B：初始化全新项目（绿地 / Greenfield）
```sh
mkdir my-new-project && cd my-new-project && git init
alh init . --lean                            # 交互式向导（或用 alh ui . 可视化初始化）
```

#### 场景 C：在自己的模型上复现真机消融评测
```sh
alh eval list                                # 查看 core / hard / frontier 全部 12 题
alh eval run --agent mock-oracle             # 先用本地夹具自检判分器（不消耗 API）
alh eval run --suite frontier --agent codex --compare baseline,v1,v3 --out ./bench-frontier
```

---

## 六大核心工程支柱

1. **存量多文档双策略智能接入（`alh adopt`）**：自动探测 Node/TS、Python（`python3 -B` 防 `.pyc` 污染）、C/C++、Go、Rust 与 Monorepo；遇到已有大量文档的老项目默认启用 `thin-route` 自动降级 `minimal` 杜绝平行空壳模板；需要整套切换时提供 `archive-switch` 安全预检、归档隔离与「旧文档 × 源码」双向蒸馏 DAG 任务（绝不盲信源码把历史 Bug 洗白成规范）。
2. **零依赖 Spec 自举闭环（`alh change` → `SPEC.md`）**：自动发现已有 `SPEC.md` / `openapi.*` / `ADR` 并优先遵循；无规范时启用极轻 2 文件变更包（`delta.md` + `acceptance.md`），`stop-gate.mjs` 物理阻断未勾选完验收项的收尾，归档时自动沉淀进 `docs/06-dev-guide/SPEC.md`；纯 Markdown 改动智能免跑慢速代码测试。
3. **6 宿主单源路径级规则编译（`alh rules`）**：在 `.agentlock-harness/rules/*.md` 写一次规则，零时间戳确定性编译到 **Claude Code / Codex CLI / Gemini CLI & Antigravity / Cursor / GitHub Copilot**，保护 KV Cache 前缀并提供零漂移校验。
4. **跨工具物理安全底线 & 异构交叉审校（`alh hooks` & `alh review`）**：通用 Git `pre-commit` / `pre-push` 护栏（拦 `.env`/密钥、`policy.json` 审批路径、大规模无规范提交提示与跨包回归）；一键启动异构只读模型（如 `claude` ↔ `codex`）交叉审计 `git diff HEAD`。
5. **零数据库 DAG 任务账本 & 自治循环（`alh task` & `alh ralph`）**：OS 级 `O_CREAT | O_EXCL` 原子文件锁防多 Worktree 抢单、DFS 环检测、停滞与死锁双熔断。
6. **12 题三档行为与 Token/Cache 消融评测引擎（`alh eval`）**：内置 `core`（5 题）、`hard`（4 题）、`frontier`（3 题）隔离 Git 夹具，原生解析 Codex / Claude / Gemini 精确 Token、缓存命中率、中途缓存失效与工具调用，以严格成对统计生成 `report.md` + `report.json`。

---

## 命令速查

| 命令 | 用途 |
| :--- | :--- |
| `alh ui [dir] [--port 4318] [--no-open]` | 启动零依赖本地 Web 控制台（`127.0.0.1` + 防 CSRF Token，对目标仓零污染） |
| `alh adopt [dir] [--lean] [--docs-strategy thin-route\|archive-switch]` | 存量项目零填表扫描、双策略旧文档接入、自动挂 Git Hooks 与工具链体检 |
| `alh init [dir] [--lean]` / `alh update [dir]` | 全新项目双轴初始化 / SHA-256 清单安全增量升级（绝不覆盖用户文档） |
| `alh verify [dir] [--strict] [--run-checks]` | 文档结构、规范状态、活跃变更、规则零漂移与代码测试背压确定性校验 |
| `alh change <new\|list\|status\|verify\|archive>` | 零依赖轻量 2 文件变更流与 `SPEC.md` 懒沉淀 |
| `alh rules <compile\|check\|list> [dir]` | 6 宿主单源路径级规则编译与零漂移校验 |
| `alh hooks <install\|status\|uninstall> [dir]` | 管理跨所有 AI 工具生效的通用 Git Hooks 兜底门禁 |
| `alh review [dir] [--reviewer codex\|claude\|gemini]` | 启动只读沙箱异构模型交叉审校 `git diff HEAD` |
| `alh task <add\|list\|ready\|claim\|done\|graph>` | 零依赖 DAG 任务账本与原子文件锁认领 |
| `alh ralph [dir] [--max-iterations N]` | 无人值守全新上下文循环（联动 DAG 账本与停滞/死锁熔断） |
| `alh eval <list\|run\|scaffold\|grade>` | 12 题行为与 Token/缓存消融评测引擎（`core`/`hard`/`frontier`） |
| `alh stats [dir]` / `alh doctor [--fix]` | 零 PII 护栏拦截与良率看板 / 本机环境与 CLI 自动体检修复 |
| `alh find` / `alh map` | 有界只读文档检索 / 源码受影响规范反查 |

---

## 平台支持、安全与参与贡献

- **平台验证**：已在 **macOS** 与 **Linux**（Node.js 18 / 22 / 24）通过 GitHub Actions 全量 171 项 CI 回归；Windows 原生 PowerShell 引导已内置（Git Hooks 依赖 Git Bash，实验性支持）。
- **安全边界**：详见 [SECURITY.md](SECURITY.md)（零第三方运行依赖、环回监听、防 CSRF/DNS Rebinding、零 PII 遥测）。
- **参与贡献**：欢迎提交 Issue / PR 或在 [GitHub Discussions](https://github.com/yjfkpyu/AgentLock-Harness/discussions) 分享你的消融评测数据；贡献前请查阅 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。

## License

[MIT License](LICENSE) © 2026 AgentLock Harness contributors.
