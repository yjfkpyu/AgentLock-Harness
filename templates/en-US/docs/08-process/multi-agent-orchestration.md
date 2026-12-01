---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: The user or project explicitly enables parallel executors
must_read_with: []
---

# Parallel collaboration

Use when work is independently parallelizable and authorized. Document presence alone does not enable subagents.

## Isolation and ownership

- Use an atomic task claim mechanism when coordination requires claims; Markdown status and Git branches are not locks.
- Record task ID, executor, baseline, workspace, write scope, and evidence.
- Prefer isolated workspaces. In shared trees designate one writer or an integration order.
- State interface dependencies and integration order; non-overlapping files do not guarantee independence.

## Integration

Executors provide actual changes, validation scope, and limits. The integrator checks the latest baseline, resolves interfaces, and validates the combined result.

Each task maintains its own state; the integrator maintains shared SESSION. Protect existing work before resolving conflicts; dates do not decide correctness.

Release or transfer claims through the coordinator on failure. Query uncertain external results to prevent duplicate deployments or business effects.
