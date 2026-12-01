$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "=== AgentLock Harness v2.0 Windows 一键引导 ===" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[Error] 未检测到 Node.js (>=18)，可执行: winget install --id OpenJS.NodeJS.LTS -e --source winget" -ForegroundColor Red
    exit 1
}

node "$RootDir\bin\agentlock-harness.mjs" doctor
Write-Host ""
Write-Host "提示：可在仓库根目录执行 pnpm link --global，随后在任意项目运行 alh init" -ForegroundColor Green
