---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Background reading or repeated context is growing
must_read_with: []
---

# Context loading

Use AGENTS for global constraints; SESSION and docs/00-context for current work and engineering routes; topic sections, code, and tests for a specific question. Reuse information already supplied and unchanged.

Follow the relevant route, not every link or dependency chain. An index is not a reading checklist. Low-frequency intake is conditional and should stop loading once its gap is resolved.

Confirm the goal and workspace, then inspect implementation, consumers, tests, and constraints. Expand into other modules or background only for a concrete unknown. Stop when the current decision has sufficient evidence.

Entry budgets in docs.config.json limit navigation growth, not necessary investigation. Character counts are reproducible size indicators, not token estimates. Budgets warn by default; --strict can make warnings fail automation.

Search scoped paths and relevant log sections. State the scope of a negative result; check ignored or generated sources only when relevant. Summaries retain paths, revisions, and limits.

## Stable context and current facts

See [maintenance](../../DOCS_MAINTENANCE.md) for file and snapshot updates. Caching concerns the actual model input; a file's modification time is not a request change.

- When assembly is controllable, put stable rules and relevant engineering context before SESSION, the task, and new evidence within message-role and instruction boundaries. Preserve existing message order. Tool-read order is not necessarily final request order.
- Matching applies to the rendered prefix. Content after its first change cannot reuse the old prefix; earlier stable content still needs an eligible cached boundary. Check tool definitions, ordering, and compatible request settings too. Configure boundaries when the host supports them; static-first ordering alone does not guarantee reuse.
- Replace old conclusions in the local snapshot while preserving previously sent messages and tool results. Add new facts in later messages. Compact when context capacity, quality, and total cost warrant it, even though the prefix changes.
- Reuse supplied content only while relevant inputs still match. Recheck affected sources after branch changes, concurrent edits, or configuration changes. Avoid reinjecting whole unchanged documents while keeping facts current.

Check [OpenAI caching guidance](https://developers.openai.com/api/docs/guides/prompt-caching) and, where supported, [cache diagnostics](https://developers.openai.com/api/docs/guides/prompt-caching/diagnostics) for actual prefix, model, tool, and setting differences. Other providers need their own official guidance; this template fixes no model parameters, cache keys, or retention periods.

Measure actual cached usage, total input cost, latency, and task quality. Without host receipts mark caching unmeasured; file size or dates cannot establish hit rates. Do not add irrelevant material to reach a cacheable length.

Missing environments or dependencies cannot be replaced with more background reading. State the gap and continue independent work.
