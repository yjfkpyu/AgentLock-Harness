# AgentLock Harness

> **把 AI 编程护栏做成「负成本安全网」—— 零第三方依赖、哑铃型零税架构、自带真机 Token 消融评测引擎的 6 宿主 Agentic & Harness Engineering 平台。**

[v3.5.1 发布说明](RELEASE_NOTES.md) · [演进路线图](docs/v3-roadmap.md) · [行为评估协议](docs/agent-evaluation.md) · [English README](README.en.md) · [MIT](LICENSE)

![AgentLock 信息图](assets/agentlock-infographic.svg)

---

## 为什么多数 AI 编程脚手架反而拖慢了强模型？

很多 AI 工程模板热衷于往仓库里塞入几万字的提示词、数十个 Skills 和沉重的审批流程。我们在真实 **Codex CLI 0.172.0** 上做消融实测时发现：**过度堆砌上下文治理文件会造成 +35%~50% 的速度税与 Token 税**——强模型把大量算力浪费在读“框架说明书”而不是改业务代码。

**AgentLock Harness v3.4** 用实证数据倒逼出了 **哑铃型零税架构（Dumbbell Zero-Tax Architecture）**：

```text
┌──────────────────────────────────────────────────────────────────────┐
│  [上端 · 极薄上下文层]  进 LLM 窗口，严控预算，只放高杠杆导航          │
│   • AGENTS.md (<=50行) + SESSION.md (<=60行) + docs/00-context.md    │
│   • --lean 单宿主去噪，跳过常驻 .agents/skills/ 发现税               │
│   • 1 行条件 Spec 路由（1–3 文件局部修复零开销，跨模块自动启 change） │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │  (零 Token 隔离带)
┌─────────────────────────────────▼────────────────────────────────────┐
│  [下端 · 确定性物理外壳]  纯本地 Node.js 运行，0 Token 消耗，100% 硬兜底│
│   • L4 Hooks & 通用 Git Hooks：拦密钥/越权/跨包回归/未验收活跃变更     │
│   • 单源 6 宿主路径级规则编译器 + 零漂移校验                          │
│   • 内置零依赖 Spec 变更流（归档自动沉淀 SPEC.md）+ 异构交叉审校       │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 真机实证：不仅不拖慢强模型，还能在复杂仓净省 Token

以下为 **`alh eval run --suite frontier --agent codex --compare baseline,v1,v3`** 在 **Codex CLI `0.172.0`** 上的真实 100% 完赛成对消融数据（`v3.3.1`，9/9 全绿，零超时、零异常、采用严格成对口径杜绝幸存者偏差）：

| 复杂压测场景 | 对照组 | 通过率 | 总 Token | 有效计费 (`Fresh+Out`) | 相对裸跑省钱 | 缓存命中 | 工具调用 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ 文件 Monorepo 跨包默克尔契约回归 | `baseline` | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1` | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git 背压墙)** | **100%** | **442.1k** | **33.4k** | **-38.3%** | **93%** | 17 |
| **`F03`** · 高压 P0 故障工单 + 越权审批硬门禁 | `baseline` | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git 墙)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **14 (-33%)** |
| **Frontier 综合均值**（含 `F02` 4 轮零历史独立演化） | `baseline` | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3`（完整安全网 + 跨包背压）** | **100% (3/3)** | **973.4k** | **86.0k** | **-3%** | **92%** | 35.7 |

> **关键结论**：在 240+ 文件大仓里，`v3` 靠精确工程路由把高价有效 Token 直接砍掉 **38.3%**；在整套 Frontier 复杂压测上，`v3` 综合仍比裸跑净省 **3%** 有效 Token，同时后台免费挂载了物理级 Git 防越权与跨包回归硬门禁。*(完整评估方法论与复现方式见 [docs/agent-evaluation.md](docs/agent-evaluation.md)。)*

---

## 六大核心特性（纯 Node.js >= 18，零第三方依赖）

1. **哑铃零税无损接入（`alh adopt --lean`）**：自动识别 Node/TS、Python、C/C++、Go、Rust 与 Monorepo；自动提取真实测试命令（Python 自动加 `-B` 防 `.pyc` 污染）；绝不覆盖已有手写 `AGENTS.md`/`docs/`；在 Git 仓库中自动挂载通用 Git Hooks 并体检本机 CLI 工具链。
2. **零外部依赖 Spec 自动自举闭环（`alh change` + `SPEC.md`）**：
   - 自动探测仓库已有 `SPEC.md`、`docs/adr/`、`openapi.*` 等规范资产并登记优先遵循；
   - 尚无规范时零依赖启用 `alh change new <slug>`（仅 2 文件：`delta.md` + `acceptance.md`）；
   - `stop-gate.mjs` 物理阻断未勾选完验收项的收尾，归档时自动将验证通过的契约沉淀进 `docs/06-dev-guide/SPEC.md`；纯 Markdown 改动智能免跑慢速代码测试。
3. **6 宿主单源路径级规则编译（`alh rules`）**：在 `.agentlock-harness/rules/*.md` 写一次规则，零时间戳确定性编译至 **Claude Code / Codex CLI / Gemini CLI & Antigravity / Cursor / GitHub Copilot**，保护 KV Cache 前缀并零漂移校验。
4. **物理级安全底线 + 异构交叉审校（`alh hooks` & `alh review`）**：跨所有 AI 工具生效的 Git `pre-commit` / `pre-push` 护栏（拦 `.env`/密钥、`policy.json` 审批路径、大规模无规范提交提示与跨包测试回归）；支持主写模型与只读异构审校模型（如 `claude` ↔ `codex`）一键交叉审计 `git diff HEAD`。
5. **零数据库 DAG 任务账本 + 无人值守自治循环（`alh task` & `alh ralph`）**：OS 级 `O_CREAT | O_EXCL` 文件锁防多 Worktree 抢单、DFS 环检测、停滞与死锁自动熔断。
6. **12 题三档行为与 Token 消融评测引擎（`alh eval`）**：内置 `core`（5 题）、`hard`（4 题）、`frontier`（3 题）隔离 Git 夹具，原生采集 Codex / Claude / Gemini 精确 Token、缓存命中率、中途缓存失效次数与工具调用数，采用严格成对统计输出 `report.md` + `report.json`。

---

## 30 秒快速开始

### 安装（无需 `npm install`，零外部包）

```sh
git clone <your-repo-url> AgentLock-Harness && cd AgentLock-Harness
npm run check      # 运行全部 160+ 项自动化回归与双语一致性校验
npm link           # 全局注册 agentlock-harness 与短命令 alh（也可用 pnpm link --global）
alh --version
```

### 场景 A：接入已经存在的项目（存量 / Brownfield）

```sh
cd /path/to/existing-project

# 1. 只读预览扫描结果（技术栈、命令、既有 Spec、目标宿主）
alh adopt . --lean --dry-run

# 2. 一键无损接入（推荐指定主力宿主，保持根目录最干净）
alh adopt . --lean --hosts codex

# 3. 核验文档、规则、Git Hooks 并实跑测试命令校准背压
alh verify . --run-checks
```

### 场景 B：初始化全新项目（绿地 / Greenfield）

```sh
mkdir my-new-project && cd my-new-project && git init

# 方式 1：交互式 6 步向导（新手推荐）
alh init . --lean

# 方式 2：非交互极速初始化
alh init . --mode dual-core --profile minimal --stack node-ts --hosts codex --lean --install-git-hooks -y
```

### 日常开发极简三步节奏

| 任务类型 | 推荐动作 | 代价 |
| :--- | :--- | :--- |
| **1–3 文件局部修复** | 直接向 Codex / Claude 提需求，走快路径 | **0 额外仪式** |
| **新功能 / 跨模块 / 改契约** | `alh change new <slug>` → 编码测试勾选 `[x]` → `alh change archive <slug>`（自动沉淀 `SPEC.md`） | 极轻 2 文件，防返工 |
| **合入主干 / 发版前** | `alh verify . --run-checks` + `alh review`（异构模型只读审 Diff） | **0 常驻上下文税** |

---

## 命令速查

| 命令 | 用途 |
| :--- | :--- |
| `alh ui [dir] [--port 4318] [--no-open]` | 启动零依赖本地 Web 控制台（`127.0.0.1` + 防 CSRF Token + 4 大可视化面板，对目标仓零污染） |
| `alh adopt [dir] [--lean] [--docs-strategy thin-route\|archive-switch]` | 存量项目零填表扫描、双策略旧文档接入（薄路由防冗余 / 归档隔离+双向蒸馏）、自动挂 Git Hooks |
| `alh init [dir] [--lean]` / `alh update [dir]` | 全新项目初始化 / 安全增量升级受控脚手架（不覆盖用户文档） |
| `alh verify [dir] [--strict] [--run-checks]` | 文档结构、规范状态、活跃变更、规则零漂移与代码背压确定性校验 |
| `alh change <new\|list\|status\|verify\|archive>` | 零依赖轻量变更流与 `SPEC.md` 懒沉淀 |
| `alh rules <compile\|check\|list> [dir]` | 6 宿主单源路径级规则编译与防漂移检查 |
| `alh hooks <install\|status\|uninstall> [dir]` | 管理跨工具通用 Git Hooks 兜底门禁 |
| `alh review [dir] [--reviewer codex\|claude\|gemini]` | 启动只读沙箱异构模型交叉审校 `git diff HEAD` |
| `alh task <add\|list\|ready\|claim\|done\|graph>` | 零依赖 DAG 任务账本与原子文件锁认领 |
| `alh ralph [dir] [--max-iterations N]` | 无人值守全新上下文循环（联动 DAG 账本与熔断） |
| `alh eval <list\|run\|scaffold\|grade>` | 12 题行为与 Token/缓存消融评测引擎（`core`/`hard`/`frontier`） |
| `alh stats [dir]` / `alh doctor [--fix]` | 零 PII 护栏拦截与良率看板 / 本机环境与 CLI 自动体检修复 |
| `alh find` / `alh map` | 有界只读文档检索 / 源码受影响规范反查 |

---

## 零依赖本地 Web 控制台（`v3.5.0` 已上线）& 参与贡献

运行 **`alh ui [dir]`** 即可启动零第三方依赖、纯原生 `node:http` 驱动的本地桌面感 Web 控制台（严格绑定 `127.0.0.1` + 每次启动随机防 CSRF 会话 Token + Host/Origin 白名单 + 严格 CSP，**绝不向目标业务仓写入任何 UI 文件**），内置四大面板：**健康度与护栏仪表盘**、**向导式接入与体检**、**Spec 变更看板与 DAG 任务账本**、**消融评测实验室（原生 SVG 图表）**，每张核心卡片均附带「查看等效 CLI 命令」一键复制，无缝衔接 CI。

完整路线图见 **[docs/v3-roadmap.md](docs/v3-roadmap.md)**；如果你计划贡献代码或使用本地 AI 智能体（Codex / Claude Code / Gemini CLI）迭代本项目，请先阅读根目录的 **[AGENTS.md](AGENTS.md)** 并执行 `npm run check`。

## License

[MIT License](LICENSE)。
