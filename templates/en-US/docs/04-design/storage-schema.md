---
status: Draft
owner: project-owner
---

# Persistence and migration

Link actual schemas, migrations, and read / write entries. Omit when there is no persistence.

| Data | Authoritative storage / definition | Consistency / retention | Writer / reader | Validation |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Unchecked |

Describe actual transactions, concurrency, idempotency, indexing, cache invalidation, and interruption recovery. State missing guarantees rather than inferring them from an architecture picture.

For migration record old-version compatibility, integrity checks, backup, and recovery conditions. Writing a migration, previewing it, and executing it are separate results. External operations require valid authorization and receipts.

Code rollback does not guarantee data rollback. Establish irreversible boundaries and relevant checks before execution.
