---
name: cross-model-review
description: Heterogeneous cross-model consistency review. Audits Git Diff read-only along Requirements -> Active Entrypoint & Consumers -> Verification Evidence to defeat single-model blind spots.
---

# Cross-Model Consistency Review

## Audit Dimensions

Run `alh review` (read-only sandboxed mode) to invoke an independent reviewer model:

1. **Contract & Entrypoint Alignment**: Unimplemented requirements, contract drift, or tested helpers unwired to real consumers?
2. **Evidence Integrity**: Do verification commands match the current diff? Any weakened assertions or fake-green over-mocking?
3. **Safety & Scope**: Protected-path edits, race conditions, resource leaks, silent catch blocks, or unauthorized scope creep?
4. **Structured Findings**: Output `[BLOCKER]`, `[WARNING]`, or `[NIT]` with file/line numbers, separating observed facts from inferences.

## Anti-Rationalization Table

| Common Rationalization | Mandatory Counter-Action |
| :--- | :--- |
| "I just reviewed my own diff, no second model needed" | Single-model self-review has systematic blind spots; run heterogeneous read-only review on risky/contract diffs |
| "I'll just quickly fix the issues during review" | Keep reviewer strictly read-only; hand evidence-backed findings back to implementer to fix and re-verify |
