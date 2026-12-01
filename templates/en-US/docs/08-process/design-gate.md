---
status: Current
owner: docs-template
last_verified: 2026-10-19
kind: process
trigger: New contract, cross-module change, or consequential uncertainty
must_read_with: []
---

# Design check

Use this to make a decision, without requiring a new design file for every feature.

- Where is existing reusable capability, and why must it change?
- What are inputs, outputs, responsibility, and invariants?
- Which consumers, data, versions, and environments are affected?
- How will the goal and recovery be checked, and which evidence is missing?
- Can an uncertain part be investigated through a reversible experiment?

When boundaries are already established, implement without freezing them again. Present evidence and tradeoffs for decisions that actually need the user; complete other authorized preparation first.

Put durable decisions in contracts or ADRs, and plans in the task source. Experiments can overturn assumptions; assumptions must not masquerade as confirmed design.
