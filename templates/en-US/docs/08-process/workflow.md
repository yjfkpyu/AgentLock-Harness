---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Complex interdependent engineering work
must_read_with: []
---

# Complex-task workflow

Combine activities as needed rather than requiring every task to pass each stage:

1. Establish the goal, active implementation, and consequential unknowns.
2. Investigate high uncertainty through small experiments.
3. Identify affected contracts, invariants, and acceptance.
4. Record verifiable outcomes and dependencies in the task source.
5. Implement, validate, and review compatibility and failure paths.
6. Synchronize affected contracts and necessary handoff state.

Investigation may return to design; failed checks may revise hypotheses. Give prototypes explicit scope and exit conditions rather than presenting them as durable capability.

Reuse existing plans, Issues, or OpenSpec. Create a lightweight task record only when a useful carrier is missing. Slice by outcomes and risk, not conversation counts.
