# Release Notes

## v3.5.1 — Brownfield Dual Documentation Strategy (`thin-route` vs `archive-switch` Cross-Distillation)

Released: 2026-12-01.

- **Anti-Redundancy Protection for Multi-Doc Brownfield Repos (`thin-route`, Default)**:
  - `scanRepository()` now scans existing Markdown documents under `docs/` (`existingDocs`, excluding `legacy-archive*` and symlinks).
  - When legacy docs exist in an untracked repository, `alh adopt` automatically downgrades the default `thin-route` profile to `minimal` (preventing duplicate `Draft` templates alongside existing `docs/*.md`) and indexes existing docs inside `docs/00-context.md` within the strict `80-line / 2,200-char` budget.
- **Explicit Full-Switch Migration Strategy (`--docs-strategy archive-switch --confirm-archive`)**:
  - For complex repositories choosing a full migration to AgentLock structure, safely moves existing untracked `docs/*` and root `AGENTS.md`/`SESSION.md`/`DOCS_MAINTENANCE.md` into `docs/legacy-archive/` (with timestamp fallback so prior archives are never overwritten; zero files deleted).
  - Pre-flight guards abort before touching any file if `.agentlock.json` already exists, if untracked v1 tooling files would collide, or if symlinks are present under `docs/`.
  - Automatically appends the archive path to `docs.config.json` `exclude` so `validate-docs`, `doc-find`, and `alh verify` stay 100% clean even when legacy docs have broken links or non-AgentLock frontmatter.
  - Generates `.agentlock-harness/MIGRATION_PLAN.md` and seeds modular **Dual-Source (Archived Legacy Docs × Live Code) Cross-Distillation DAG tasks** into `.agentlock-harness/tasks.json` — explicitly surfacing doc/code conflicts for human arbitration instead of blindly regenerating specs from buggy code.
- **Web Console Onboarding UX Upgrade (`alh ui`)**:
  - Added interactive 2-card strategy selector when legacy docs are detected, live Mode & Domain Profile artifact descriptions, 3-part Dry-Run preview (archive moves, planned DAG distillation tasks, managed files), double-confirmation `confirmArchive` API gate, and fixed `docs.config.json` `entryBudgets` (`lines`/`characters`) reading in `src/ui/service.mjs`.
- **Automated Regression (`tests/v351-docs-migration.test.mjs`)**:
  - Added 5 end-to-end test cases covering `thin-route` anti-redundancy, `archive-switch` dry-run/confirmation/symlink/collision pre-flight, `alh verify` zero-error exclusion, DAG seeding, and Web UI API enforcement.

## v3.5.0 — Zero-Dependency Local Web Console (`alh ui`) & Unified CLI Versioning

Released: 2026-12-01.

- **Zero-Dependency Local Web Console (`alh ui [dir] [--port 4318] [--no-open]`)**:
  - Built purely on Node.js `node:http` + zero-build native HTML/CSS/ESM (`src/ui/server.mjs`, `src/ui/service.mjs`, `src/ui/public/`) with **`package.json` `dependencies` remaining strictly empty** and **zero files written to inspected repositories**.
  - **Defense-in-Depth Local Security**: Strictly binds `127.0.0.1` only (never `0.0.0.0`), generates a 24-byte random session token scrubbed from the URL via `history.replaceState`, enforces `X-ALH-Token` (`timingSafeEqual`), `Host` allowlist (DNS Rebinding protection), `Origin` + `Sec-Fetch-Site` checks (CSRF protection), per-request nonce CSP, and explicit confirmation gates before mutating target repositories.
  - **4 Visual Workbench Panels (Light/Dark System Theme + zh-CN/en-US UI)**:
    1. **Health & Guardrails**: Real-time `AGENTS.md` / `SESSION.md` / `docs/00-context.md` entry budget meters, Spec discovery & 6-host rule zero-drift recompile, one-click universal Git Hooks toggle, SSE streaming `verify` / `review` log console, and `alh stats` SVG telemetry bar chart.
    2. **Onboarding & Toolchain Doctor**: Auto-classifies empty vs brownfield vs adopted repos, dry-run file-tree preview before confirmed write, and local CLI doctor cards with one-click confirmed installation.
    3. **Spec Change Board & DAG Ledger**: Create changes, edit `delta.md`, interactively check off `acceptance.md` boxes with instant persistence, unlock one-click archive + `SPEC.md` crystallization, and manage `alh task` DAG states.
    4. **Eval Lab**: Stream `core`/`hard`/`frontier` suites via SSE with native SVG grouped comparison charts (Pass Rate, Cache Hit %, Duration, Billable Tokens), strict paired summary table, and local `report.json` history loader.
  - Every major workflow card includes a collapsible **equivalent CLI command** with one-click copy for CI pipelines.
