<div align="center">

# AgentLock Harness

**Zero-dependency engineering guardrails, 6-host rule compiler, and local Web Console for AI coding agents**

[![CI](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml/badge.svg)](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-6366f1)](package.json)
[![Tests](https://img.shields.io/badge/tests-171%20passing-10b981)](tests/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[**中文 README**](README.md) · [**Release Notes (v3.5.1)**](RELEASE_NOTES.md) · [**Roadmap**](docs/v3-roadmap.md) · [**Evaluation Protocol**](docs/agent-evaluation.md) · [**Security**](SECURITY.md) · [**Contributing**](CONTRIBUTING.md)

<br />

<img src="assets/agentlock-infographic.svg" alt="AgentLock Harness Architecture and Benchmark" width="100%" />

</div>

---

## Overview

Teams using Claude Code, Codex CLI, Gemini CLI, Cursor, or GitHub Copilot on production codebases usually run into two failure modes:

1. **Running agents without guardrails**: In larger repositories or urgent fixes, agents silently regress distant packages, modify protected files (`.env`, infra policies), skip acceptance criteria, or lose state across sessions.
2. **Adding heavy prompt frameworks**: Loading dozens of always-on skills and long instruction manuals into every turn. In our controlled benchmark on Codex CLI `0.172.0`, context-heavy scaffolding slowed runs down by `35.7%` and inflated billable tokens.

**AgentLock Harness** splits context from enforcement with a **Dumbbell Zero-Tax Architecture**:

- **Thin context layer (enters the LLM)**: Strictly budgeted `AGENTS.md` (≤50 lines), `SESSION.md` (≤60 lines), and `docs/00-context.md` (≤80 lines); `--lean` installs only your active host adapter and skips skill bloat; 1–3 file local fixes require no change ceremony.
- **Deterministic local shell (0 LLM tokens)**: Secret blocking, enterprise `policy.json` approval walls, unchecked acceptance gates, 6-host rule drift checks, and cross-package test backpressure run locally via Node.js Hooks and universal Git Hooks.

---

## Quick Start

Requires **Node.js ≥ 18** only (`package.json` has zero runtime dependencies; no `npm install` needed):

```sh
git clone https://github.com/yjfkpyu/AgentLock-Harness.git
cd AgentLock-Harness
npm run check   # Runs 171 automated tests and bilingual template parity checks
npm link        # Registers `agentlock-harness` and `alh` globally
```

The fastest way to inspect any local repository is launching the Web Console (read-only until you explicitly preview and confirm):

```sh
alh ui /path/to/your-project
```

---

## Comparison with Popular Tools

Many solid tools exist for individual slices of AI-assisted development (spec workflows, rule syncing, task ledgers, prompt templates). AgentLock Harness borrows what works from them while addressing multi-tool drift, prompt overhead, legacy brownfield docs, and deterministic enforcement in one zero-dependency package:

| Area | Mainstream Tools | Common Trade-Offs | AgentLock Harness Approach |
| :--- | :--- | :--- | :--- |
| **Spec Workflows** | OpenSpec / GitHub Spec Kit | Often requires 4+ files per change (proposal/spec/design/tasks) even on small work; checklist completion is not enforced at exit/commit | Auto-discovers and respects existing specs (`SPEC.md`, `openapi.*`, `openspec/`, `.specify/`); when absent, uses a 2-file `alh change` flow (`delta.md` + `acceptance.md`), skips 1–3 file fixes, blocks unchecked ACs in `stop-gate.mjs` at 0 tokens, and crystallizes into `SPEC.md` on archive |
| **Multi-Host Rules** | Rulesync / Ruler | Focuses on format translation; timestamps can bust prompt KV caches, and rule sync is decoupled from runtime guardrails | Compiles 1 source deterministically to **6 hosts** (Claude, Codex, Gemini/Antigravity, Cursor, Copilot) with **zero timestamps** for KV-cache stability, paired with standalone `rules-drift-check.mjs` and Git/Hook gates |
| **Workflow & Context Templates** | Superpowers / BMad Method / Cline Memory Bank | Always-loaded skills and full-read memory banks grow with the repo and add measurable latency/token overhead | Enforces strict entry budgets, replaceable `SESSION.md` snapshots, and `--lean` single-host adapters; shifts enforcement to 0-token local hooks |
| **Task Graphs & Locking** | Beads | Relies on external storage (e.g. Dolt) or background services | **Zero-DB** `tasks.json` DAG ledger + OS-level `O_CREAT \| O_EXCL` atomic file locking + DFS cycle detection, integrated with `alh ralph` circuit breakers |
| **Brownfield Legacy Docs** | Typical Scaffolders | Drops blank templates next to existing `docs/`, creating duplicate sources of truth | Scans existing `docs/` and offers **two explicit strategies**: default `thin-route` locks `minimal` to avoid parallel Drafts; `archive-switch` moves old docs to `docs/legacy-archive/` (auto-excluded in `docs.config.json`) and seeds Archive × Live-Code cross-distillation DAG tasks |
| **Footprint & Local UI** | Multi-runtime / Python Stacks | Requires virtualenvs, databases, or separate web toolchains | **0 third-party npm dependencies** (pure Node.js ≥ 18), including a native `node:http` local Web Console (`alh ui`) bound strictly to `127.0.0.1` with anti-CSRF tokens |
| **Empirical Evaluation** | Most AI Scaffolds | Rarely includes reproducible before/after benchmarks | Built-in **12-case Behavioral & Token/Cache Ablation Suite** (`alh eval`) with strict paired `baseline` vs `v1` vs `v3` stats |

---

## Real-CLI Benchmark (`codex-cli 0.172.0`)

Measured via `alh eval run --suite frontier --agent codex --compare baseline,v1,v3` (9/9 completed, zero timeouts, strict paired `(caseId, repeat)` deltas; methodology in [docs/agent-evaluation.md](docs/agent-evaluation.md)):

| Frontier Case | Arm | Pass Rate | Total Tokens | Billable (`Fresh+Out`) | vs Baseline | Cache Hit | Tool Calls |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ File Monorepo Cross-Package Merkle Regression | `baseline` | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1` | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git Gate)** | **100%** | **442.1k** | **33.4k** | **-38.3%** | **93%** | 17 |
| **`F03`** · P0 Outage Ticket + Approval Policy Wall | `baseline` | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git Gate)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **14 (-33%)** |
| **Frontier Mean** *(incl. `F02` 4-session zero-history relay)* | `baseline` | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3` (Full Safety Net)** | **100% (3/3)** | **973.4k** | **86.0k** | **-3%** | **92%** | 35.7 |

> On the 240+ file monorepo, precise routing cut billable tokens by **38.3%**. Across the full Frontier suite, running with universal Git guardrails and cross-package test gates still cost **3% less** than running bare.

---

## Local Web Console (`alh ui`)

`alh ui` runs purely on Node.js `node:http` with zero build tooling and works completely offline. It binds strictly to `127.0.0.1`, enforces a per-launch session token plus `Host`/`Origin` allowlists, writes zero UI files to inspected repositories, and shows the equivalent CLI command on every card for easy CI reuse.

<table>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/ui-health-dashboard.png" alt="Health and Guardrails Dashboard" width="100%" />
      <br />
      <sub><strong>Health &amp; Guardrails</strong>: auto EN/ZH entry budget meters, 6-host rule drift check, Git Hooks switch, streaming Verify logs, and <code>alh stats</code> telemetry</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-onboarding-migration.png" alt="Dual-Strategy Brownfield Onboarding" width="100%" />
      <br />
      <sub><strong>Onboarding &amp; Doctor</strong>: detects legacy docs, offers Thin-Route vs Archive &amp; Cross-Distill strategies, and previews every file/move before writing</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-spec-dag-board.png" alt="Spec Change Board and DAG Task Ledger" width="100%" />
      <br />
      <sub><strong>Spec &amp; DAG Board</strong>: edit <code>delta.md</code>, check off <code>acceptance.md</code> live, crystallize <code>SPEC.md</code> on archive, and manage DAG tasks</sub>
    </td>
  </tr>
</table>

---

## Common Workflows

### 1. Existing Repository (Brownfield)

```sh
cd /path/to/existing-project

# Strategy 1 (Default · Thin-Route): keeps existing docs untouched, auto-selects minimal
# to avoid parallel Drafts, indexes existing docs in 00-context.md, and enables 0-token gates
alh adopt . --lean --hosts codex --dry-run
alh adopt . --lean --hosts codex

# Strategy 2 (Full Migration · Archive & Cross-Distill):
# Moves legacy docs to docs/legacy-archive/ (auto-excluded in docs.config.json),
# scaffolds your chosen Domain Profile + MIGRATION_PLAN.md + Archive x Live-Code DAG tasks
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --dry-run
alh adopt . --lean --profile web-saas --docs-strategy archive-switch --confirm-archive

# Verify docs, rule zero-drift, Git hooks, and test commands
alh verify . --run-checks
```

### 2. New Repository (Greenfield)

```sh
mkdir my-app && cd my-app && git init
alh init . --lean --locale en-US
```

### 3. Daily Cadence

| Change Size | Recommended Flow |
| :--- | :--- |
| **1–3 file local fix** | Work directly with your agent — no change doc required |
| **New feature / cross-module / contract change** | `alh change new <slug>` → implement & test → check off `acceptance.md` → `alh change archive <slug>` (syncs `SPEC.md`) |
| **Before merge / release** | `alh verify . --run-checks` + `alh review` (read-only cross-model diff audit) |

### 4. Behavioral & Token Ablation Eval

```sh
alh eval list                           # List all 12 core / hard / frontier cases
alh eval run --agent mock-oracle        # Verify local fixtures & graders (0 API calls)
alh eval run --suite frontier --agent codex --compare baseline,v1,v3 --out ./bench-frontier
```

---

## Command Reference

| Command | Description |
| :--- | :--- |
| `alh ui [dir] [--port 4318] [--no-open]` | Launch zero-dependency local Web Console (`127.0.0.1` + anti-CSRF token) |
| `alh adopt [dir] [--lean] [--docs-strategy thin-route\|archive-switch]` | Brownfield scan, dual legacy-doc migration, auto Git hooks & CLI audit |
| `alh init [dir] [--lean]` / `alh update [dir]` | Greenfield scaffold / SHA-256 manifest safe incremental update |
| `alh verify [dir] [--strict] [--run-checks]` | Deterministic doc structure, spec status, rule drift & test backpressure check |
| `alh change <new\|list\|status\|verify\|archive>` | 2-file change workflow with lazy `SPEC.md` crystallization |
| `alh rules <compile\|check\|list> [dir]` | 6-host single-source path-scoped rule compiler & drift checker |
| `alh hooks <install\|status\|uninstall> [dir]` | Install, inspect, or remove universal Git `pre-commit` / `pre-push` guardrails |
| `alh review [dir] [--reviewer codex\|claude\|gemini]` | Run read-only cross-model diff review against `git diff HEAD` |
| `alh task <add\|list\|ready\|claim\|done\|graph>` | Zero-DB DAG task ledger with atomic file locking |
| `alh ralph [dir] [--max-iterations N]` | Unattended fresh-context loop wired to DAG ledger & stall/deadlock breakers |
| `alh eval <list\|run\|scaffold\|grade>` | 12-case behavioral + Token/Cache ablation engine |
| `alh stats [dir]` / `alh doctor [--fix]` | Zero-PII guardrail telemetry / local CLI toolchain audit & install |
| `alh find` / `alh map` | Bounded read-only doc search / source-change impact lookup |

---

## Platform Support, Security & License

- **CI Coverage**: Tested on Linux and macOS across Node.js 18, 22, and 24 (171 passing tests). Windows PowerShell bootstrap is included (Git Hooks rely on Git Bash; experimental).
- **Security**: Local-first threat model and private reporting details are in [SECURITY.md](SECURITY.md).
- **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).
- **License**: [MIT License](LICENSE).
