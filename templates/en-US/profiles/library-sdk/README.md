---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Libraries and SDKs

Libraries, SDKs, and plugins. Define public exports, compatibility promises, errors, and version policy.

## Initialize

```sh
node scripts/init-docs.mjs ../my-project --profile library-sdk
```

Preview is the default; --write creates without overwriting. Selected topics are defined by the [catalog](../profiles.json) and [shared guide](../README.md), not a second manual list.

## Verification focus

Trace exports and consumers so an internal implementation does not masquerade as a usable public feature. Check distribution and compatibility.

Reuse existing contracts, tasks, and checks. Empty sample documents do not establish product capability.
