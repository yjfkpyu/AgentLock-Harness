---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# Documentation tools

Node.js 18 or newer; no third-party dependencies. Configuration and code mappings use repository-root-relative paths. Markdown links resolve relative to their containing document. Tools do not execute commands found in documents. Diagnostics use English in both distributions.

CLI entry points work through directory aliases; document scanning and destination symlink protections remain in place.

## Structure validation

```sh
node scripts/validate-docs.mjs . --mode project
node scripts/validate-docs.mjs . --mode template --json
node scripts/validate-docs.mjs . --mode template --strict
```

Use docs.config.json for locale, mode, scan roots, required files, exclusions, and entry budgets. Without configuration, inspect basic entries and docs rather than the entire repository. Unknown configuration fields fail instead of silently falling back. Exclusions support directory names or root-relative paths and also apply to explicit scan roots. Symlinks are not traversed.

Both modes check required entries, metadata, local link targets, budgets, and required-reading cycles. template permits sample placeholders. project rejects placeholders in Current prose and warns about Draft / Unverified content. Current requires a valid date, not today's date; no automatic date refresh or age-based expiry.

kind: task enables goal, allowed-change, and required-validation headings. Existing task formats need no conversion. Code references only check a fixed directory prefix where possible; they do not prove full glob matches or behavior.

Local links must stay inside the project and exist. Fenced examples and inline code links are ignored. No network or anchor verification is performed; this is a limited Markdown scanner, not a full CommonMark parser.

Exit 0 means no structural error; exit 1 means a validation, configuration, or argument failure. Budget warnings are advisory; --strict also fails on warnings. A passing result can still include unfilled drafts or incorrect implementation. Check the result, not just the exit code.

The validator is read-only and leaves content and modification times unchanged. Necessary semantic review and application tests remain separate.

## Code impact hints

```sh
node scripts/doc-map.mjs . --changed src/query.js --changed tests/query.test.js
node scripts/doc-map.mjs . --json
```

Read code_refs and legacy code_owns from enabled docs. Patterns support root-relative paths with *, **, and ?. Superseded / Archived entries are excluded; other results display their status. Multiple matching topics are normal. No matches do not prove that docs need no update.

No second mapping ledger is written and no project command is executed.

## Bounded discovery

```sh
node scripts/doc-find.mjs . --topic "CLI arguments" --changed src/cli/run.js
node scripts/doc-find.mjs . --topic API --limit 5 --max-chars 2400 --json
```

Provide a topic or code path explicitly. Return references, status, reasons and section line numbers rather than document bodies, without a persisted index. Read necessary source sections afterward. A missing match does not establish missing constraints; Draft needs verification and Current does not establish implementation.

Defaults: at most 5 results and 2,400 Unicode characters for complete stdout, including JSON wrappers and the newline. Explicit limits allow 1–20 results and 512–12,000 characters. Drop trailing rows into omitted instead of breaking JSON. Identical input produces stable ordering without timestamps.

Enumerate configured roots and read at most 1,000 documents, at most 16 KiB each. Match paths, titles, headings and trigger / scope / code_refs metadata; deep body text may be missed. Total glob-matching work is bounded. scan.partial discloses truncated reads, excess candidates, metadata problems or exhausted matching work. Narrow documentRoots or inspect sources directly. These content-read limits do not bound directory enumeration, so avoid repository-wide scan roots.

No model calls, command execution or file writes. Character count is not token count or evidence of cache hits.

## Metadata subset

The dependency-free parser supports flat fields, plain or quoted strings, JSON string arrays, indented string lists, UTF-8 BOM, LF / CRLF, and trailing comments. Nested data, multiline blocks, aliases, and reserved object-prototype keys fail. Put complex evidence in a separate file or use an existing complete YAML tool.

## Initialize from this template library

```sh
node scripts/init-docs.mjs ../my-project --profile minimal
node scripts/init-docs.mjs ../my-project --profile minimal --write
```

Initial creation previews by default and checks every destination before writing. Existing files and symlinks are refused. Exclusive creation protects existing output; concurrent changes or disk errors may leave partial files. Inspect the actual failure receipt.

The same template and profile produce identical content without timestamps or local machine paths. The selected language is preserved. Initialization does not establish project facts or refresh template verification dates.

The initializer stays in the template library; generated projects receive validation, mapping, discovery, shared parsing, and documentation only. Every profile includes its necessary intake route without copying the whole process library. The profile catalog is the source of selected topic lists.

## Incremental update from the template library

```sh
node scripts/init-docs.mjs ../my-project --update --profile web-saas --json
node scripts/init-docs.mjs ../my-project --update --profile web-saas --write --json
```

Initialization records `.agentlock.json`: locale, enabled profiles, source fingerprint, ownership and content hashes, without timestamps. Update merges profiles and adds missing topics. AGENTS, SESSION, engineering entries, project documents and config are seeded once and never replaced, even when unchanged from the template. No file deletion or project-index rewrite; route added topics intentionally using the command receipt.

Only the fixed tool asset list is managed. Unmodified assets may be upgraded; modified or untracked tools produce conflict and block writes. Preview reports changes without failing merely for a conflict; inspect its changes array. Identical content skips writes and preserves mtime. Projects without a manifest require manual migration, without automatic ownership adoption or a force option.

Recheck targets before execution and each write, rejecting symlinks within or outside the project. Each managed replacement uses a temporary file and rename. This does not eliminate external-editor races or provide a cross-file transaction. On failure, JSON writtenFiles lists completed writes; attemptedFiles and failedFile identify attempted and failed paths, which may contain partial content. Inspect actual output and restore affected assets to the recorded baseline before retrying if needed, rather than adopting new hashes. Project facts stay in their existing sources.

Run tool regressions from the AgentLock repository root with `npm test`. Application validation continues to use the target project's own tools.
