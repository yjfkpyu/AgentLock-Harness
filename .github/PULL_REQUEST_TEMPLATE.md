## Summary

Describe what changed and why.

## Type of change

- [ ] CLI / Core Engine (`bin/`, `src/core/`, `src/cli/`)
- [ ] Local Web Console (`src/ui/`)
- [ ] Bilingual Templates / Hooks (`templates/`, `harness-templates/`)
- [ ] Eval Benchmark Suite (`alh eval`)
- [ ] Documentation / Governance

## Checklist

- [ ] `package.json` `dependencies` remains empty (zero third-party runtime dependencies).
- [ ] Both `zh-CN` and `en-US` templates updated in parity if templates changed.
- [ ] Added automated regression tests under `tests/`.
- [ ] Ran `npm run check` from the repository root (all checks green).
- [ ] No secrets, tokens, or personal credentials committed.
- [ ] Kept static/simulator checks clearly distinct from real LLM benchmark claims.

## Validation

Paste `npm run check` output or screenshots (for `alh ui` changes).
