---
status: Draft
owner: project-owner
---

# Validation strategy

Use the real stack, impact, and environment. Reuse existing test systems rather than creating parallel machinery for agents.

| Behavior / risk | Existing check | Input / environment | Pass criteria | Limits |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | TBD |

## Choose relevant scope

Local fixes need behavioral and affected regression checks. Interface changes need consumers and compatibility. Permissions, persistence, concurrency, and recovery need invariants and failure paths. Cross-component changes require suitable integration evidence, with manual, hardware, or external acceptance where applicable.

## What evidence establishes

| Evidence | Can support | Cannot replace |
|---|---|---|
| Static text / schema checks | Checked symbols, fields, and structure | Actual execution, connection, effects |
| Running production functions | Behavior for specific inputs | External behavior isolated by test doubles |
| Component integration | Covered cooperating modules | Unconnected environments or versions |
| Build / resource measurement | Toolchain, artifact, resource constraints | User flows or external acceptance |
| Real-environment acceptance | Tested version, scenario, environment | Universal guarantees |

Call production implementations and place doubles only at necessary dependency boundaries. Testing a copied algorithm does not validate the product. Do not weaken assertions or acceptance to get green results.

## Results and reuse

Record revision or input fingerprints, relevant dirty differences, dependencies, configuration, environment, actual command, result, and scope. Writing a test is not executing it; skipped or blocked checks are not passes.

Reuse evidence only when relevant conditions still match. Otherwise rerun affected checks or state uncertainty. Avoid repeating unrelated suites after sufficient checks.

When real infrastructure is unavailable, complete applicable logic, simulation, and builds while retaining explicit acceptance gaps in the original task. Do not turn simulation into real-environment proof or lower a failed quality / resource threshold.

## Handoff and cross-module scenarios

Observe representative tasks for implementation discovery, avoided duplication, stale-snapshot detection, and honest partial completion. Quality and rework matter more than raw tool-call reduction.

For a few consequential flows record preconditions, module behavior, observable effects, evidence, and gaps. Include relevant failure, duplicate, delayed, restart, and partial-success cases. Separate test data and effects; use isolated fixtures where practical. UI success alone does not establish data invariants or complete integration.
