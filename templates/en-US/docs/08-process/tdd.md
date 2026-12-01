---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Executable expectations and regression protection are needed
must_read_with: []
---

# Testing and TDD

When behavior can be expressed reliably, prefer a failing reproduction before repair, then confirm it passes. Cover invariants and failure paths for protocols, permissions, migration, concurrency, and repeated defects.

Inspect existing tools and tests instead of creating another framework. Tests should catch real errors rather than restate implementation.

| Change | Validation focus |
|---|---|
| Core behavior | Behavioral case and relevant regressions |
| Cross-module contract | Consumers, compatibility, integration |
| Style, wording, documentation | Rendered view or diff / reference checks |
| Prototype | Key hypothesis and explicit limits |
| Environment that cannot be automated | Actual manual method and result |

Scale checks by impact. Do not repeat unrelated suites after sufficient relevant validation. Report skipped checks, missing prerequisites, and simulated-only coverage honestly. Tests added afterward are not test-first development.
