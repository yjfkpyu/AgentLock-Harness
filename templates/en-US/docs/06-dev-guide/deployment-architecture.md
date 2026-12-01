---
status: Draft
owner: project-owner
---

# Delivery and runtime environments

Applies to service deployment, app distribution, package release, offline installation, or firmware delivery. List actual environments only.

| Target / environment | Build / delivery entry | Version / configuration source | Preconditions | Health / acceptance |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Unchecked |

Reuse established scripts and build systems. Keep secrets out of docs and non-sensitive configuration in its actual source.

Record source, artifact, release / deployment, and runtime acceptance separately with versions and receipts. A timeout is unknown until reconciled against the target; avoid duplicate effects.

State recovery and data compatibility. Local tests and a build do not establish deployment acceptance. For mixed versions record supported provider / consumer / data combinations and migration order.

Check relevant inputs, toolchain, and integrity before reusing an artifact. Retransmission need not create a new version. After restoration inspect sessions, pending commands, retries, and external state; a restored backup does not undo prior external actions or authorize blind replay.
