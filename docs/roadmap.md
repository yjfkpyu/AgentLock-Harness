# AgentLock Harness Roadmap

All milestones uphold four non-negotiable engineering principles: **zero third-party runtime dependencies (`Node.js >= 18`)**, **strict `zh-CN` / `en-US` template parity**, **zero target-repo UI pollution**, and **epistemic honesty** (never treating static checks or simulator runs as real LLM accuracy).

## Delivered in `v0.1.0`

- **Dumbbell Zero-Tax Architecture**: Ultra-lean context entrypoints (`AGENTS.md` / `SESSION.md` / `docs/00-context.md`) + 0-token local Node.js & universal Git `pre-commit` / `pre-push` guardrails.
- **Zero-Dependency Local Web Console (`alh ui`)**: Native `node:http` bound strictly to `127.0.0.1` + anti-CSRF session token, Health & Guardrails dashboard, Onboarding & Doctor, Spec Change & DAG board, and Eval Lab with native SVG charts.
- **Dual-Strategy Brownfield Adoption (`alh adopt`)**: Default `thin-route` (auto-downgrades to `minimal` when legacy `docs/` exist) and opt-in `archive-switch` (`docs/legacy-archive/` auto-excluded + Archive × Live-Code cross-distillation DAG tasks).
- **6-Host Single-Source Rule Compiler (`alh rules`)**: Deterministic zero-timestamp compilation across Claude Code, Codex CLI, Gemini CLI / Antigravity, Cursor, and GitHub Copilot.
- **Self-Bootstrapping Spec Flow, DAG Ledger, Cross-Review & Eval Engine**: `alh change` → lazy `SPEC.md`, zero-DB `alh task` with atomic locks, `alh review`, `alh ralph`, and the 12-case `alh eval` behavioral & Token/Cache benchmark suite.

## Upcoming

- **P1 · Prompt Cache Diagnostics & Regression Diffing**:
  - Surface per-turn `cacheInvalidations` in `alh eval` Markdown reports;
  - Optional soft advisory in `post-edit-check.mjs` when global rule files are edited mid-session alongside business code;
  - `alh eval diff <old-report.json> <new-report.json>` for release-to-release regression tracking;
  - Optional third-party framework benchmark comparison arms in `alh eval`.
- **P2 · Multi-Language Brownfield Polish**:
  - Fine-grained Python virtualenv detection (`.venv` / `venv` / `uv` / `poetry`);
  - Optional baseline test-debt latch in `agentlock-harness.json` (allow paying down pre-existing failing tests while strictly blocking new regressions);
  - Full Windows CI coverage in GitHub Actions.
- **P3 · Git-Native Evidence-Backed Lessons (Optional)**:
  - Opt-in `.agentlock-harness/lessons.md` written only from verified commits/tests with strict line budgets and expiry checks (no black-box external vector DBs).
