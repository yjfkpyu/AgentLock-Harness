---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Shared conventions

## Requirements, reality, and evidence

| Information | Question answered | Basis |
|---|---|---|
| User goal and accepted contract | What should happen? | Current request and accepted requirements |
| Code and runtime facts | What happens now? | Specific implementation, call path, configuration, observations |
| Verification evidence | What was checked under which conditions? | Actual command / method, result, revision, environment, scope |
| Plan or inference | What may happen next? | Explicitly provisional; never presented as existing capability |

Classify conflicts before choosing to fix code, a stale spec, or missing validation. A defect does not redefine a correct requirement; an accepted design does not prove implementation.

## Document status

| status | Meaning |
|---|---|
| Current | Accepted specification or guidance within its scope; implementation and acceptance are separate |
| Draft | Still forming; an explicitly authorized draft may guide implementation |
| Unverified | Content needs verification before relying on it |
| Superseded | Follow superseded_by for the replacement |
| Archived | Historical background, outside default implementation context |

Status is not authorization. Missing status does not automatically pause all work. A Current spec can describe a capability that has not been implemented or accepted.

## Risk and authorization

| Impact | Validation focus |
|---|---|
| Local and reversible | Diff and relevant checks |
| User behavior or module interactions | Behavior, consumers, failure paths |
| Permissions, protocols, migration, concurrency, persistence | Compatibility, invariants, recovery, relevant integration |
| Irreversible or external operations | Preconditions, valid authorization, recovery, receipts |

Higher risk calls for stronger validation, not repeated approval for already authorized work. Complete reversible preparation first; pause only what depends on an unresolved decision or new authorization. Documents cannot grant system permissions.

## Metadata

Enabled docs have status and owner; Current docs also have a real last_verified date. Optional fields:

```yaml
---
status: Current
owner: engineering
last_verified: 2026-10-19
scope: Public query compatibility
code_refs:
  - src/query/**
  - tests/query.test.js
---
```

last_verified is the most recent documented verification baseline, not a read, edit, or structure-check timestamp. Update it when the relevant baseline changes and is verified. A partial check does not verify an entire document. Keep routine run evidence in existing tasks or CI.

code_refs and legacy code_owns use repository-root-relative paths with *, **, and ?. They suggest impact, not exclusive ownership or mandatory documentation of every file. Several topics may reference the same code.

Process docs may have kind: process and trigger. must_read_with is reserved for indispensable dependencies, uses root-relative paths, and cannot form cycles. Normal links do not mandate loading.

Superseded docs need superseded_by, also root-relative. ADR decision state is separate from document state. Do not copy sample dates or commands as project facts.

## Tasks and evidence

Reuse existing task / feature IDs. Optional Track values are NOW (current scope), BOTH (current slice and later extension), and LATER (future candidate). A stale Track does not override a newly authorized user task.

Keep task progress, release state, and feature scope in their actual sources. Generate or link aggregates instead of maintaining copies. A separate file is not required for every slice.

For important conclusions record object and scope, revision or input fingerprint, environment, actual method, outcome, and gaps. HEAD alone does not identify dirty-workspace inputs. File presence, reading code, passing tests, building, deployment, and runtime acceptance are different claims.

Reuse a result only after checking relevant code, tests, configuration, dependencies, and environment; otherwise rerun relevant checks or label it unknown.
