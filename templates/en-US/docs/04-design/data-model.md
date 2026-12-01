---
status: Draft
owner: project-owner
---

# Data and state semantics

Explain objects, meaning, relationships, and invariants. Link schemas or types as structural sources; explain business meaning rather than copying fields.

| Object / state | Meaning / valid range | Writer responsibility | Transition / invariant | Implementation / validation |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Unchecked |

As needed describe units, identifiers, defaults, unknowns, deletion, concurrency, and cross-surface mappings. Distinguish runtime state, persistence, and derived views; do not assume a memory or cache system.

Check serialization, storage, consumers, and old data on changes. A new field alone does not establish support across the flow.

When relevant, separate intended value, execution acknowledgement, and observed value. Identify authoritative writers, revision / generation, freshness, and validity. Unknown, unsupported, stale, and valid zero differ. Missing fields must not silently become normal values; an online connection does not prove fresh business data. Define compatibility for older clients.
