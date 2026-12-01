---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Automation products

Software operations, workflows, browser / desktop automation, and local executors.

## Initialize

```sh
node scripts/init-docs.mjs ../my-project --profile software-automation
```

Preview is the default; --write creates without overwriting. Selected topics are defined by the [catalog](../profiles.json) and [shared guide](../README.md), not a second manual list.

## Verification focus

Trace preconditions, feedback, failure recovery, idempotency, and undo boundaries. Reconcile uncertain effects before retrying; distinguish simulation from external completion.

Reuse existing contracts, tasks, and checks. Empty sample documents do not establish product capability.
