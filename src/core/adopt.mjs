/**
 * AgentLock Harness v2.2 — Brownfield Repository Scanner & Zero-Friction Adopter
 *
 * Strictly read-only inspection phase:
 *   - Scans package manifests (package.json, pyproject.toml, CMakeLists.txt, go.mod, Cargo.toml, Makefile)
 *   - Detects package manager (pnpm/yarn/bun/npm), monorepo workspaces, CI workflows, existing AI instruction files
 *   - Extracts real build/lint/typecheck/test commands
 *   - Suggests best-fit v1 domain profile & host set
 *
 * Epistemic Honesty Rule (inherited from AgentLock v1):
 *   - Every auto-discovered entry written to `docs/00-context.md` is explicitly tagged `status: Unverified`
 *     and never claims execution verification until a human or CI actually runs it.
 *   - Generated `docs/00-context.md` strictly respects v1's budget (<= 80 lines, <= 2,200 chars).
 */
import fs from "node:fs";
import path from "node:path";
import { VALID_HOSTS } from "./catalog.mjs";

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
}

function detectNodePackageManager(root) {
  if (fs.existsSync(path.join(root, "pnpm-lock.yaml")) || fs.existsSync(path.join(root, "pnpm-workspace.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(root, "bun.lockb")) || fs.existsSync(path.join(root, "bun.lock"))) return "bun";
  if (fs.existsSync(path.join(root, "yarn.lock"))) return "yarn";
  return "npm";
}

function runScriptCmd(pm, scriptName) {
  if (pm === "npm") return scriptName === "test" ? "npm test" : `npm run ${scriptName}`;
  if (pm === "pnpm") return scriptName === "test" ? "pnpm test" : `pnpm ${scriptName}`;
  if (pm === "yarn") return `yarn ${scriptName}`;
  return `bun run ${scriptName}`;
}

function pickFirstScript(scripts, candidates) {
  for (const name of candidates) {
    if (scripts && typeof scripts[name] === "string" && scripts[name].trim()) {
      return name;
    }
  }
  return null;
}


export function discoverSpecs(root) {
  const canonicalCandidates = [
    "docs/06-dev-guide/SPEC.md",
    "SPEC.md",
    "docs/SPEC.md",
  ];
  const extraFiles = [
    "openapi.yaml",
    "openapi.yml",
    "openapi.json",
    "swagger.yaml",
    "swagger.json",
    "prisma/schema.prisma",
  ];
  const specDirs = [
    "docs/specs",
    "docs/adr",
    "docs/05-project/adr",
    "proto",
    "schemas",
    "openspec",
    ".specify",
    ".kiro/specs",
  ];

  const found = [];
  let canonicalSpec = null;

  for (const rel of canonicalCandidates) {
    const abs = path.join(root, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      found.push(rel);
      if (!canonicalSpec) canonicalSpec = rel;
    }
  }
  for (const rel of extraFiles) {
    const abs = path.join(root, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      found.push(rel);
    }
  }
  for (const dirRel of specDirs) {
    const abs = path.join(root, dirRel);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      const entries = fs.readdirSync(abs).filter((n) => !n.startsWith(".") && n !== "README.md" && n !== "ADR-000-template.md");
      if (entries.length > 0) {
        found.push(`${dirRel}/`);
      }
    }
  }

  const hasExistingSpecs = found.length > 0;
  return {
    hasExistingSpecs,
    canonicalSpec,
    specFiles: found,
    strategy: hasExistingSpecs ? "adopt-existing" : "builtin-change-flow",
  };
}

export function scanRepository(targetRoot) {
  const root = path.resolve(targetRoot);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`Target directory does not exist: ${root}`);
  }

  const projectName = path.basename(root);
  const detectedStacks = [];
  const markerFiles = [];
  const commands = { build: "", lint: "", typecheck: "", test: "" };
  const notes = [];
  let monorepo = false;
  let suggestedProfile = "minimal";

  // 1. Node.js / TypeScript
  const pkgPath = path.join(root, "package.json");
  const pkg = readJsonSafe(pkgPath);
  if (fs.existsSync(pkgPath)) {
    markerFiles.push("package.json");
    const pm = detectNodePackageManager(root);
    const hasTs = fs.existsSync(path.join(root, "tsconfig.json")) || Boolean(pkg?.devDependencies?.typescript || pkg?.dependencies?.typescript);
    detectedStacks.push({ id: "node-ts", label: hasTs ? `TypeScript / Node.js (${pm})` : `Node.js (${pm})`, pm });
    if (fs.existsSync(path.join(root, "pnpm-workspace.yaml")) || Array.isArray(pkg?.workspaces) || Array.isArray(pkg?.workspaces?.packages)) {
      monorepo = true;
    }
    if (pkg?.scripts) {
      const b = pickFirstScript(pkg.scripts, ["build", "compile", "bundle"]);
      const l = pickFirstScript(pkg.scripts, ["lint", "check:lint", "eslint", "biome"]);
      const tc = pickFirstScript(pkg.scripts, ["typecheck", "type-check", "check-types", "tsc"]);
      const t = pickFirstScript(pkg.scripts, ["test", "test:unit", "check"]);
      if (b) commands.build = runScriptCmd(pm, b);
      if (l) commands.lint = runScriptCmd(pm, l);
      if (tc) commands.typecheck = runScriptCmd(pm, tc);
      if (t) commands.test = runScriptCmd(pm, t);
    } else if (!pkg) {
      notes.push("package.json exists but failed JSON parse; commands left empty for manual review.");
    }
    if (pkg?.bin) suggestedProfile = "cli-tool";
    else if (pkg?.dependencies?.next || pkg?.dependencies?.react || pkg?.dependencies?.vue || pkg?.dependencies?.express || pkg?.dependencies?.fastify) {
      suggestedProfile = "web-saas";
    } else if (pkg?.exports || pkg?.main) {
      suggestedProfile = "library-sdk";
    }
  }

  // 2. Python
  const pyMarkers = ["pyproject.toml", "setup.py", "pytest.ini", "requirements.txt"].filter((f) => fs.existsSync(path.join(root, f)));
  if (pyMarkers.length > 0) {
    markerFiles.push(...pyMarkers);
    detectedStacks.push({ id: "python", label: "Python" });
    const pyText = fs.existsSync(path.join(root, "pyproject.toml"))
      ? fs.readFileSync(path.join(root, "pyproject.toml"), "utf-8")
      : "";
    if (!commands.test) {
      if (/pytest/i.test(pyText) || fs.existsSync(path.join(root, "pytest.ini"))) {
        commands.test = "pytest -q";
      } else if (fs.existsSync(path.join(root, "tests")) && fs.statSync(path.join(root, "tests")).isDirectory()) {
        commands.test = "python3 -B -m unittest discover -s tests";
      } else if (fs.existsSync(path.join(root, "test")) && fs.statSync(path.join(root, "test")).isDirectory()) {
        commands.test = "python3 -B -m unittest discover -s test";
      } else {
        commands.test = "python3 -B -m unittest discover";
      }
    }
    if (!commands.lint && /ruff/i.test(pyText)) commands.lint = "ruff check .";
    if (!commands.typecheck && /mypy|pyright/i.test(pyText)) commands.typecheck = /pyright/i.test(pyText) ? "pyright" : "mypy .";
    if (!commands.build) commands.build = "python3 -m compileall -q .";
  }

  // 3. C/C++ / Embedded
  const cppMarkers = ["CMakeLists.txt", "Makefile", "platformio.ini"].filter((f) => fs.existsSync(path.join(root, f)));
  if (cppMarkers.length > 0) {
    markerFiles.push(...cppMarkers);
    detectedStacks.push({ id: "cpp-embedded", label: "C/C++ / Embedded" });
    if (fs.existsSync(path.join(root, "CMakeLists.txt"))) {
      if (!commands.build) commands.build = "cmake -B build && cmake --build build -j";
      if (!commands.test) commands.test = "ctest --test-dir build --output-on-failure";
    } else if (fs.existsSync(path.join(root, "Makefile"))) {
      if (!commands.build) commands.build = "make";
    }
    if (suggestedProfile === "minimal") suggestedProfile = "software-automation";
  }

  // 4. Go
  if (fs.existsSync(path.join(root, "go.mod"))) {
    markerFiles.push("go.mod");
    detectedStacks.push({ id: "go", label: "Go" });
    if (!commands.build) commands.build = "go build ./...";
    if (!commands.typecheck) commands.typecheck = "go vet ./...";
    if (!commands.test) commands.test = "go test ./...";
  }

  // 5. Rust
  if (fs.existsSync(path.join(root, "Cargo.toml"))) {
    markerFiles.push("Cargo.toml");
    detectedStacks.push({ id: "rust", label: "Rust" });
    if (!commands.build) commands.build = "cargo build";
    if (!commands.typecheck) commands.typecheck = "cargo check --all-targets";
    if (!commands.lint) commands.lint = "cargo clippy --all-targets -- -D warnings";
    if (!commands.test) commands.test = "cargo test";
  }

  // 6. Existing AI / Governance Files
  const existingAiFiles = [
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
    "SESSION.md",
    ".cursorrules",
    ".cursor/rules",
    ".claude/settings.json",
    ".claude/rules",
    ".codex/config.toml",
    ".gemini/settings.json",
    ".github/copilot-instructions.md",
    ".github/instructions",
    ".agentlock.json",
    "agentlock-harness.json",
  ].filter((rel) => fs.existsSync(path.join(root, rel)));

  // 7. Key Directories & CI Workflows
  const candidateDirs = ["src", "lib", "app", "apps", "packages", "cmd", "include", "firmware", "tests", "test", "docs", "scripts"];
  const entryDirs = candidateDirs.filter((d) => {
    const p = path.join(root, d);
    return fs.existsSync(p) && fs.statSync(p).isDirectory();
  });

  const ciWorkflows = [];
  const wfDir = path.join(root, ".github/workflows");
  if (fs.existsSync(wfDir) && fs.statSync(wfDir).isDirectory()) {
    for (const f of fs.readdirSync(wfDir).sort()) {
      if (f.endsWith(".yml") || f.endsWith(".yaml")) ciWorkflows.push(`.github/workflows/${f}`);
    }
  }

  const isGitRepo = fs.existsSync(path.join(root, ".git"));
  const primaryStack = detectedStacks[0] || { id: "custom", label: "Custom / Unknown" };
  const specDiscovery = discoverSpecs(root);

  return {
    root,
    projectName,
    isGitRepo,
    monorepo,
    primaryStack,
    detectedStacks,
    markerFiles: [...new Set(markerFiles)],
    commands,
    entryDirs,
    ciWorkflows,
    existingAiFiles,
    specDiscovery,
    suggestedProfile,
    suggestedHosts: [...VALID_HOSTS],
    notes,
  };
}

