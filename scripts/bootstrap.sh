#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "=== AgentLock Harness 跨平台一键引导 (macOS / Linux) ==="

if ! command -v node >/dev/null 2>&1; then
  echo "[Error] 未检测到 Node.js (>=18)，请先安装 Node.js。"
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "[Error] Node.js 版本过低 ($(node -v))，需要 >= 18。"
  exit 1
fi

node "${ROOT_DIR}/bin/agentlock-harness.mjs" doctor
echo ""
echo "提示：可将命令全局链接后在任意目录使用 (agentlock-harness 或简写 alh)："
echo "  cd \"${ROOT_DIR}\" && npm link"
echo "  alh ui /path/to/your-project      # 10 秒只读预览本地 Web 控制台"
echo "  alh adopt /path/to/your-project   # 存量项目无损接入"
