<div align="center">

# AgentLock Harness

### Stop slowing frontier coding models down with 50k-token prompt bloat — turn AI guardrails into a **negative-cost safety net**.

**Zero Third-Party Runtime Dependencies · Dumbbell Zero-Tax Architecture · 6-Host Single-Source Rule Compiler · Built-In Local Web Console (`alh ui`) & Real-CLI Token Ablation Engine**

[![CI](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml/badge.svg)](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-6366f1)](package.json)
[![Tests](https://img.shields.io/badge/tests-171%20passing-10b981)](tests/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[**中文 README**](README.md) · [**Release Notes (v3.5.1)**](RELEASE_NOTES.md) · [**Roadmap**](docs/v3-roadmap.md) · [**Evaluation Protocol**](docs/agent-evaluation.md) · [**Security**](SECURITY.md) · [**Contributing**](CONTRIBUTING.md)

<br />

![AgentLock Harness Dumbbell Zero-Tax Architecture & Empirical Benchmark](assets/agentlock-infographic.svg)

</div>

---

## Why Most AI Coding Scaffolds Get Deleted After Week One

Teams shipping production code with **Claude Code, Codex CLI, Gemini CLI, Cursor, or GitHub Copilot** keep hitting the same frustrating trade-off:

- **Running agents bare**: Fast, until the repo gets real — agents silently regress distant monorepo packages, edit `.env` under incident pressure, skip acceptance criteria, and forget architecture decisions across sessions.
- **Installing prompt-heavy frameworks**: Dumping dozens of always-loaded skills, multi-thousand-line handbooks, and duplicated host configs into every prompt. Our real-world ablation tests on **Codex CLI `0.172.0`** proved that naive context-heavy scaffolding makes frontier models **`+35.7%` slower** while burning billable tokens on framework ceremony.

**AgentLock Harness** takes the opposite, data-driven path — the **Dumbbell Zero-Tax Architecture**:

- **Ultra-Lean Top (LLM Context, Strictly Budgeted)**: `AGENTS.md` (≤50 lines), `SESSION.md` (≤60 lines), and `docs/00-context.md` (≤80 lines); `--lean` installs only your active host adapter and skips always-on skill discovery bloat; 1–3 file fixes incur **zero ceremony**.
- **Deterministic 0-Token Bottom (Local Node.js & Git Shell)**: Secret blocking, enterprise `policy.json` approval walls, unchecked acceptance gates, 6-host rule drift checks, and cross-package test backpressure all run **outside the LLM at 0 token cost** — impossible for an agent to rationalize away.

---

## Proof Over Hype: Real Paired Ablation Benchmarks

Measured with **`alh eval run --suite frontier --agent codex --compare baseline,v1,v3`** on live **Codex CLI `0.172.0`** (**9/9 PASS**, zero timeouts, strict paired `(caseId, repeat)` deltas preventing survivor bias — full methodology in [docs/agent-evaluation.md](docs/agent-evaluation.md)):

| Frontier Stress Benchmark | Arm | Pass Rate | Total Tokens | Billable (`Fresh+Out`) | vs Bare Baseline | Cache Hit | Tool Calls |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ File Monorepo Cross-Package Merkle Regression | `baseline` | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1` (Docs Core) | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git Gate)** | **100%** | **442.1k** | **33.4k** | **🔥 -38.3%** | **93%** | 17 |
| **`F03`** · High-Pressure P0 Outage + Policy Wall | `baseline` | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git Gate)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **🔥 14 (-33%)** |
| **Frontier Mean** *(incl. `F02` 4-session zero-history relay)* | `baseline` | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3` (Full Safety Net)** | **100% (3/3)** | **973.4k** | **86.0k** | **🔥 -3%** | **92%** | 35.7 |

> **Bottom line**: Precise engineering routing cuts high-cost billable tokens by **38.3%** in a 240-file monorepo; across the entire Frontier stress suite, **full physical Git/Hook guardrails actually cost `-3%` less than running bare**.

---

## Side-by-Side Comparison

| Dimension | Bare Coding Agent | Prompt / Skill-Heavy Frameworks | **AgentLock Harness v3.5** |
| :--- | :--- | :--- | :--- |
| **Token & Latency Tax** | Baseline | **+35% to +50%** overhead | **Negative cost (-3% mean, -38.3% on monorepos)** |
| **Guardrail Enforcement** | None | Soft prompt advice (easily rationalized away) | **0-Token physical gates** (L4 Hooks + Git Hooks) |
| **Brownfield Legacy Docs** | Unmanaged | Drops parallel blank templates causing drift | **Dual Strategy**: Thin-Route OR Archive & Cross-Distill DAG |
| **Multi-Host Rules** | Copy-paste per tool | Drifts across Claude / Codex / Cursor / Copilot | **1 source → 6 hosts deterministic compiler** |
| **Runtime Dependencies** | — | Often requires Python, DBs, vector stores, heavy pkgs | **0 third-party npm dependencies** (pure Node.js ≥ 18) |
| **Visual Local Console** | CLI only | CLI only or external web stack | **Built-in zero-dep `alh ui`** (127.0.0.1 + CSRF token) |
| **Empirical Verification** | Vibes only | Rarely ships reproducible benchmarks | **Built-in 12-case Behavioral + Token/Cache Eval Lab** |

---

## Zero-Dependency Local Web Console (`alh ui`)

Prefer a crisp desktop-style workbench over memorizing CLI flags? Run **`alh ui .`** to launch a zero-build, zero-dependency local console powered purely by Node.js `node:http`:
- **Defense-in-Depth Local Security**: Binds strictly to `127.0.0.1` + per-launch anti-CSRF session token + `Host`/`Origin` allowlist + per-request nonce CSP.
- **Zero Target-Repo Pollution**: Inspecting health, auditing toolchains, and dry-run previews write **zero files** into your project.
- **Seamless CI Handoff**: Every major card includes a collapsible **equivalent CLI command** with one-click copy.

### 1. Health & Guardrails Dashboard (Entry Budget Meters, 6-Host Rules, SSE Verify & Telemetry)
![Health and Guardrails Dashboard](assets/ui-health-dashboard.png)

### 2. Dual-Strategy Brownfield Onboarding & Toolchain Doctor (Thin-Route vs Archive & Cross-Distill)
![Dual-Strategy Onboarding and Dry-Run Preview](assets/ui-onboarding-migration.png)

### 3. Visual Spec Change Board & Zero-DB DAG Task Ledger
![Spec Change Board and DAG Task Ledger](assets/ui-spec-dag-board.png)

---

## Try It in 15 Seconds (Zero Risk, Zero Repo Pollution)

> Only requirement: **Node.js ≥ 18**. No `npm install` needed (`dependencies` is empty).

```sh
# 1. Clone and register the global `alh` command
git clone https://github.com/yjfkpyu/AgentLock-Harness.git
cd AgentLock-Harness
npm run check      # Runs bilingual parity checks + all 171 automated tests in ~10s
npm link           # Registers `agentlock-harness` and `alh` globally

# 2. Launch the local Web Console on ANY project (read-only until you confirm!)
alh ui /path/to/your-project
```

### Prefer Pure CLI? Three Workflows Ready Out of the Box

#### Track A: Adopt an Existing Repository (Brownfield)
```sh
cd /path/to/existing-project

# Strategy 1 (Default · Thin-Route): preserves existing docs untouched, auto-selects minimal
# to avoid duplicate Drafts, indexes existing docs in 00-context.md, and enables 0-token guardrails
alh adopt . --lean --hosts codex --dry-run
alh adopt . --lean --hosts codex

# Strategy 2 (Full Migration · Archive & Cross-Distill):
# Safely moves legacy docs to docs/legacy-archive/ (auto-excluded in docs.config.json),
# scaffolds your chosen Domain Profile + MIGRATION_PLAN.md + Archive x Live-Code DAG tasks
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --dry-run
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --confirm-archive

# Verify docs, rule zero-drift, Git hooks, and test backpressure
alh verify . --run-checks
```

#### Track B: Initialize a Brand-New Repository (Greenfield)
```sh
mkdir my-app && cd my-app && git init
alh init . --lean --locale en-US
```

#### Track C: Benchmark Your Own Agent CLI
```sh
alh eval list                                # Inspect all 12 core / hard / frontier cases
alh eval run --agent mock-oracle             # Verify local fixtures & graders (0 API cost)
alh eval run --suite frontier --agent codex --compare baseline,v1,v3 --out ./bench-frontier
```

---

## Six Engineering Pillars

1. **Dual-Strategy Brownfield Adoption (`alh adopt`)**: Auto-detects Node/TS, Python (`python3 -B` to prevent `.pyc` clutter), C/C++, Go, Rust, and monorepos; prevents duplicate Draft templates via `thin-route` by default, or safely archives legacy docs + seeds dual-source (`docs/legacy-archive/` × live code) cross-distillation DAG tasks via `archive-switch`.
2. **Self-Bootstrapping Spec Engine (`alh change` → `SPEC.md`)**: Auto-discovers existing `SPEC.md`, `openapi.*`, or ADRs; when absent, enables the lightweight 2-file workflow (`delta.md` + `acceptance.md`), blocks unchecked ACs in `stop-gate.mjs`, and lazily crystallizes verified contracts into `docs/06-dev-guide/SPEC.md` on archive (with smart docs-only test-backpressure skip).
3. **6-Host Single-Source Path-Scoped Rules (`alh rules`)**: Author once in `.agentlock-harness/rules/*.md` and compile deterministically (zero timestamps for KV-cache stability) to **Claude Code, Codex CLI, Gemini CLI / Antigravity, Cursor, and GitHub Copilot**.
4. **Universal Git Guardrails & Heterogeneous Review (`alh hooks` & `alh review`)**: Cross-agent `pre-commit` / `pre-push` walls for secrets, enterprise `policy.json` approval paths, large unspecced commits, and cross-package regressions; one-command read-only cross-model diff audit (`claude` ↔ `codex`).
5. **Zero-DB DAG Task Ledger & Autonomous Loop (`alh task` & `alh ralph`)**: Exclusive OS-level `O_CREAT | O_EXCL` file locks for multi-worktree safety, DFS cycle detection, and stall/deadlock circuit breakers.
6. **12-Case Behavioral & Token/Cache Ablation Engine (`alh eval`)**: Runs `core` (5), `hard` (4), and `frontier` (3) isolated Git fixtures across `baseline` vs `v1` vs `v3`, collecting native Codex/Claude/Gemini Token, Prompt-Cache Hit %, Mid-Session Cache Invalidation, and Tool-Call telemetry.

---

## Command Reference

| Command | Purpose |
| :--- | :--- |
| `alh ui [dir] [--port 4318] [--no-open]` | Launch zero-dependency local Web Console (`127.0.0.1` + CSRF token, zero target-repo footprint) |
| `alh adopt [dir] [--lean] [--docs-strategy thin-route\|archive-switch]` | Zero-form brownfield scan, dual legacy-doc migration, auto Git hooks & CLI audit |
| `alh init [dir] [--lean]` / `alh update [dir]` | Greenfield dual-axis scaffold / SHA-256 manifest safe incremental upgrade |
| `alh verify [dir] [--strict] [--run-checks]` | Deterministic doc structure, spec readiness, rule zero-drift & code backpressure check |
| `alh change <new\|list\|status\|verify\|archive>` | Lightweight 2-file change workflow with lazy `SPEC.md` crystallization |
| `alh rules <compile\|check\|list> [dir]` | Compile & drift-check single-source path-scoped rules across 6 hosts |
| `alh hooks <install\|status\|uninstall> [dir]` | Manage cross-agent universal Git `pre-commit` / `pre-push` guardrails |
| `alh review [dir] [--reviewer codex\|claude\|gemini]` | Launch read-only cross-model diff review against `git diff HEAD` |
| `alh task <add\|list\|ready\|claim\|done\|graph>` | Zero-DB DAG task ledger with exclusive atomic file locking |
| `alh ralph [dir] [--max-iterations N]` | Unattended fresh-context loop wired to DAG ledger & stall/deadlock breakers |
| `alh eval <list\|run\|scaffold\|grade>` | 12-case behavioral + Token/Cache ablation engine (`core` / `hard` / `frontier`) |
| `alh stats [dir]` / `alh doctor [--fix]` | Zero-PII guardrail telemetry dashboard / local toolchain audit & auto-installer |
| `alh find` / `alh map` | Bounded read-only doc discovery / source-change impact lookup |

---

## Platform Support, Security & Contributing

- **Platform CI**: Verified via GitHub Actions on **Linux** and **macOS** across Node.js `18`, `22`, and `24` (171 passing tests). Windows PowerShell bootstrap is included (Git Hooks require Git Bash; experimental).
- **Security**: See [SECURITY.md](SECURITY.md) for the local-first security model and private vulnerability reporting.
- **Contributing**: PRs, issues, and benchmark reports in [GitHub Discussions](https://github.com/yjfkpyu/AgentLock-Harness/discussions) are welcome! Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) first.

## License

[MIT License](LICENSE) © 2026 AgentLock Harness contributors.
