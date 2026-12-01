# Release Notes

## v0.1.0 — Initial Open-Source Release

Released: 2026-12-01.

First public release of **AgentLock Harness** — a zero-dependency (`Node.js >= 18`, empty `dependencies`) engineering guardrail, 6-host rule compiler, local Web Console (`alh ui`), and behavioral/token benchmark CLI for AI coding agents.

### Highlights

- **Dumbbell Zero-Tax Architecture**:
  - Ultra-lean context entrypoints (`AGENTS.md <= 50L`, `SESSION.md <= 60L`, `docs/00-context.md <= 80L`) with `--lean` single-host adapters that avoid always-on skill discovery overhead.
  - Zero-token deterministic local shell via L4 Hooks (`pre-tool-guard`, `post-edit-check`, `stop-gate`, `staged-guard`, `rules-drift-check`) and universal Git `pre-commit` / `pre-push` guardrails.
- **Zero-Dependency Local Web Console (`alh ui`)**:
  - Powered purely by Node.js `node:http` and zero-build static assets (works completely offline, zero UI files written to inspected repos).
  - Strictly binds `127.0.0.1` with per-launch anti-CSRF session tokens, `Host`/`Origin` allowlists, and per-request nonce CSP.
  - Includes 4 interactive views: **Health & Guardrails**, **Onboarding & Toolchain Doctor**, **Spec Change & DAG Board**, and **Eval Lab** (with native SVG charts and collapsible equivalent CLI commands).
- **Dual-Strategy Brownfield Adoption (`alh adopt`)**:
  - Auto-detects Node/TS, Python (`python3 -B`), C/C++, Go, Rust, monorepos, test commands, and existing specs (`SPEC.md`, `openapi.*`, `ADR`, `openspec/`, `.specify/`).
  - **`thin-route` (default)**: Detects existing `docs/` and auto-selects `minimal` to prevent duplicate Draft templates while indexing existing docs in `docs/00-context.md`.
  - **`archive-switch` (opt-in with `--confirm-archive`)**: Safely moves legacy docs to `docs/legacy-archive/` (auto-excluded in `docs.config.json`), scaffolds the chosen Domain Profile, generates `.agentlock-harness/MIGRATION_PLAN.md`, and seeds Archive × Live-Code cross-distillation DAG tasks.
- **Self-Bootstrapping Spec Workflow (`alh change`)**:
  - Lightweight 2-file change packages (`delta.md` + `acceptance.md`), skipped for 1–3 file local fixes; `stop-gate.mjs` blocks finishing with unchecked acceptance boxes, and archiving lazily crystallizes verified contracts into `docs/06-dev-guide/SPEC.md`.
- **6-Host Single-Source Path-Scoped Rules (`alh rules`)**:
  - Author once in `.agentlock-harness/rules/*.md` and compile deterministically (zero timestamps for KV-cache stability) to **Claude Code, Codex CLI, Gemini CLI / Antigravity, Cursor, and GitHub Copilot**.
- **Zero-DB DAG Task Ledger, Cross-Model Review & Autonomous Loop (`alh task`, `alh review`, `alh ralph`)**:
  - Exclusive `O_CREAT | O_EXCL` file locks, DFS cycle detection, read-only cross-model diff review, and stall/deadlock circuit breakers.
- **12-Case Behavioral & Token/Cache Ablation Suite (`alh eval`)**:
  - Isolated Git fixtures across `core` (5), `hard` (4), and `frontier` (3) with native Codex/Claude/Gemini Token, Prompt-Cache Hit %, Mid-Session Cache Invalidation, and Tool-Call telemetry using strict paired deltas.
- **Layered Doc-Code Anti-Drift System**:
  - Commit-time 0-token drift guard in `staged-guard.mjs` via `code_refs` (`scripts/doc-map.mjs`): emits `Doc-Code Drift Advisory` by default, or hard-blocks when `guardrails.requireDocSyncOnMappedChanges: true` (with `AGENTLOCK_HARNESS_SKIP_DOC_DRIFT=1` one-off bypass).
  - Live working-tree drift detection (`src/core/doc-drift.mjs`) surfaced in `alh verify` (blocking under `--strict`) and `alh ui` Health & Guardrails diagnostics (`category: "doc-drift"`).
  - Spec-aware `alh review` (`cross-review.mjs`): automatically resolves mapped `Current` specs (≤6,000 chars) and injects them into the read-only cross-model diff audit to catch subtle semantic drift.
- **Bilingual Documentation & Governance Core (`zh-CN` / `en-US`)**:
  - 78 aligned Markdown templates per locale, bounded read-only doc search (`alh find`), source-impact lookup (`alh map`), SHA-256 manifest incremental updates, and 174 automated regression tests (`npm run check`).
