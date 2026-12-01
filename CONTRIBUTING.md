# Contributing to AgentLock Harness

Thank you for your interest in contributing to **AgentLock Harness**!

## Core Engineering Invariants (Non-Negotiable)

Before opening a PR, please review [AGENTS.md](AGENTS.md) and ensure your changes preserve these 6 invariants:

1. **Zero Third-Party Runtime Dependencies**: `package.json` `dependencies` must stay strictly empty (`Node.js >= 18` built-ins only, including `alh ui`).
2. **Bilingual Parity (`zh-CN` / `en-US`)**: File sets across both `templates/` and `harness-templates/` must match identically, and shared executable/config assets (`.mjs`, `.sh`, `.json`, `.yml`, `.tmpl`, `git-hooks/*`) must remain byte-identical.
3. **Dumbbell Zero-Tax Discipline**: Respect entry budgets (`AGENTS.md <= 50L`, `SESSION.md <= 60L`, `docs/00-context.md <= 80L`) and never write UI assets or host bloat into user target repositories.
4. **Child-Process Hygiene**: Strip `NODE_TEST_CONTEXT` before spawning nested tests, close stdin (`stdio: ["ignore", ...]`) on headless agent CLIs, and set sufficient `maxBuffer` (`16–64 MB`).
5. **Zero Broken Links**: All relative Markdown links in root `*.md`, `docs/**/*.md`, and `.github/**/*.md` are checked by CI.
6. **Epistemic & Statistical Honesty**: Never present `mock-oracle` grader self-tests or static checks as real LLM accuracy; real model claims require paired evaluation evidence per [docs/agent-evaluation.md](docs/agent-evaluation.md).

## Local Development Workflow

```sh
git clone https://github.com/yjfkpyu/AgentLock-Harness.git
cd AgentLock-Harness
npm run check          # Validates bilingual parity, links, and all 170+ tests
npm pack --dry-run     # Verifies published npm package contents
```

## Pull Request Checklist

- Add automated regression tests under `tests/` for any new CLI command, core module, hook, or UI endpoint.
- Keep `README.md`, `README.zh-CN.md`, `RELEASE_NOTES.md`, and `docs/v3-roadmap.md` synced when user-facing CLI/UI behavior changes.
- Run `npm run check` from the repository root and paste the output in your PR description.
