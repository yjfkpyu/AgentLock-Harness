---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Agent products

Products that actually implement agents, tool calls, or task execution. AI-assisted development alone does not need this profile.

## Initialize

```sh
node scripts/init-docs.mjs ../my-project --profile agent-platform
```

Preview is the default; --write creates without overwriting. Selected topics are defined by the [catalog](../profiles.json) and [shared guide](../README.md), not a second manual list.

## Verification focus

Define execution entries, states, permissions, cancellation, and recovery from actual code. Add MCP, A2A, skills, or memory only when present.

Reuse existing contracts, tasks, and checks. Empty sample documents do not establish product capability.
