---
status: Draft
owner: project-owner
---

# Public interface contracts

Applies to APIs, CLI, messages, files, IPC, serial protocols, and public library interfaces. Prefer executable schemas, headers, or interface definitions to manual field copies.

| Interface / version | Input / preconditions | Output / effects | Failure meaning | Active registration / implementation | Consumers | Validation |
|---|---|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Unchecked | TBD | Unverified |

Choose applicable constraints: permissions, units, encoding, valid boundaries, idempotency, timeout, retries, cancellation, order, and concurrency. Do not invent mechanisms for completeness.

Define compatibility versions, unknown-field and invalid-input behavior, deprecation, and migration order. Test consumers as well as providers. Accepted contracts, connected code, simulation, and real integration are separate states.

## Acknowledgement, retry, and observation

When relevant distinguish accepted, executed, persisted, and observed downstream. A transport write or acknowledgement does not prove later stages. Display clients must not guess business completion.

Timeout can mean unknown outcome. Query operation ID, version, or actual state before retrying; describe idempotency scope, stale requests, and partial batches. A lost receipt must not repeat an already completed action.

## Executable contracts

Use existing schemas or machine-readable mappings when cross-language fields or enums drift. Specify source and generation direction. Connect checks to production entries and consumers; matching strings or generating both sides from one incorrect source cannot independently prove intended behavior.