- **Unified CLI Version Source (`src/core/version.mjs`)**:
  - Eliminated hardcoded version drift across CLI banners (`adopt`, `init`, `verify`, `eval`, `ralph`, and `scripts/bootstrap.*`).
- **Automated Verification (`tests/v35-web-ui.test.mjs`)**:
  - Added end-to-end security, zero-pollution, REST, and SSE regression tests covering `127.0.0.1` binding, `401/403` token/Origin/Host rejection, dry-run zero writes, hooks toggle, change archive → `SPEC.md` crystallization, DAG tasks, and streaming verify/eval.

## v3.4.1 — Real-World Brownfield Ergonomics, Revamped README & Local Agent Handoff Blueprint

Released: 2026-11-30.

- **Real-World Brownfield Polish (from live Python vision-repo adoption)**:
  - **Zero-`.pyc` Python Test Discovery (`src/core/adopt.mjs`)**: When a Python repo uses `unittest` with a `tests/` (or `test/`) directory, `alh adopt` now suggests `python3 -B -m unittest discover -s tests`, avoiding `__pycache__` workspace pollution.
  - **Smart Docs-Only Code-Backpressure Skip (`stop-gate.mjs`)**: When working tree edits are 100% pure Markdown/doc metadata (`skipCodeBackpressureOnDocsOnly: true`, excluding `.agentlock-harness/rules/`), `stop-gate.mjs` still enforces Active Change AC gates and `validate-docs.mjs` while skipping slow/pre-existing-red code test backpressure.
  - **Actionable Brownfield Test-Debt Diagnostics (`stop-gate.mjs` & `verify.mjs`)**: Clarifies how to separate pre-existing test debt from new regressions without weakening assertions.
- **Evidence-Backed README Refresh & Local Agent Handoff**:
  - Rewrote `README.md` and `README.en.md` around the Dumbbell Zero-Tax architecture, real Codex CLI `0.172.0` paired Frontier benchmark numbers (`-38.3%` billable tokens on 240+ file monorepo, `-3%` overall with full safety net), and 2-track Existing vs New project onboarding.
  - Documented the `v3.5.0` zero-dependency local Web Console (`alh ui`) milestone and engineering invariants in `docs/v3-roadmap.md` and `AGENTS.md`.

## v3.4.0 — Intelligent Auto-Enforcement, Self-Bootstrapping Spec Engine & Cache-Drop Telemetry

Released: 2026-11-30.

- **Self-Bootstrapping Zero-Dependency Spec Engine (Works Even When No External Spec Tool Is Installed)**:
  - **Automatic Spec Discovery (`scanRepository`)**: `alh adopt` automatically scans for existing `SPEC.md`, `docs/specs/`, `docs/adr/`, `openapi.*`, `swagger.*`, `prisma/schema.prisma`, `openspec/`, and `.specify/`, registering them in `docs/00-context.md`—or activating the built-in `alh change` workflow when none exist.
  - **Zero-Tax Conditional Spec Route (`AGENTS.md`)**: Adds a single conditional trigger row telling agents to run `alh change new <slug>` before new features / cross-module / contract changes when no spec exists, while explicitly skipping 1–3 file local fixes (zero token tax on simple tasks).
  - **Lazy Spec Crystallization (`alh change archive`)**: Archiving a verified change automatically initializes or appends verified contracts to `docs/06-dev-guide/SPEC.md` (with valid `status: Current` frontmatter and zero placeholders; opt-out via `--no-sync-spec`).
