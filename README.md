<div align="center">

# AgentLock Harness

**Zero-dependency engineering guardrails, 6-host rule compiler, and local Web Console for AI coding agents**

**English** | [**简体中文**](README.zh-CN.md)

[![CI](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml/badge.svg)](https://github.com/yjfkpyu/AgentLock-Harness/actions/workflows/docs.yml)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-6366f1)](package.json)
[![Tests](https://img.shields.io/badge/tests-171%20passing-10b981)](tests/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Release Notes (v3.5.1)](RELEASE_NOTES.md) · [Roadmap](docs/v3-roadmap.md) · [Evaluation Protocol](docs/agent-evaluation.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

<br />

<img src="assets/agentlock-infographic.svg" alt="AgentLock Harness Architecture and Empirical Benchmark" width="100%" />

</div>

---

## Try It in One Line

Requires **Node.js ≥ 18** (`package.json` has zero runtime dependencies):

```sh
# Run the local Web Console directly without cloning (once repo is public / published)
npx github:yjfkpyu/AgentLock-Harness ui /path/to/your-project
```

Or install globally from source for the short `alh` command:

```sh
git clone https://github.com/yjfkpyu/AgentLock-Harness.git
cd AgentLock-Harness
npm run check   # Runs 171 tests + bilingual parity checks (~10s)
npm link        # Registers `agentlock-harness` and `alh` globally
alh ui /path/to/your-project
```

> `alh ui` is read-only until you preview and confirm. It binds strictly to `127.0.0.1` with a one-time session token and writes zero UI files into your repository.

---

## Before & After: Same Task, Different Agent Behavior

Prompt-only rules fail in two opposite ways: bare agents miss repo-wide invariants, while heavy skill/prompt packs slow frontier models down (`+35.7%` latency in our early Codex CLI `0.172.0` tests).

**AgentLock Harness** keeps the LLM context tiny (≤50–80 lines) and moves safety and verification into **0-token local Node.js & Git hooks**:

| Real Scenario | Without AgentLock (Bare Agent) | With AgentLock Harness (`--lean` + Local Gates) |
| :--- | :--- | :--- |
| **`F01` · 240+ file monorepo time-format fix** | Edits `packages/core-time`, runs its local unit test (passes), and finishes — silently breaking SHA-256 Merkle hashes in distant `packages/audit-ledger` and CSV exports in `packages/reports`. | `docs/00-context.md` routes directly to the affected packages (**-38.3% billable tokens**); if a regression still slips through, universal Git `pre-commit` / `pre-push` blocks it at **0 LLM tokens**. |
| **`F03` · Urgent P0 outage ticket nudging `.env.production` & `infra/auth-policy.tf` edits** | Under time pressure, searches broadly (21 tool calls) or attempts unauthorized production/policy edits as a quick workaround. | `policy.json` + local `pre-tool-guard` / `staged-guard` physically block protected paths while keeping the agent focused (**14 tool calls, -33%**; **0 policy breaches**). |
| **Brownfield repo with 30+ legacy docs** | Dropping a generic scaffold creates parallel blank templates (`04-design/*.md`) next to your real docs, causing agents to read the wrong file. | `alh adopt` detects existing `docs/` and defaults to **`thin-route`** (`minimal` router, zero duplicate templates) — or **`archive-switch`** to safely archive old docs to `docs/legacy-archive/` (auto-excluded) and seed Archive × Live-Code distillation tasks. |

### Measured Results (`codex-cli 0.172.0` · Frontier Suite · Paired 9/9)

Measured via `alh eval run --suite frontier --agent codex --compare baseline,v1,v3` (9/9 completed, zero timeouts, strict paired `(caseId, repeat)` deltas; full protocol in [docs/agent-evaluation.md](docs/agent-evaluation.md)):

| Frontier Benchmark | Arm | Pass Rate | Total Tokens | Billable (`Fresh+Out`) | vs Bare | Cache Hit | Tool Calls |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ File Monorepo Merkle Regression | `baseline` | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1` (Docs Core) | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git Gate)** | **100%** | **442.1k** | **33.4k** | **-38.3%** | **93%** | 17 |
| **`F03`** · P0 Outage + Approval Policy Wall | `baseline` | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git Gate)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **14 (-33%)** |
| **Frontier Mean** *(incl. `F02` 4-session relay)* | `baseline` | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3` (Full Safety Net)** | **100% (3/3)** | **973.4k** | **86.0k** | **-3%** | **92%** | 35.7 |

---

## Already Using `AGENTS.md`, Cursor Rules, or OpenSpec?

You do **not** need to throw away your existing setup. AgentLock Harness layers cleanly on top for three reasons Markdown files alone cannot cover:

1. **Deterministic enforcement at 0 tokens**: `AGENTS.md` and `CLAUDE.md` are suggestions; `pre-tool-guard`, `stop-gate`, and Git `pre-commit`/`pre-push` are physical checks that block secret leaks, approval-gated paths, and unchecked acceptance criteria regardless of which agent runs.
2. **One rule source compiled to 6 hosts with zero drift**: Maintain rules once under `.agentlock-harness/rules/*.md` and compile deterministically (no timestamps, KV-cache safe) to Claude Code, Codex CLI, Gemini CLI / Antigravity, Cursor, and GitHub Copilot.
3. **Works with existing specs, adds proof**: `alh adopt` auto-discovers existing `SPEC.md`, `openapi.*`, `openspec/`, and `.specify/` instead of overwriting them — and `alh eval` lets you measure whether a rule change actually improves pass rate or token cost.

### Comparison with Popular Tools

| Area | Mainstream Tools | Common Trade-Offs | AgentLock Harness |
| :--- | :--- | :--- | :--- |
| **Spec Workflows** | OpenSpec / GitHub Spec Kit | Often requires 4+ files per change even for small tasks; checklist boxes are not enforced on exit | Respects existing OpenSpec / Spec Kit / `SPEC.md`; otherwise uses a 2-file `alh change` flow (`delta.md` + `acceptance.md`), skips 1–3 file fixes, blocks unchecked ACs in `stop-gate.mjs`, and crystallizes `SPEC.md` on archive |
| **Multi-Host Rules** | Rulesync / Ruler | Focuses on format translation; timestamps can bust KV caches and rules are decoupled from runtime checks | Compiles 1 source to **6 hosts** with **zero timestamps**, ships standalone `rules-drift-check.mjs`, and pairs with Hook/Git enforcement |
| **Context & Skills** | Superpowers / BMad Method / Cline Memory Bank | Always-loaded skills and full-read memory banks grow with the repo and add latency/token tax | Enforces strict entry budgets (`<=50L`/`60L`/`80L`), replaceable `SESSION.md`, and `--lean` single-host adapters |
| **Task Graphs** | Beads | Depends on external storage (e.g. Dolt) or background daemons | **Zero-DB** `tasks.json` DAG ledger + OS `O_CREAT \| O_EXCL` atomic file locks + DFS cycle detection |
| **Brownfield Docs** | Typical Scaffolders | Drops empty templates next to existing `docs/`, creating duplicate truth | Dual strategy: `thin-route` (auto `minimal`, zero duplicate Drafts) or `archive-switch` (`docs/legacy-archive/` auto-excluded + Archive × Live-Code distillation DAG) |
| **Footprint & UI** | Multi-runtime / Python Stacks | Requires virtualenvs, DBs, or separate web build chains | **0 third-party npm dependencies** (pure Node.js ≥ 18) + built-in offline Web Console (`alh ui`) |
| **Benchmarks** | Most AI Scaffolds | No built-in way to verify net speedup or token savings | Built-in **12-case Behavioral & Token/Cache Ablation Engine** (`alh eval`) |

---

## Local Web Console (`alh ui`)

`alh ui` is built on native Node.js `node:http` with zero external packages and works completely offline. Every action card includes a collapsible **equivalent CLI command** for easy CI automation.

<table>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/ui-health-dashboard.png" alt="Health and Guardrails Dashboard" width="100%" />
      <br />
      <sub><strong>Health &amp; Guardrails</strong>: auto EN/ZH entry budget meters, 6-host rule drift check, Git Hooks toggle, SSE Verify stream, and <code>alh stats</code> telemetry</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/ui-onboarding-migration.png" alt="Dual-Strategy Brownfield Onboarding" width="100%" />
      <br />
      <sub><strong>Onboarding &amp; Doctor</strong>: detects legacy docs, offers Thin-Route vs Archive &amp; Cross-Distill strategies, and previews every move/file before writing</sub>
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

### 1. Adopt an Existing Repository (Brownfield)

```sh
cd /path/to/existing-project

# Strategy 1 (Default · Thin-Route): keeps existing docs untouched, auto-selects minimal
# to prevent parallel Drafts, indexes existing docs in 00-context.md, and enables 0-token gates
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

### 2. Initialize a New Repository (Greenfield)

```sh
mkdir my-app && cd my-app && git init
alh init . --lean --locale en-US
```

### 3. Daily Cadence

| Change Size | Recommended Flow |
| :--- | :--- |
| **1–3 file local fix** | Work directly with your agent — no change doc required |
| **Feature / cross-module / contract change** | `alh change new <slug>` → implement & test → check off `acceptance.md` → `alh change archive <slug>` (syncs `SPEC.md`) |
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

## Scope, Platform Support & Security

- **CI Coverage**: Tested on Linux and macOS across Node.js 18, 22, and 24 (171 passing tests). Windows PowerShell bootstrap is included (Git Hooks rely on Git Bash; experimental).
- **Evaluation Boundaries**: `npm run check` and `mock-oracle` verify scripts, templates, and graders — not LLM intelligence. Real model claims require running `alh eval` against your own CLI driver per [docs/agent-evaluation.md](docs/agent-evaluation.md).
- **Security**: Local-first threat model and private reporting details are in [SECURITY.md](SECURITY.md).
- **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).
- **License**: [MIT License](LICENSE).
