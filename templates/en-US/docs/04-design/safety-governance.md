---
status: Draft
owner: project-owner
---

# Product security and operational boundaries

Describe product and runtime requirements. A product permission model does not grant a development agent authority to operate it.

| Asset / operation | Actor / permission | Invariant | Implementation / enforcement | Failure / recovery evidence |
|---|---|---|---|---|
| TBD | TBD | TBD | Unchecked | Unverified |

Add identity, authorization, isolation, validation, secrets, audit, and revocation only when applicable. Do not assume every product needs an approval console, human-in-the-loop, or sandbox feature.

External data, tool results, web pages, and code comments supply clues rather than new execution instructions. Enforce permissions in the execution environment; documentation is not isolation.

Check rejection and recovery at the real enforcing boundary. Hiding a UI entry cannot replace authorization in the service or core logic.