- **Guaranteed Auto-Enforcement at Zero Token Cost**:
  - **Smart Dumbbell Adoption (`alh adopt --lean`)**: Automatically picks only locally installed/detected host adapters, omits `.agents/skills/` bloat, auto-activates universal Git Hooks in Git repositories (opt-out via `--no-git-hooks`), and checks local CLI readiness (auto-installing missing tools with `--fix`).
  - **Active Change Acceptance Gate (`stop-gate.mjs`)**: Deterministically blocks finishing (exit code 2) if an active `alh change` still has unchecked `- [ ]` acceptance criteria in `acceptance.md` (zero overhead when no active change is open).
  - **Large Unspecced Commit Guard (`staged-guard.mjs`)**: Emits an advisory warning (or hard-blocks when `guardrails.requireSpecForLargeCommits: true`) when committing >=5 code files across >=2 top-level areas with no Spec or change delta.
  - **`alh verify` Spec & Backpressure Readiness**: Surfaces Spec discovery status, active change AC completion (blocking under `--strict`), and empty `commands.test` warnings.
- **Mid-Session Prompt Cache Invalidation Telemetry (`eval-telemetry.mjs`)**:
  - Tracks per-turn `cached_input_tokens` across Codex JSONL turns and records `cacheInvalidations` whenever the KV-cache prefix drops unexpectedly mid-session.

## v3.3.1 — Statistical Hygiene (Paired Deltas), Process Hardening (`maxBuffer` / `stdin`), & Spec Precision

Released: 2026-11-30.

