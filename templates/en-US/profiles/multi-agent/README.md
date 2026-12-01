---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Parallel development

Explicitly authorized parallel developer or agent work; independent of a particular agent product.

## Initialize

```sh
node scripts/init-docs.mjs ../my-project --profile multi-agent
```

Preview is the default; --write creates without overwriting. Selected topics are defined by the [catalog](../profiles.json) and [shared guide](../README.md), not a second manual list.

## Verification focus

Use established task coordination and workspace isolation. Markdown is not an atomic claim or lock. Keep evidence separate and validate integration before updating shared SESSION.

Reuse existing contracts, tasks, and checks. Empty sample documents do not establish product capability.
