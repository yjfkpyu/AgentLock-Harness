---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Handoff, context compaction, or a new executor
must_read_with: []
---

# Session handoff and recovery

## Leave a useful state

When handoff state changes, follow [maintenance](../../DOCS_MAINTENANCE.md): replace old conclusions and remove resolved items while retaining the goal, workspace differences, necessary evidence, and open items. The default 60-line budget prompts cleanup; plans and history stay in their source. Without state changes leave the file untouched.

Say when code changed after a check. Component completion is not consumer completion. Record build, deployment, and acceptance separately. If evidence is temporary, retain a reproducible method and necessary summary.

Updating the local snapshot affects later reads, not previously sent messages or tool results. Add new facts to the conversation and compact when actual context needs warrant it.

## Resume against current reality

1. Read the current user request and relevant basic entries.
2. Check actual workspace, branch, commit, and diffs; preserve prior work.
3. Recheck task-dependent implementation and evidence. Correct the snapshot when paths, configuration, or environment changed.
4. Continue toward the next verifiable result without adopting unrelated queues or expired authorization.

The integrator maintains shared SESSION. Task systems handle atomic claims and locks; Markdown displays state only. A small query need not update SESSION, and read-only analysis does not authorize rewriting project facts.
