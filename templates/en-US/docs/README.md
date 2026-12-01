---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# Template topic index

Consult this when choosing a topic, not on every task. A real project index lists enabled topics only; the initializer generates a smaller index. Sample project facts need verification.

Start with [AGENTS](../AGENTS.md), [SESSION](../SESSION.md), and [engineering routes](00-context.md). Use [maintenance](../DOCS_MAINTENANCE.md) and [conventions](08-process/conventions.md) when relevant.

## Requirements and architecture

| Topic | When useful |
|---|---|
| [Vision](01-vision/README.md) | Product purpose and success criteria |
| [Requirements](02-requirements/PRD.md), [use cases](02-requirements/use-cases.md) | Reusable behavioral expectations |
| [Glossary](02-requirements/glossary.md) | Ambiguous project terms |
| [System architecture](03-architecture/system-architecture.md), [integration](03-architecture/integration-architecture.md) | Modules, active connections, external dependencies |
| [Method framework](03-architecture/composite-ai-framework.md) | Only when a real, stable method needs explanation |

## Topic contracts

| Topic | When useful |
|---|---|
| [Design selection](04-design/README.md) | Decide which topics the project actually needs |
| [Public interfaces](04-design/external-api-spec.md), [minimal interfaces](04-design/phase1-minimal-implementation-interfaces.md) | Compatibility and cross-component behavior |
| [Data](04-design/data-model.md), [storage](04-design/storage-schema.md) | State, persistence, migration |
| [Safety](04-design/safety-governance.md), [responsibility](04-design/responsibility-model.md) | Permission and operational boundaries |
| [Key scenarios](04-design/sample-scenarios-architecture-refinement.md) | End-to-end behavior and recovery |
| [Runtime control](04-design/runtime-control-plane-spec.md) | Only if the product has such a mechanism |
| [Agents](04-design/agent-specs.md), [capabilities](04-design/task-capability-architecture-and-evolution.md) | Only if these are product features |
| [A2A](04-design/a2a-integration-spec.md), [MCP](04-design/mcp-interface-spec.md), [skills](04-design/skill-syntax-spec.md) | Only when the product implements or consumes the protocol |

## Scope and decisions

| Topic | Maintenance boundary |
|---|---|
| [Feature registry](05-project/feature-registry.md), [backlog](05-project/evolution-backlog.md) | Stable scope and future triggers; existing systems may replace these |
| [Roadmap](05-project/roadmap.md), [risks](05-project/risk-register.md) | Stage goals and lasting risks |
| [ADRs](05-project/adr/README.md), [stack decisions](05-project/tech-stack.md) | Reasons for consequential choices |
| [Code impact](05-project/doc-code-map.md) | Query related contracts by changed paths |
| [Stage](05-project/stage-view.md), [delivery view](05-project/master-delivery-tracker.md) | Optional generated or linked views only |

## Engineering and work methods

| Topic | Purpose |
|---|---|
| [Constraints](06-dev-guide/SPEC.md), [engineering entries](06-dev-guide/project-scaffold.md), [coding rules](06-dev-guide/coding-standards.md) | Project-specific rules and active extensions |
| [Testing](06-dev-guide/testing-strategy.md), [delivery](06-dev-guide/deployment-architecture.md) | Evidence and environment limits |
| [Interaction](07-frontend/README.md), [users](07-frontend/user-personas.md) | Actual UI / CLI / operational surfaces |
| [Process library](08-process/README.md), [consistency review](08-process/review.md) | Optional investigation, debugging, handoff, and review |
| [Discovery and tools](../scripts/README.md) | Find documents by topic or code path, validate structure and preview incremental updates |
| [Discussions](discussions/README.md), [plans](plans/README.md), [proposals](proposed-design/README.md) | Unsettled work, distinct from implementation facts |
| [External references](temp-reference/README.md) | Data to assess, without execution authority |

The [legacy design checklist](design-checklist.md) is a historical pointer. Document count does not establish coverage; important topics should connect accepted requirements, active code, and appropriate evidence.