/**
 * Generates a compact `docs/00-context.md` strictly within AgentLock v1's entry budget
 * (<= 80 lines, <= 2,200 characters) and explicitly marked `status: Unverified`.
 */
export function renderAdoptedContextMd(scan, locale = "zh-CN") {
  const zh = locale !== "en-US";
  const stackSummary = scan.detectedStacks.length
    ? scan.detectedStacks.map((s) => s.label).join(" + ")
    : zh ? "待识别" : "Unknown";
  const dirsSummary = scan.entryDirs.length ? scan.entryDirs.map((d) => `\`${d}/\``).join(", ") : zh ? "待核验" : "Unverified";
  const ciSummary = scan.ciWorkflows.length ? scan.ciWorkflows.slice(0, 3).map((w) => `\`${w}\``).join(", ") : zh ? "无" : "None";
  const aiSummary = scan.existingAiFiles.length ? scan.existingAiFiles.slice(0, 5).map((f) => `\`${f}\``).join(", ") : zh ? "无" : "None";
  const specInfo = scan.specDiscovery || { hasExistingSpecs: false, specFiles: [] };
  const specSummary = specInfo.hasExistingSpecs
    ? specInfo.specFiles.slice(0, 3).map((f) => `\`${f}\``).join(", ")
    : zh
      ? "未建立（新功能/跨模块变更先跑 `alh change new <slug>`）"
      : "None yet (run `alh change new <slug>` before feature/cross-module edits)";

  if (zh) {
    return [
      "---",
      "status: Unverified",
      "owner: project-owner",
      "---",
      "",
      `# ${scan.projectName} — 任务路由与工程入口`,
      "",
      "> 由 `alh adopt` 只读探测自动生成（所有推断项标记为未核验，请抽查真实入口与副作用后再改为 Current）。",
      "",
      "## 快速定位",
      "",
      "| 任务 / 能力 | 探测到的入口目录或清单 | 状态 / 说明 |",
      "|---|---|---|",
      `| 技术栈与清单 | ${stackSummary} (${scan.markerFiles.slice(0, 4).join(", ") || "无"}) | 未核验${scan.monorepo ? " · Monorepo" : ""} |`,
      `| 主要源码与测试目录 | ${dirsSummary} | 未核验 |`,
      `| CI 流水线 | ${ciSummary} | 只读扫描 |`,
      `| 规范与契约 | ${specSummary} | ${specInfo.hasExistingSpecs ? "优先遵循" : "内置轻量流"} |`,
      `| 既有 AI 规则/配置 | ${aiSummary} | 保留未覆盖 |`,
      "",
      "## 探测到的常用命令",
      "",
      "| 用途 | 候选命令 | 核验状态 |",
      "|---|---|---|",
      `| 构建 (build) | \`${scan.commands.build || "未探测到"}\` | 未核验 |`,
      `| 静态检查 (lint) | \`${scan.commands.lint || "未探测到"}\` | 未核验 |`,
      `| 类型检查 (typecheck) | \`${scan.commands.typecheck || "未探测到"}\` | 未核验 |`,
      `| 自动化测试 (test) | \`${scan.commands.test || "未探测到"}\` | 未核验 |`,
      "",
      "## 如何扩展读取",
      "",
      "先用本页与 `node scripts/doc-find.mjs . --topic <关键词>` 定位，再核对活跃源码与测试。路径级局部规则源位于 `.agentlock-harness/rules/`。",
      "",
    ].join("\n");
  }

  return [
    "---",
    "status: Unverified",
    "owner: project-owner",
    "---",
    "",
    `# ${scan.projectName} — Task Routing & Engineering Entrypoints`,
    "",
    "> Auto-generated via read-only `alh adopt` scan. All inferred items remain Unverified until checked against live code.",
    "",
    "## Quick Location",
    "",
    "| Area | Detected Paths / Manifests | Status |",
    "|---|---|---|",
    `| Tech Stack | ${stackSummary} (${scan.markerFiles.slice(0, 4).join(", ") || "none"}) | Unverified${scan.monorepo ? " · Monorepo" : ""} |`,
    `| Source & Test Dirs | ${dirsSummary} | Unverified |`,
    `| CI Workflows | ${ciSummary} | Read-only scan |`,
    `| Specs & Contracts | ${specSummary} | ${specInfo.hasExistingSpecs ? "Obey first" : "Built-in flow"} |`,
    `| Existing AI Files | ${aiSummary} | Preserved |`,
    "",
    "## Discovered Commands",
    "",
    "| Purpose | Candidate Command | Verification |",
    "|---|---|---|",
    `| Build | \`${scan.commands.build || "not detected"}\` | Unverified |`,
    `| Lint | \`${scan.commands.lint || "not detected"}\` | Unverified |`,
    `| Typecheck | \`${scan.commands.typecheck || "not detected"}\` | Unverified |`,
    `| Test | \`${scan.commands.test || "not detected"}\` | Unverified |`,
    "",
    "## Expanding Context",
    "",
    "Start here or run `node scripts/doc-find.mjs . --topic <keyword>`, then inspect live code and tests. Path-scoped rules live in `.agentlock-harness/rules/`.",
    "",
  ].join("\n");
}

