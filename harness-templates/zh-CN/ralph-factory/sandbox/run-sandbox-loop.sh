#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "[AgentLock Harness Sandbox] Building minimal-privilege non-root container..."
docker compose -f "${SCRIPT_DIR}/docker-compose.sandbox.yml" build
docker compose -f "${SCRIPT_DIR}/docker-compose.sandbox.yml" run --rm agentlock-harness-sandbox \
  bash -lc "echo 'Sandbox ready (AGENTLOCK_SANDBOX=1). Run: alh ralph --max-iterations 10'"
