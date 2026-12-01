# AgentLock Harness v2.3 — Multi-Host & Workflow Guide

This repository combines the **AgentLock v1 lightweight documentation core** with **v2.3 6-host guardrails, zero-DB DAG task ledger, lightweight change flow, and observability**:

- **L1 Stable Entry**: `AGENTS.md` + `CLAUDE.md` / `GEMINI.md` / `.github/copilot-instructions.md` + `docs/00-context.md`
- **L2 Hardened Skills**: `.agents/skills/` (with anti-rationalization tables)
- **L2.5 Path-Scoped Rules**: `.agentlock-harness/rules/*.md` -> `alh rules compile` across 6 hosts
- **L3 Coordination State**: `SESSION.md` + zero-DB DAG task ledger (`alh task`) + lightweight changes (`alh change`)
- **L4 Guardrails & Telemetry**: `.agentlock-harness/hooks/` + Universal Git Hooks (`alh hooks install`) + `alh stats`

## Everyday Commands

```sh
alh task ready .
alh change list .
alh rules check .
alh stats . --days 7
alh verify . --run-checks
```
