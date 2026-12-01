---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Locating existing capability or preparing a code change
must_read_with: []
---

# Ground changes in active code

1. Check the task, workspace, and relevant diffs, including uncommitted implementation.
2. Search symbols, aliases, interfaces, and similar modules to find the active entry and registration.
3. Read implementation and consumers; check flags, dependency injection, builds, and generation sources.
4. Inspect related tests and failure evidence; reproduce where useful.
5. Choose reuse, extension, repair, or addition. For contracts inspect consumers and recovery.

Scale investigation to risk; a small change needs no report for every step. Do not stop merely because two documents were read.

## A search miss is not absence

Check terminology, scope, ignored paths, registration, and generated code when relevant. If still unknown, say not located and identify the next check. Do not read every archive or dependency by default.

Before creating a parallel implementation, explain the existing capability, the gap, and why its current boundary cannot accommodate the change. Convenience alone is not a reason to rebuild architecture.

## Facts and limits

Point observations to a revision, code location, or runtime result. State the basis and falsifying check for an inference. Explain missing evidence and its impact.

Existing patterns are reuse candidates, not exemptions from defect review. Existing tests may also be incomplete; compare them against the goal and accepted contract.

Distinguish declaration, registration, executable implementation, validation, and deployment. Current status, recent modification, and a valid path are clues; confirm the entry is included and used in the relevant configuration.