export function renderAdoptReportMd(scan, locale = "zh-CN") {
  const zh = locale !== "en-US";
  if (zh) {
    return [
      `# ${scan.projectName} — Brownfield 存量接入探测报告`,
      "",
      "> 目标目录已存在未纳管的根文档（如既有 `AGENTS.md` 或 `docs/README.md`），`alh adopt` 已严格保护原文档零覆盖，并完成 v2.2 Harness 层与路径级规则编译器的安全挂载。",
      "",
      `- **识别技术栈**：${scan.detectedStacks.map((s) => s.label).join(", ") || "未知"}`,
      `- **标志清单**：${scan.markerFiles.join(", ") || "无"}`,
      `- **源码/测试目录**：${scan.entryDirs.join(", ") || "无"}`,
      `- **规范资产探测**：${scan.specDiscovery?.hasExistingSpecs ? scan.specDiscovery.specFiles.join(", ") : "无（已启用内置 alh change 轻量契约流）"}`,
      `- **既有 AI 配置**：${scan.existingAiFiles.join(", ") || "无"}`,
      `- **推荐命令（待核验）**：build=\`${scan.commands.build || "-"}\` | lint=\`${scan.commands.lint || "-"}\` | typecheck=\`${scan.commands.typecheck || "-"}\` | test=\`${scan.commands.test || "-"}\``,
      "",
      "## 后续手工融合建议",
      "",
      "1. 在既有 `AGENTS.md` 中补充指向 `.agentlock-harness/rules/INDEX.md` 与 `agentlock-harness.json` 的一行导航；",
      "2. 核验 `agentlock-harness.json` 中的 `commands` 是否准确；",
      "3. 运行 `alh verify` 与 `alh rules check` 验证护栏与规则编译零漂移。",
      "",
    ].join("\n");
  }
  return [
    `# ${scan.projectName} — Brownfield Adoption Discovery Report`,
    "",
    "> Untracked root documentation already existed (e.g., existing `AGENTS.md`). `alh adopt` preserved all existing files untouched and layered the v2.2 Harness guardrails and path-scoped rules compiler safely.",
    "",
    `- **Detected Stacks**: ${scan.detectedStacks.map((s) => s.label).join(", ") || "Unknown"}`,
    `- **Marker Files**: ${scan.markerFiles.join(", ") || "None"}`,
    `- **Entry Directories**: ${scan.entryDirs.join(", ") || "None"}`,
    `- **Spec Discovery**: ${scan.specDiscovery?.hasExistingSpecs ? scan.specDiscovery.specFiles.join(", ") : "None (built-in alh change workflow active)"}`,
    `- **Existing AI Files**: ${scan.existingAiFiles.join(", ") || "None"}`,
    `- **Candidate Commands (Unverified)**: build=\`${scan.commands.build || "-"}\` | lint=\`${scan.commands.lint || "-"}\` | typecheck=\`${scan.commands.typecheck || "-"}\` | test=\`${scan.commands.test || "-"}\``,
    "",
    "## Next Merge Steps",
    "",
    "1. Add a short pointer in your existing `AGENTS.md` to `.agentlock-harness/rules/INDEX.md` and `agentlock-harness.json`;",
    "2. Verify `commands` inside `agentlock-harness.json`;",
    "3. Run `alh verify` and `alh rules check`.",
    "",
  ].join("\n");
}
