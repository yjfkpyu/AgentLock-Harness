---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Web applications and services

Web applications, services, and SaaS. Define actual requests, identity, permissions, and data boundaries without assuming microservices or tenancy.

## Initialize

```sh
node scripts/init-docs.mjs ../my-project --profile web-saas
```

Preview is the default; --write creates without overwriting. Selected topics are defined by the [catalog](../profiles.json) and [shared guide](../README.md), not a second manual list.

## Verification focus

Trace routes, frontend consumers, and storage access. Add deployment or interaction topics only when relevant.

Reuse existing contracts, tasks, and checks. Empty sample documents do not establish product capability.
