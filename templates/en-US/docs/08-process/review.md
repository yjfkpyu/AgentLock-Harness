---
status: Current
owner: docs-template
last_verified: 2026-10-20
kind: process
trigger: Behavior, contracts, or important risk need review
must_read_with: []
---

# Review and completion

Check that the change solves the original problem, reuses suitable capability, and is reachable from the active entry. Inspect relevant consumers, old data, and failure paths.

- Do commands, results, input versions, and scope support the claim?
- Are the user's and other executors' changes protected?
- Are affected contracts and handoff facts synchronized?
- Are unimplemented, unverified, and undeployed parts explicit?
- Were acceptance, assertions, or error handling weakened just to pass?

## On-demand consistency check

For behavior or contract changes, cross-module integration, or conflicting evidence, trace this task's requirements → active implementation and consumers → acceptance and receipts. Reference existing Issues, OpenSpec, Spec Kit, ADRs and tests directly. Do not duplicate queues, load unrelated topics or automatically make another model call.

Look for requirements without implementation, contract deviations, missing acceptance, and evidence for old revisions or internal functions only. Report a few findings with issue/impact, requirement source, code or receipt location, observation versus inference, and remaining checks. State uncertainty when evidence is insufficient.

Resolve whether a conflict is a requirement change, implementation defect or stale documentation before fixing its source. The review itself is read-only and does not accept contracts or promote completion; follow-up changes use the current authorization. Close behavior changes by synchronizing accepted changes and evidence into the original contract. Internal edits need no separate change-document suite.

Use independent review by authorized executors when risk, complexity, or project rules warrant it. Do not claim a review that did not occur. Ordinary documentation changes do not automatically start multiple agents.

Report completed behavior, relevant checks, and real limits. Finish after necessary checks rather than expanding into another repository-wide audit or historical queue.
