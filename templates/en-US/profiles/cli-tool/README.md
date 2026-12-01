---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Command-line tools

CLI tools, offline scripts, and developer tooling. Define commands, options, exit codes, I/O, and configuration precedence.

## Initialize

```sh
node scripts/init-docs.mjs ../my-project --profile cli-tool
```

Preview is the default; --write creates without overwriting. Selected topics are defined by the [catalog](../profiles.json) and [shared guide](../README.md), not a second manual list.

## Verification focus

Trace real command registration. Check invalid input, compatibility, and the distributed runtime.

Reuse existing contracts, tasks, and checks. Empty sample documents do not establish product capability.
