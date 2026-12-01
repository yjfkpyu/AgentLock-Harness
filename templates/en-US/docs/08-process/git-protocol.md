---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Committing, merging, or handing off changes
must_read_with: []
---

# Git and change ownership

Use the project's workflow and valid authorization. Work authorization does not automatically include commit, push, merge, or release. Do not ask again when authorization is already clear.

Inspect relevant diffs before editing. Preserve existing work and stage only the intended task content. A shared dirty workspace need not be cleaned.

Do not reset, delete, or relocate unknown changes to obtain a clean state. Isolate work through established workspace procedures when appropriate.

Commits should describe behavior and validation around a clear goal. Check the integrated result after merging and run necessary integration checks.

A commit hash alone does not identify dirty-workspace inputs; retain relevant differences or fingerprints when needed. A successful commit does not prove build, release, or runtime acceptance.
