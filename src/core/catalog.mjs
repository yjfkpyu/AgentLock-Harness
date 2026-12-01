export const HARNESS_MODES = {
  "docs-only": {
    id: "docs-only",
    name: "经典模式：纯文档治理（AgentLock v1 Classic）",
    enName: "Classic Mode: Pure Documentation Governance (v1)",
    description: "仅初始化 v1 轻量文档体系与只读校验/检索脚本，不注入 Hooks、Skills 或沙箱",
    recommendedTools: ["git", "node"],
    optionalTools: ["pnpm", "claude", "codex", "gemini"],
  },
  "dual-core": {
    id: "dual-core",
    name: "方案一：高确定性双核主战（Dual-Core Harness）",
    enName: "Preset 1: High-Determinism Dual-Core Harness",
    description: "v1 文档底座 + 6 宿主路径级规则编译 + 反作弊 L2 Skills + L4 Hooks + 异构只读审校",
    recommendedTools: ["git", "node", "pnpm", "claude", "codex"],
    optionalTools: ["gemini", "openspec", "gh"],
  },
  "ralph-factory": {
    id: "ralph-factory",
    name: "方案二：沙箱自治循环工厂（Ralph Factory）",
    enName: "Preset 2: Sandboxed Ralph Autonomous Factory",
    description: "双核底座 + 最小权限 Docker 沙箱 + Sprint 验收契约 + 独立上下文 Ralph 自治循环（带完成检测与双熔断）",
    recommendedTools: ["git", "node", "pnpm", "docker", "claude", "codex"],
    optionalTools: ["gemini", "openspec", "gh"],
  },
  "enterprise-platform": {
    id: "enterprise-platform",
    name: "方案三：企业级双轨智能体平台（Enterprise Platform）",
    enName: "Preset 3: Enterprise Dual-Track Agent Platform",
    description: "工厂模式 + 策略引擎 policy.json（Hook 与 Git 双重拦截）+ Skills SHA-256 防投毒锁 + 内网 MCP 网关模板 + CI 门禁",
    recommendedTools: ["git", "node", "pnpm", "docker", "gh", "claude", "codex"],
    optionalTools: ["gemini", "openspec"],
  },
};

export const DOMAIN_PROFILES = [
  { value: "minimal", label: "minimal（最小核心，推荐默认）", description: "6 份基础文档 + project-intake 按需接入 + 零冗余专题" },
  { value: "cli-tool", label: "cli-tool（命令行工具）", description: "叠加外部接口规范与测试策略" },
  { value: "web-saas", label: "web-saas（Web / SaaS 全栈）", description: "叠加 API 规范、数据模型、安全治理与测试策略" },
  { value: "library-sdk", label: "library-sdk（基础库 / SDK）", description: "叠加公共接口契约与测试策略" },
  { value: "agent-platform", label: "agent-platform（智能体平台产品）", description: "叠加 Agent 规格、安全治理与测试策略" },
  { value: "software-automation", label: "software-automation（工业 / 自动化系统）", description: "叠加场景架构精化、安全治理与测试策略" },
  { value: "multi-agent", label: "multi-agent（多智能体并行协作）", description: "叠加并行隔离与集成协议（文档存在不自动拉起多 Agent）" },
];

export const VALID_HOSTS = ["claude", "codex", "gemini", "cursor", "copilot"];
export const CLI_AGENTS = ["claude", "codex", "gemini"];

