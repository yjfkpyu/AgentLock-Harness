# Maintaining AgentLock Harness

This repository ships two cohesive layers with zero third-party runtime dependencies (`Node.js >= 18`):
1. **v1 Documentation Core** (`templates/zh-CN` & `templates/en-US`): bilingual documentation templates, bounded read-only discovery (`doc-find.mjs`), code impact mapping (`doc-map.mjs`), structure validation (`validate-docs.mjs`), and SHA-256 manifest initializer (`init-docs.mjs`).
2. **v2/v3 Harness & Eval CLI** (`bin/agentlock-harness.mjs`, `src/`, `harness-templates/zh-CN` & `harness-templates/en-US`): dumbbell zero-tax adoption (`alh adopt --lean`), self-bootstrapping Spec workflow (`alh change` -> lazy `SPEC.md`), 6-host single-source rule compiler (`alh rules`), L4 & Git guardrails, DAG task ledger, heterogeneous review, Ralph loop, and the 12-case behavioral + Token/Cache ablation engine (`alh eval`).

> **Contributing or maintaining this repository?** Review the invariants below and [docs/v3-roadmap.md](docs/v3-roadmap.md), and run `npm run check` before making changes.

Project-local examples under `templates/` and `harness-templates/` are template content, not facts about this repository.

- Preserve `zh-CN` and `en-US` parity across BOTH `templates/` and `harness-templates/`. Keep file sets, profile catalogs, and executable `.mjs`/`.sh`/JSON assets byte-identical.
- Keep `package.json` `dependencies` strictly empty (zero third-party runtime dependencies, including upcoming `alh ui`).
- Keep default entries short and enforce the Dumbbell Zero-Tax architecture. Never write UI assets or host bloat into target user repositories.
- Strip `NODE_TEST_CONTEXT` before spawning nested test commands, close stdin (`stdio: ["ignore", ...]`) on headless agent CLIs, and set sufficient `maxBuffer` (`16–64 MB`).
- Distinguish accepted requirements, implementation, and verification. `mock-oracle` tests graders, not real LLM accuracy.
- Run `npm run check` from the repository root before claiming completion. Model behavior requires the separate [evaluation protocol](docs/agent-evaluation.md).
- Sync user-facing docs (`README.md`, `README.zh-CN.md`, `RELEASE_NOTES.md`, `docs/v3-roadmap.md`) with CLI changes. Commit, push, and publish only within explicit authorization.
