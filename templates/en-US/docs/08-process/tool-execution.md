---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Repeated tooling or operations with external effects
must_read_with: []
---

# Stable tool entries and receipts

Use for repeated, multi-stage, or consequential operations. An ordinary one-off query needs no new framework.

## Before execution

Reuse established scripts, package commands, and task runners. Check real help, implementation, or verified instructions for input, working directory, versions, writes, network effects, and preview support. Do not reconstruct deployment procedures each time.

Add a tool only when no suitable one exists, and check it in preview or isolation. A tool name, example, or successful preview does not grant external-operation authorization.

## Results

Make actual results machine-inspectable when useful. Receipts may include operation ID, target, input / artifact fingerprints, stage, outcome, evidence, and unfinished work. Reuse existing logs.

CLI tools can use exit codes, structured stdout, and diagnostic stderr. Distinguish asynchronous acceptance from final success. A successful process exit does not establish remote completion. Do not store credentials or full sensitive payloads in receipts.

## Unknown results, retries, and reuse

After timeout or a lost response, query state using the original operation ID before retrying. Reuse idempotency identifiers when appropriate; do not blindly create another release or business action.

Check inputs, configuration, dependencies, and environment before reusing evidence. For partial completion preserve successful stages and handle missing work only. Do not report a partial batch as complete.

Stop when the required result and evidence are sufficient. On failure report the actual stage, evidence, impact, and next check instead of bypassing the original validation gate.
