---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Defect, failed check, or unexpected behavior
must_read_with: []
---

# Evidence-based debugging

1. Establish the source of expected behavior and record actual input, behavior, and environment.
2. Reproduce where practical; for intermittent failures add bounded observations and narrow conditions.
3. Trace the actual call path and formulate a testable hypothesis. Change one meaningful variable per experiment where possible.
4. Fix the cause, verify the original problem and related regressions, and retain a useful automated case when practical.

Check existing fixes, dirty changes, flags, and environment changes. Do not hide upstream defects behind fallbacks or remove valid assertions to get green results.

## Change the investigation when evidence stops improving

Stop identical retries that add no information. Summarize ruled-out hypotheses and choose a smaller reproduction, primary documentation, or a targeted observation. Do not send secrets or private code in searches.

Do not fix the number of attempts regardless of evidence. Continue when an experiment distinguishes hypotheses; report the concrete prerequisite when missing environment, permission, or a decision blocks progress.

Log only bounded, relevant signals such as operation ID, revision, duration, queue size, resources, and failure phase. A single signal cannot establish the whole causal chain. Never claim test-first work when tests were added afterward.
