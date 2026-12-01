# Documentation templates for agent-assisted development

AgentLock helps a coding agent locate active implementation, separate requirements from evidence, and resume work without treating old plans as current facts. It supports applications, services, CLI tools, libraries, data systems, desktop software, firmware, and mixed projects.

## Start small

Node.js 18 or newer; no third-party dependencies:

```sh
node scripts/init-docs.mjs ../my-project --profile minimal
node scripts/init-docs.mjs ../my-project --profile minimal --write
node ../my-project/scripts/validate-docs.mjs ../my-project --mode project
```

Initial creation previews first and checks every destination before writing. Existing files are never overwritten. Follow the [initialization checklist](NEW_PROJECT_CHECKLIST.md); for an existing repository use [migration](MIGRATION.md).

The minimal profile contains six core Markdown documents and one conditional intake guide, plus tooling. It does not copy the full process and design library. Unfilled entries are Draft and checks report that they still need verification.

## Load by the question

| Layer | Responsibility |
|---|---|
| AGENTS | Stable constraints and conditional routes |
| SESSION, docs/00-context | Current work snapshot and stable engineering entries |
| Topic docs, code, tests | Relevant contracts, methods, and evidence |

Reuse already supplied, unchanged information. Links and file presence do not imply mandatory reading. Stop expanding background when the task has sufficient evidence. Character budgets help navigation; they are not model-token estimates.

Choose optional topics through [profiles](profiles/README.md) and the [index](docs/README.md). Using an agent to build software does not require the product to implement agents, MCP, A2A, or skills. Reuse existing task and contract sources.

## Tools

```sh
node scripts/validate-docs.mjs . --mode template
node scripts/doc-map.mjs . --changed src/example.js
node scripts/doc-find.mjs . --topic API --changed src/example.js
```

Tracked projects can preview additions with `init-docs.mjs <target> --update --profile <name>` and apply with `--write`, preserving project documents and snapshots. See [tool documentation](scripts/README.md). Structure checks do not establish semantic correctness. Mapping only suggests impact; a test result is evidence for its actual revision, environment, and scope.

Evaluate task correctness, rework, handoff quality, and maintenance cost rather than document count or mandatory rituals.
