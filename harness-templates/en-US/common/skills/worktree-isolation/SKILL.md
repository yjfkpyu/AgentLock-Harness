---
name: worktree-isolation
description: Git Worktree isolation workflow. Use only for risky refactors, long-running features, or explicitly authorized parallel work to prevent workspace contamination.
---

# Worktree Isolation

## Steps

1. **Confirm Necessity**: Skip worktrees for trivial local fixes; use for isolating risk or explicitly authorized parallel streams.
2. **Create Clean Worktree**: `git worktree add ../wt-<topic> -b feat/<topic>`
3. **Verify Green Baseline**: Run core tests before editing a single line.
4. **Declare Write Boundaries**: Partition write directories and interface dependencies explicitly; let integrator verify on latest base and clean up.

## Anti-Rationalization Table

| Common Rationalization | Mandatory Counter-Action |
| :--- | :--- |
| "Markdown status table says I own it, no conflict" | Markdown and branches are **not concurrency locks**; isolate worktrees and enforce single-writer scopes |
