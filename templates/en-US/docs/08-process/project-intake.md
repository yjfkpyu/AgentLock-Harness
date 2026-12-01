---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: Missing background affects goal, scope, constraints, or acceptance
must_read_with: []
---

# Project intake and necessary clarification

## When to use

Use this when initially establishing project context or when changed direction makes existing information insufficient. A fresh session alone does not trigger an interview. Clear requirements, a valid handoff, or a sufficiently specific local task let work proceed.

## Inspect existing evidence first

Use the current request, relevant README / requirements, and necessary code checks to separate knowns, unknowns, and delegated choices. Inspect stack, layout, and capabilities yourself; implementation cannot stand in for user intent. With no code, say no implementation exists.

## Ask only consequential questions

Ask when an unknown changes the current goal, scope, important constraints, or acceptance and the user has not delegated that decision. Group a small number of questions and explain their impact. Do not require a complete questionnaire.

| Gap | Useful question |
|---|---|
| Purpose, users, scenarios | Who uses this, and which concrete problem should it solve? |
| First delivery and acceptance | What must the first version do, and what result demonstrates usability? |
| Fixed constraints and delegated choices | Which platforms, existing systems, environments, or deadlines are fixed? Which choices may the agent make? |

Use relevant questions only; allow brief answers, uncertainty, and delegated judgment. Do not ask users to inspect code facts or predesign the architecture.

Continue independent investigation while waiting. Do not implement dependent work or treat silence as agreement. Reversible details may proceed with stated assumptions; delegated choices can be made with reasons. If the user is unsure, compare options or explore an authorized reversible prototype.

## Finish and record

Start once goal, scope, and validation are sufficiently clear. Reuse valid authorization instead of requesting approval of the same summary.

Record stable goals and constraints in AGENTS or existing requirements; current scope, acceptance, and open decisions in SESSION or the task source; verified paths and commands in docs/00-context. Separate requirements, code facts, and assumptions. Save conclusions, not full interviews or duplicate tables.

## Behavioral checks

- Empty repository and missing purpose: ask about direction rather than inventing a product.
- Clear local task or valid handoff: proceed without another interview.
- Delegated technical choice: decide within scope and explain the basis.
- Unanswered consequential question: defer dependent work and continue useful independent investigation.

These require real agent sessions; structure validation cannot prove compliance.
