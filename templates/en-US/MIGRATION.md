---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# Adopting AgentLock in an existing project

Preserve confirmed facts and existing task systems. Do not overwrite AGENTS, SESSION, or contracts with templates. Initial creation stops before writing if an output already exists.

## Gradual migration

1. Inventory entries, task sources, and accepted contracts. Identify duplicate state without deleting useful history in bulk.
2. Keep project rules in AGENTS and real code / command routes in docs/00-context; verify them against active implementation.
3. Reduce SESSION to continuation-relevant state. Preserve history in Git or existing records and do not invent fresh verification dates.
4. Separate technical risk from authorization. Remove unconditional approval loops, fixed conversation counts, and recursive reading requirements.
5. Maintain scope, task progress, and evidence in their actual sources. Generate or link aggregate views rather than maintaining several tables.
6. Configure scan roots, required files, exclusions, and budgets. Resolve actual errors before relaxing a rule that does apply.
7. Evaluate a small fix, a cross-module change, and a fresh-session handoff.

## Compatibility

Old code_owns remains supported; new docs prefer code_refs. Both use repository-root-relative paths. Convert old document-relative mappings explicitly, after checking their targets.

Current means the document is accepted within its scope. It does not mean the feature is implemented, deployed, or accepted. An authorized draft can guide implementation.

Old workflow contracts and task formats can remain. kind: task is opt-in and enables specific heading checks. Current project docs with placeholders or invalid dates fail; Draft templates warn instead. Do not mark everything Current just to pass.

Back up existing entries before hand-editing them; compare sections rather than running the initializer over an established tree. Retire old root-wide validators only after confirming the replacement scans the intended documents. Archive exclusions should be explicit in docs.config.json.

## Incremental maintenance

Projects with `.agentlock.json` can use the same-locale template library:

```sh
node scripts/init-docs.mjs /path/to/project --update --profile web-saas --json
node scripts/init-docs.mjs /path/to/project --update --profile web-saas --write --json
```

Inspect additions, preservation and conflicts in changes first. Update adds missing topics and refreshes unmodified tools. It never replaces project documents, config or SESSION, deletes files, adopts unknown ownership, or rewrites your index. Route added topics only when needed.

For untracked projects, generate a candidate in an isolated empty directory and merge differences into existing sources. Do not copy a manifest to claim existing files or replace authored content for an upgrade. Resolve local tool customizations intentionally. A manifest is neither authorization nor a concurrency lock; see the [tool guide](scripts/README.md) for commands and failure receipts.

## Assess the result

Hold task input, code baseline, model, and environment as constant as practical. Compare errors, rework, handoff omissions, time, extra confirmations, and documentation changes. Small trials are engineering signals, not proof of a universal improvement.
