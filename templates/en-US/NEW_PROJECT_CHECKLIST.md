---
status: Current
owner: docs-template
last_verified: 2026-10-19
---

# Initialization and first verification

## 1. Choose a small starting scope

Start with minimal or the nearest [profile](profiles/README.md). Initialization previews by default; --write creates files without replacing existing ones. For existing repositories use the [migration guide](MIGRATION.md).

Do not fill the entire vision, architecture, and process library first. Reuse project documentation and task systems.

## 2. Establish necessary background and code facts

Use [project intake](docs/08-process/project-intake.md) only when missing background affects direction. Reuse clear prior answers.

- Check workspace, branch, existing changes, and build configuration.
- Trace one real user or business entry through implementation and output, including registration, consumers, and tests.
- Identify reuse opportunities and misleading legacy paths.
- Run a relevant check, or record the missing environment without claiming a pass.
- With no code, say there is no implementation; templates do not establish capabilities.

## 3. Fill the basic entries

- AGENTS: purpose, users / scenarios, constraints, and stable work principles; link existing background.
- docs/00-context: actual entries, capabilities, commands, and conditions.
- SESSION: workspace, current scope, acceptance, verified facts, open items, and next action; link the existing task source.
- docs/README: enabled topics and existing contract / task sources only.

Verify before marking content Current and recording its actual verification date. Keep documentation status separate from implementation, deployment, and acceptance. Distinguish user requirements, observed facts, and provisional assumptions. Save concise conclusions rather than full interviews or duplicate status tables.

## 4. Add topics only when needed

Use topic specs for cross-module contracts, ADRs for important tradeoffs, and a feature registry only for lasting scope management. An existing Issue or plan may already express goal, boundaries, and validation.

## 5. Exercise a fresh handoff

```sh
node scripts/validate-docs.mjs . --mode project
```

Have a fresh session locate the current task, active implementation, tests, and evidence gaps from the basic entries. Check whether it mistakes plans for facts, duplicates existing code, or starts unrelated history. See the intake guide for missing-background scenarios.

Structure validation does not prove handoff behavior or application acceptance. Maintain actual changes rather than periodically refilling the entire template.