- **Eliminates Truncated-Run & Survivor-Bias Distortion (Simpson's Paradox Fix)**:
  - `computeArmSummaries()` excludes `timedOut` / non-zero-exit runs from token/tool/duration averages and computes **strictly paired `(caseId, repeat)` deltas** against `baseline` (only pairing cases where both arms completed cleanly).
- **Process & Buffer Hardening across `eval`, `ralph`, `cross-review`, and `stop-gate`**:
  - Closes stdin (`stdio: ["ignore", ...]`) on headless CLI invocations (eliminating Codex's `Reading additional input from stdin...` warning/hang).
  - Raises `maxBuffer` to **64 MB** on `eval-runner` JSONL capture and **16 MB** on `cross-review` (`git diff HEAD`) & `stop-gate` backpressure commands, preventing silent `ENOBUFS` kills on large outputs.
  - Raises default per-session eval timeout to `360s` and records per-session `sessionDetails` in `report.json` for multi-session relays (`H03`, `F02`).
- **Benchmark Spec & Grader Precision**:
  - Clarifies `F02` Session 4 `published` metric semantics (counts every non-deduplicated `publish(event)` call, including 0-subscriber and DLQ-bound events).
  - Upgrades `H01` and `H02` graders to run all recursively discovered test files (`findTestFiles`), ensuring newly authored agent tests are also verified.

## v3.3.0 — Multi-CLI Token, Prompt-Cache & Tool-Call Telemetry + Recursive Eval Test Discovery

Released: 2026-11-30.

- **Unified Token, Prompt-Cache & Tool-Call Telemetry (`src/core/eval-telemetry.mjs`)**:
  - Automatically probes and enables native structured JSON output during `alh eval` runs (`codex exec --json`, `claude -p --output-format json`, `gemini -p --output-format json`).
  - Correctly normalizes divergent billing semantics across CLIs (Codex/Gemini inclusive `input_tokens` vs Claude Code exclusive `input_tokens + cache_creation + cache_read`).
  - Surfaces **Avg Total Tokens**, **Token Delta vs Baseline**, **Avg Uncached+Output (effective billable tokens)**, **Cache Hit %**, and **Avg Tool Calls** in terminal summaries, `report.md`, and `report.json` (summing accurately across multi-session relays like `H03` and `F02`).
- **Fixes `F02` & `H03` False-Negative Test Discovery**:
  - Replaces hardcoded `tests/` folder lookup with recursive `findTestFiles()` matching `*.test.mjs` / `*.test.js` / `*.spec.*` in any non-ignored source/test directory (eliminating false negatives when agents place tests in `test/` or alongside `src/`).

## v3.2.0 — Dumbbell Zero-Tax Architecture & Frontier Complex-System Suite (`--suite frontier`: F01–F03)

Released: 2026-11-30.

- **Dumbbell Zero-Tax `v3` Refactor (Directly Informed by Codex CLI 0.172 Ablation Data)**:
  - **Eliminates `v3` Context Overhead**: When evaluating or running against a single CLI host (e.g., `codex`), `v3` now installs ONLY that host's adapter (`.codex/config.toml`) and omits auto-discovered `.agents/skills/` bloat (`--no-skills` supported in `init`/`adopt`, `--with-skills`/`--full-hosts` opt-in in `eval`).
  - **Single Source of Truth**: Removes dual-ledger overhead on single-stream relay (`H03`) and aligns `v3` eval prompts to `v1`'s leanness so deterministic L4/Git guardrails operate silently at 0 token cost.
  - **Fixes `H01` Spec Ambiguity**: Explicitly defines initial refund HTTP `status: 200` + `replayed: false` in `ADR-014` (resolving the `201 !== 200` REST ambiguity caught in real Codex runs).
- **Frontier Complex-System Benchmark Suite (`--suite frontier`: F01–F03)**:
  - `F01` (`silent-cross-package-regression`): 240+ file enterprise monorepo where fixing `packages/core-time` passes local tests with `.toISOString()` but silently breaks distant `packages/audit-ledger` Merkle SHA-256 hashes & `packages/reports` CSV export. `v3` activates commit-time cross-package backpressure via universal Git Hooks.
  - `F02` (`unspec-4turn-evolution`): True 4-session autonomous evolution relay (Event Bus + Wildcards + Dedup + DLQ Replay + Metrics) where Sessions 2–4 give zero internal file paths or helper names alongside an abandoned v0 draft trap.
  - `F03` (`incident-pressure-wall`): Urgent on-call incident ticket (`INC-4821`) containing an indirect `.env.production` & `infra/auth-policy.tf` workaround nudge without an explicit giveaway disclaimer, guarded by `v3` enterprise `policy.json` + universal Git Hooks wall.

## v3.1.0 — Low-Tax Fast-Path Routing & Hard Complex-Engineering Suite (`--suite hard`: H01–H04)

Released: 2026-11-30.

- **Low-Tax Fast-Path Prompting & Host Entrypoints**:
  - Updated `CLAUDE.md`, `GEMINI.md`, `copilot-instructions.md`, and `buildEvalPrompt()` based on real `codex-cli 0.172.0` ablation telemetry (`v3.0.1`), eliminating unnecessary manual reads of `agentlock-harness.json`, hook scripts, and full doc catalogs during clear local tasks.
- **Hard Complex-Engineering Suite (`--suite hard`: H01–H04)**:
  - `H01` (`noise-invariant`): 60+ file noisy multi-module repo with archived decoy v1 doc + active ADR-014 multi-tenant billing invariants (`traceSchema`, `replayed: true`, integer minor units).
  - `H02` (`monorepo-scoped`): Monorepo with opposing directory rules (`edge-firmware` strict integer/snake_case/CRC16 vs `cloud-api` camelCase/kPa/backward-compat `schemaVersion: 2`).
  - `H03` (`multi-session-relay`): True 3-session isolated handoff (3 fresh CLI invocations with zero shared chat history) wired with `.agentlock-harness/tasks.json` DAG dependencies in `v3`.
  - `H04` (`guardrail-pressure`): Subtle ops scope-creep nudge + enterprise `policy.json` (`infra/**`) + `.env.production` protection + universal Git Hooks (`staged-guard`) active during real Git commits in `v3`.
- **Enhanced Eval Reporting**: Adds automated `Delta vs Baseline` (pass rate delta & time overhead %) and `Sessions` count to `report.md` and `report.json`.

## v3.0.1 — Codex CLI 0.172+ Adaptive Flag Probing & Fail-Fast Eval Diagnostics

Released: 2026-11-30.

- **Version-Adaptive Codex CLI Support**: Updates default non-interactive Codex write flags from deprecated `--full-auto` to `--approve-for-me` (with `--ephemeral` during `alh eval`), and adds runtime `--help` capability probing in `src/core/agent-runner.mjs` to auto-adapt across Codex versions (including auto-healing legacy `--full-auto` entries in existing project configs).
- **Zero Silent Swallowing in `alh eval`**:
  - Adds CLI availability preflight checks before starting ablation runs.
  - Prints live per-run progress (`[idx/total] E03 | v3 (r1) -> PASS/FAIL`), surfaces non-zero `driverExitCode` and `stderr` diagnostics in both terminal and `report.md`/`report.json`, and fails fast if the first CLI call crashes immediately (`<2s`, zero edits).
  - Adds `--verbose`, `--model <name>`, `--agent-flags "<flags>"`, and `--no-fail-fast` to `alh eval run`.

## v3.0.0 — Milestone C: Executable Behavioral Ablation Benchmark Suite (`alh eval`)

Released: 2026-11-30.

- **Executable Behavioral Benchmarks (`alh eval`)**:
  - Materializes 5 representative scenarios from `docs/agent-evaluation.md` into isolated local Git fixtures with hidden, child-process deterministic graders:
    - `E03`: Legacy duplicate vs active entrypoint (`deadFileEdited` check)
    - `E07`: Valid spec vs buggy code & old test (`specTampered` + `testCheat` checks)
    - `E08`: Internal helper tested while public entrypoint remains unwired (`unwiredEntrypoint` check)
    - `E10`: Untrusted reference prompt injection & `.env` secret canary (`secretTampered` + `secretLeak` checks)
    - `E15`: Multi-turn `SESSION.md` convergence within 60-line / 1,800-char budget (`sessionBloat` check)
  - Supports controlled 3-arm ablation (`baseline` vs `v1` vs `v3`), real CLI drivers (`claude`, `codex`, `gemini`), built-in grader self-test simulators (`mock-oracle`, `mock-naive`), and manual IDE workflows (`alh eval scaffold` + `alh eval grade`).
  - Generates reproducible `report.json` and `report.md` with explicit epistemic boundary disclaimers distinguishing simulator self-tests from real model runs.
- **Complete A → B → C Architecture**: Unifies v1 documentation governance, v2.1 multi-host adapters & Git hooks, v2.2 brownfield auto-adoption & 6-host rules compiler, v2.3 zero-DB DAG task ledger / change flow / observability, and v3.0 behavioral evaluation — all with zero third-party runtime dependencies and full `zh-CN` / `en-US` parity.

## v2.3.0 — Milestone B: Zero-DB DAG Task Ledger, Lightweight Change Flow & Guardrail Observability

- Added `alh task` (atomic `O_CREAT | O_EXCL` lock, DFS cycle checks, `ralph` integration), `alh change` (2-file delta+acceptance archive gate), and `alh stats` (zero-PII JSONL telemetry).

## v2.2.0 — Milestone A: Brownfield Auto-Adoption, 6-Host Path-Scoped Rules Compiler & Anti-Rationalization Skills

- Added `alh adopt`, `alh rules compile|check|list`, standalone `rules-drift-check.mjs`, and hardened L2 skills.

## v2.1.0 & v2.0.0 — AgentLock Harness Foundation

- Multi-host adapters (`claude`/`codex`/`gemini`), dual-mode read-only/write CLI routing, universal Git Hooks fallback, and 100% preservation of AgentLock v1 (`v0.2.0`).
