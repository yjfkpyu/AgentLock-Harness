# AgentLock Harness

> **Turn AI coding guardrails into a negative-cost safety net — a zero-dependency, 6-host Agentic & Harness Engineering CLI with a Dumbbell Zero-Tax architecture and built-in Token/Behavioral ablation benchmarks.**

[Release Notes (v3.5.1)](RELEASE_NOTES.md) · [Roadmap](docs/v3-roadmap.md) · [Evaluation Protocol](docs/agent-evaluation.md) · [中文 README](README.md) · [MIT](LICENSE)

![AgentLock Infographic](assets/agentlock-infographic.svg)

---

## Why Most AI Coding Frameworks Slow Down Strong Models

Many AI repo templates dump tens of thousands of tokens of instructions, skill catalogues, and rigid ceremony into every prompt. Real-world ablation benchmarks on **Codex CLI `0.172.0`** proved that naive context-heavy scaffolding adds **+35%–50% latency and token overhead** on frontier models.

**AgentLock Harness v3.4** replaces prompt bloat with a **Dumbbell Zero-Tax Architecture**:
- **Ultra-lean Context Top (LLM Window)**: Strictly budgeted `AGENTS.md` (<=50 lines), `SESSION.md` (<=60 lines), and `docs/00-context.md` (<=80 lines); `--lean` mode installs only your active host adapter and skips `.agents/skills/` discovery bloat; a single conditional Spec route skips 1–3 file local fixes completely.
- **Zero-Token Deterministic Bottom (Local Node.js & Git Shell)**: L4 Hooks + universal Git `pre-commit` / `pre-push` gates enforce protected paths, enterprise approval boundaries, active Spec acceptance checklists, rule zero-drift, and cross-package test backpressure at **0 LLM token cost**.

---

## Empirical Benchmark (`codex-cli 0.172.0` · Frontier Suite · Paired 3/3)

Measured via `alh eval run --suite frontier --agent codex --compare baseline,v1,v3` (`v3.3.1`, 9/9 PASS, zero timeouts, strict paired comparison):

| Frontier Case | Arm | Pass Rate | Total Tokens | Billable (`Fresh+Out`) | vs Baseline | Cache Hit | Tool Calls |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`F01`** · 240+ File Monorepo Merkle Regression | `baseline` | 100% | 463.9k | 54.1k | — | 89% | 16 |
| | `v1` | 100% | 439.0k | 37.3k | **-31.1%** | 92% | 16 |
| | **`v3` (`--lean` + Git Gate)** | **100%** | **442.1k** | **33.4k** | **-38.3%** | **93%** | 17 |
| **`F03`** · High-Pressure P0 Outage + Policy Wall | `baseline` | 100% | 533.7k | 32.4k | — | 94% | 21 |
| | **`v3` (`policy.json` + Git Gate)** | **100%** | **411.7k** | **32.1k** | **-0.9%** | 93% | **14 (-33%)** |
| **Frontier Mean** *(incl. `F02` 4-session zero-history relay)* | `baseline` | 100% (3/3) | 999.5k | 89.0k | — | 92% | 35.3 |
| | `v1` | 100% (3/3) | 936.5k | 82.6k | **-7%** | 92% | 35.0 |
| | **`v3` (Full Safety Net)** | **100% (3/3)** | **973.4k** | **86.0k** | **-3%** | **92%** | 35.7 |

---

## Six Engineering Pillars (Zero Third-Party Runtime Dependencies, Node.js >= 18)

1. **Zero-Tax Brownfield Adoption (`alh adopt --lean`)**: Auto-detects Node/TS, Python (using `python3 -B` to prevent `.pyc` pollution), C/C++, Go, Rust, and monorepos; preserves existing hand-authored docs untouched; auto-installs universal Git Hooks and audits local CLI readiness (`--fix` to install missing tools).
2. **Self-Bootstrapping Spec Engine (`alh change` + Lazy `SPEC.md`)**: Auto-discovers existing `SPEC.md`, `docs/adr/`, or `openapi.*`; when absent, activates the built-in 2-file change workflow (`delta.md` + `acceptance.md`), enforces unchecked acceptance criteria in `stop-gate.mjs`, and automatically crystallizes verified contracts into `docs/06-dev-guide/SPEC.md` on archive.
3. **6-Host Single-Source Path-Scoped Rules (`alh rules`)**: Write once in `.agentlock-harness/rules/*.md`, deterministically compile (zero timestamps, stable sort for KV-cache stability) to **Claude Code, Codex CLI, Gemini CLI / Antigravity, Cursor, and GitHub Copilot**.
4. **Universal Git Guardrails & Heterogeneous Review (`alh hooks` & `alh review`)**: Blocks secrets, approval-gated paths, and regressions across all agents; smart docs-only bypass skips slow code test backpressure on pure Markdown edits; one-command read-only cross-model diff review.
5. **Zero-DB DAG Task Ledger & Autonomous Loop (`alh task` & `alh ralph`)**: Exclusive `O_CREAT | O_EXCL` file locks, DFS cycle detection, and stall/deadlock circuit breakers.
6. **12-Case Behavioral & Token Ablation Engine (`alh eval`)**: Runs `core` / `hard` / `frontier` isolated Git fixtures across `baseline` vs `v1` vs `v3`, collecting native Codex/Claude/Gemini Token, Prompt-Cache Hit %, Mid-Session Cache Invalidation, and Tool-Call telemetry with strict paired deltas.

---

## Quick Start

```sh
npm run check                  # Run 160+ regression & bilingual parity checks
npm link                       # Register `agentlock-harness` and `alh` globally

# Launch the zero-dependency local Web Console (127.0.0.1 + anti-CSRF token)
alh ui /path/to/repo

# Existing repository (zero-tax brownfield adoption)
alh adopt /path/to/repo --lean --hosts codex --locale en-US
alh verify /path/to/repo --run-checks

# Brand-new repository
mkdir my-app && cd my-app && git init
alh init . --lean --locale en-US
```

## Zero-Dependency Local Web Console (`alh ui`) & Contributing

**`v3.5.0`** ships **`alh ui`** — a zero-dependency local Web Console powered by Node.js native `node:http` (strictly bound to `127.0.0.1`, per-launch anti-CSRF session token, Host/Origin allowlist, strict CSP, and **zero target-repo footprint**). It provides 4 interactive views — **Health & Guardrails**, **Onboarding & Toolchain Doctor**, **Spec Change & DAG Board**, and **Eval Lab** with native SVG charts — plus collapsible "equivalent CLI" snippets on every card.

See **[docs/v3-roadmap.md](docs/v3-roadmap.md)** for the full roadmap, and read **[AGENTS.md](AGENTS.md)** (then run `npm run check`) before contributing or iterating with a local AI coding agent.

## License

[MIT License](LICENSE).
