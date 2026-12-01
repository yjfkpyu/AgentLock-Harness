---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Goal, boundaries, acceptance, or handoff carrier is missing
must_read_with: []
---

# Lightweight task record

Reuse an existing Issue, OpenSpec, plan, or clear user request. A small task may be recorded in the conversation. Expected paths can evolve; explicit prohibitions and authorization remain binding.

## Optional template

```md
---
status: Draft
owner: engineering
kind: task
---

# Task name

## Goal
Problem, expected behavior, and task source.

## Allowed Changes
Reusable capability and important constraints; separate likely paths from explicit prohibitions.

## Required Validation
Acceptance, methods, prerequisites, and limits.

## Progress
Diff and evidence pointers.

## Open Items
Missing decisions and next check, or none.

## Provisional Assumptions
When needed: chosen value, basis, scope, consequence if wrong, review trigger, and configuration location.
```

kind: task enables these heading checks. Existing formats need no conversion. Draft does not prohibit authorized work. Close the task in its actual source; update durable contracts and keep only necessary pointers in SESSION.

Explicit reversible assumptions may support progress when they do not alter consequential external contracts. Establish authority and consequences before uncertain permissions, data loss, or irreversible effects. A configurable value is not automatically a reasonable default. Review temporary assumptions when their trigger arrives.
