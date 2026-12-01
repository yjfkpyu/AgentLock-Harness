---
name: brainstorming
description: Lightweight intake & boundary alignment before coding. Trigger only when critical ambiguity, architectural trade-offs, or authorization boundaries are unclear; never force interviews on already-authorized local fixes.
---

# Brainstorming & Lightweight Intake

## Trigger & Handoff

- Requirements, acceptance, and authorization are already clear (e.g., scoped bug fix) -> **skip immediately** and enter `code-grounding`.
- Critical ambiguity, trade-offs, or safety risk exist -> run this skill, then hand off to `code-grounding`.

## Steps

1. **Inspect Workspace First**: Read `AGENTS.md`, `SESSION.md`, `docs/00-context.md`, and run `node scripts/doc-find.mjs . --topic "<keyword>"`.
2. **Ask 3–5 High-Leverage Questions**: Focus strictly on non-goals, interface contracts, compatibility invariants, and verifiable acceptance criteria.
3. **Compare 2 Practical Options**: Record confirmed decisions in the existing Issue / OpenSpec / spec without creating duplicate ledgers.

## Anti-Rationalization Table

| Common Rationalization | Mandatory Counter-Action |
| :--- | :--- |
| "Let me code a prototype first and adjust later" | **Do not edit production code** before locking non-goals and contracts in a 5-line summary |
| "Let me ask every possible question to be safe" | Never ask facts already in the repo; skip intake entirely for clearly authorized local tasks |