export const HOST_PROFILES = [
  {
    value: "all",
    label: "全生态 6 宿主适配：Claude + Codex + Gemini/Antigravity + Cursor + Copilot（推荐）",
    description: "一套规则源自动编译到全部主流 CLI 与 IDE 宿主，零漂移",
    hosts: ["claude", "codex", "gemini", "cursor", "copilot"],
  },
  {
    value: "cli",
    label: "三巨头终端 CLI 组合：Claude Code + Codex CLI + Gemini CLI",
    description: "仅生成终端智能体适配配置（CLAUDE.md/.claude + .codex + GEMINI.md/.gemini）",
    hosts: ["claude", "codex", "gemini"],
  },
  {
    value: "claude,codex",
    label: "Claude Code + OpenAI Codex CLI 双核组合",
    description: "生成 Claude Hooks/Rules 与 Codex 沙箱策略配置",
    hosts: ["claude", "codex"],
  },
  {
    value: "claude,cursor,copilot",
    label: "IDE + CLI 混合研发：Claude Code + Cursor + GitHub Copilot",
    description: "生成 .claude/rules + .cursor/rules/*.mdc + .github/instructions/*.instructions.md",
    hosts: ["claude", "cursor", "copilot"],
  },
];

export function parseHostsOption(raw) {
  if (!raw || raw === "all") return [...VALID_HOSTS];
  if (raw === "cli") return [...CLI_AGENTS];
  const list = String(raw)
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => VALID_HOSTS.includes(s));
  return list.length > 0 ? [...new Set(list)] : [...VALID_HOSTS];
}

export const AGENTS = [
  { value: "claude", label: "Claude Code (Anthropic)", description: "深度架构推理与原生 PreToolUse/PostToolUse/Stop Hooks 支持" },
  { value: "codex", label: "OpenAI Codex CLI", description: "OS 内核级沙箱隔离与高吞吐自动化补丁生成" },
  { value: "gemini", label: "Gemini CLI / Antigravity", description: "大上下文跨仓库定位、原生 BeforeTool/AfterTool Hooks 与计划先行工作流" },
];

export const DEFAULT_AGENT_FLAGS = {
  review: {
    claude: ["-p", "--permission-mode", "plan", "--allowedTools", "Read,Grep,Glob"],
    codex: ["exec", "--sandbox", "read-only"],
    gemini: ["-p", "--approval-mode", "plan"],
  },
  ralph: {
    claude: ["-p", "--permission-mode", "acceptEdits"],
    codex: ["exec", "--approve-for-me"],
    gemini: ["-p", "--approval-mode", "auto_edit"],
  },
};

export const TECH_STACKS = [
  {
    value: "node-ts",
    label: "TypeScript / Node.js (pnpm)",
    markerFiles: ["package.json"],
    buildCmd: "pnpm build",
    lintCmd: "pnpm lint",
    typecheckCmd: "pnpm typecheck",
    testCmd: "pnpm test",
  },
  {
    value: "python",
    label: "Python (pytest / ruff / mypy)",
    markerFiles: ["pyproject.toml", "setup.py", "pytest.ini", "requirements.txt"],
    buildCmd: "python3 -m compileall -q .",
    lintCmd: "ruff check .",
    typecheckCmd: "mypy .",
    testCmd: "pytest -q",
  },
  {
    value: "cpp-embedded",
    label: "C/C++ / 嵌入式与工业控制 (CMake + CTest)",
    markerFiles: ["CMakeLists.txt", "Makefile"],
    buildCmd: "cmake -B build && cmake --build build -j",
    lintCmd: "clang-format --dry-run --Werror src/*.cpp include/*.h",
    typecheckCmd: "cmake --build build --target all",
    testCmd: "ctest --test-dir build --output-on-failure",
  },
  {
    value: "go",
    label: "Go (go vet / go test)",
    markerFiles: ["go.mod"],
    buildCmd: "go build ./...",
    lintCmd: "golangci-lint run",
    typecheckCmd: "go vet ./...",
    testCmd: "go test ./...",
  },
  {
    value: "rust",
    label: "Rust (cargo test / clippy)",
    markerFiles: ["Cargo.toml"],
    buildCmd: "cargo build",
    lintCmd: "cargo clippy --all-targets -- -D warnings",
    typecheckCmd: "cargo check --all-targets",
    testCmd: "cargo test",
  },
  {
    value: "custom",
    label: "自定义技术栈（手动填写或稍后配置）",
    markerFiles: [],
    buildCmd: "",
    lintCmd: "",
    typecheckCmd: "",
    testCmd: "",
  },
];
