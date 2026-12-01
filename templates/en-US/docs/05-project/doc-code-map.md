---
status: Draft
owner: project-owner
---

# Code-to-document impact hints

Declare repository-root-relative paths or globs in code_refs; legacy code_owns uses the same semantics. These fields suggest impact rather than exclusive ownership.

```sh
node scripts/doc-map.mjs . --changed src/query/service.js
node scripts/doc-map.mjs . --json
```

Scan enabled documents only. Support *, **, and ?. Do not execute doc commands or maintain a second hand-written mapping table.

Several API, security, and storage topics can refer to one file. No match means no mapping hint, not proof that documentation is unaffected. Path checks cannot establish behavioral agreement.
