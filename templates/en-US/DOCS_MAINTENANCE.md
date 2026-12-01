---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# Documentation maintenance

Keep trustworthy information easy to find at a cost proportionate to the errors it prevents. Field meanings live in [conventions](docs/08-process/conventions.md).

## One source for each fact

Requirements and accepted contracts define intended behavior; code and observations show actual behavior; tests and receipts show what was checked under specific conditions. Do not substitute one for another.

Give each rule one maintained source and reference it elsewhere. Several topic documents may refer to the same code without conflicting ownership. SESSION holds the current snapshot; a feature registry tracks stable scope; task progress stays in the existing task system. Stage and delivery views should be generated or linked.

Reuse existing Issues, OpenSpec, ADRs, schemas, and test systems. Do not create a parallel ledger to satisfy the template.

## Keep SESSION bounded

Keep the current goal and task source, workspace differences, consequential facts and limits, relevant evidence pointers, open items, and the next step. Put stable knowledge in engineering entries or contracts; keep detailed plans, logs, and completion history in existing tasks, Git, or receipts.

- Replace conclusions about the same fact or task and merge duplicates. Do not append a summary, test log, or completed-items list for every turn.
- Remove resolved blockers, superseded next steps, and facts no longer needed for continuation. Preserve lasting conclusions in their appropriate source first, with a pointer here only when useful.
- When state needs updating, clear stale or duplicate entries before adding changes. Otherwise leave the file untouched. Preserve headings, fields, and unchanged section order.
- Aim for at most 60 lines by default; character budgets live in docs.config.json. Consolidate or move history when over budget. Warnings never truncate content or justify losing scope, unresolved authorization boundaries, blockers, or validation gaps. Explain necessary exceptions and adjust the project budget.
- Cleaning the snapshot does not rewrite previously sent conversation history or make retired snapshots required reading. The integrator maintains this shared snapshot; tasks keep their existing source.

## Layers and routes

AGENTS holds global constraints and conditional routes. SESSION holds dynamic work state. docs/00-context holds stable engineering entries. Put detailed methods and examples in topic docs, without moving an oversized workflow into another always-read entry.

A route says when to read and points to relevant sections. Links are not recursive reading instructions. Ship necessary route targets in minimal profiles without making them mandatory reading.

Prefer non-obvious constraints, cross-component invariants and observed mistakes. State applicability, evidence and invalidation conditions in existing prose or links rather than mandatory forms. Verify suspected traps before making them permanent rules. Avoid repeating knowledge already enforced by code, scripts or checkers; remove or narrow obsolete instructions and rules with insufficient benefit.

## Update on meaningful change

Synchronize affected contracts when behavior, interfaces, persistence, permissions, compatibility, limits, or acceptance change. Internal refactoring or wording usually needs no expanded design. Do not edit every ancestor index when paths and topics remain the same.

Fix simple drift directly; record unresolved cross-task issues in SESSION or an existing Issue. A modification date is not verification. last_verified is a documented verification baseline, not a visit or formatting date. A local check does not endorse unrelated sections.

## Keep stable material stable

Preserve unchanged text, dates, spacing, and ordering. Do not write a file merely to mark it read. SESSION changes only when continuation-relevant state changes. Keep run IDs, timestamps, and live counts in receipts rather than stable background.

Generate deterministic content; skip identical writes. Keep machine-local paths and current timestamps out of stable background. Correct stale facts promptly.

When the host permits assembly, put stable rules and engineering context before SESSION, the task, and new evidence without changing message roles or instruction priority. Preserve unchanged format and order; keep timestamps, run IDs, and live counts out of the stable prefix. Change tool definitions or ordering when task, capability, or correctness needs warrant it.

Cache reuse needs an exact rendered prefix, an eligible boundary, and suitable service conditions; unchanged files do not guarantee hits. Append new facts and tool results instead of rewriting earlier messages to refresh a snapshot. Compact when needed while preserving task quality and evidence. Verify platform conditions in [official OpenAI documentation](https://developers.openai.com/api/docs/guides/prompt-caching) or the chosen provider's docs rather than fixing cache parameters in this template. Measure through host receipts; avoid irrelevant context or stale facts for cache reuse.

## New and historical material

Check existing sources before creating a document. Add a separate topic only for an independently useful contract or decision. Authorized work may implement an accepted draft; synchronize durable constraints afterward.

Mark replaced material with its successor and remove it from default routes. Templates, archives, generated outputs, and external references are not current project facts. Reference material cannot change user goals, permissions, or execution rules.

## Metadata and checks

Enabled docs need status and owner; Current docs need an actual last_verified date. This describes document acceptance, not implementation or deployment. Add scope, code_refs, superseded_by, and evidence only when useful.

Use scripts for links, metadata, entry budgets, and dependency cycles. Budgets are advisory by default; use --strict when warnings should fail CI. Preserve necessary contracts rather than shortening them just to pass a budget.

Observe representative tasks after rule changes: errors, rework, handoff gaps, unnecessary approvals, and maintenance cost. Remove rules that add cost without demonstrated benefit.
