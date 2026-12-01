---
status: Draft
owner: project-owner
---

# Key scenarios and cross-module acceptance

For complex flows, connect architecture, implementation, and acceptance through a few scenarios. Small projects can keep this in their tasks. Reference existing interface and state definitions instead of adding another field source or progress ledger.

Trace the user goal and input through the actual entry, processing, output, storage, and external effects. Identify authoritative state and writers, consumers, and unimplemented or unverified steps. Multiple entries may share business logic; explain intentional contract differences.

| Preconditions / trigger | Expected module behavior | External effects / data invariants | Consumer observation | Method / evidence / gaps |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Unverified |

Choose relevant normal, rejection, and recovery cases: lost receipts after success, duplicate or delayed requests, partial batches, stale / missing / unsupported data, older clients, restart, cancellation, interrupted writes, conflicting revisions, slow dependencies, exhausted resources, and queue limits.

Define effect ownership, confirmation stages, retry safety, and stale-work handling. Capacity or timing limits need a basis and measurement rather than example constants.

Restoring a backup, rolling back code, and undoing external actions differ. State recoverable boundaries and required reconciliation. Validate real production paths at the appropriate level; independently passing modules do not prove a complete scenario.
