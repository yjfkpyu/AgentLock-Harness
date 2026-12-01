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
import { assertSafeDestination, REPO_ROOT } from "./harness-writer.mjs";
import { addTask, readLedger } from "./task-ledger.mjs";

export const VALID_DOCS_STRATEGIES = ["thin-route", "archive-switch"];
const LEGACY_ARCHIVE_PREFIX = "legacy-archive";
const MAX_EXISTING_DOCS = 500;

function isLegacyArchiveEntry(name) {
  return name === LEGACY_ARCHIVE_PREFIX || name.startsWith(`${LEGACY_ARCHIVE_PREFIX}-`);
}

export function scanExistingDocs(root) {
  const docsDir = path.join(root, "docs");
  if (!fs.existsSync(docsDir)) return [];
  try {
    if (fs.lstatSync(docsDir).isSymbolicLink() || !fs.statSync(docsDir).isDirectory()) return [];
  } catch {
    return [];
  }
  const found = [];
  const walk = (curDir) => {
    if (found.length >= MAX_EXISTING_DOCS) return;
    let entries;
    try {
      entries = fs.readdirSync(curDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return;
    }
    for (const ent of entries) {
      if (found.length >= MAX_EXISTING_DOCS) break;
      if (ent.name === ".DS_Store" || ent.name === ".git" || ent.name === "node_modules") continue;
      if (curDir === docsDir && isLegacyArchiveEntry(ent.name)) continue;
      if (ent.isSymbolicLink()) continue;
      const full = path.join(curDir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith(".md")) {
        found.push(path.relative(root, full).split(path.sep).join("/"));
      }
    }
  };
  walk(docsDir);
  return found;
}

export function getProfileDocs(profileId, locale = "zh-CN") {
  const loc = locale === "en-US" ? "en-US" : "zh-CN";
  const profilesPath = path.join(REPO_ROOT, "templates", loc, "profiles/profiles.json");
  const profiles = readJsonSafe(profilesPath) || {};
  return Array.isArray(profiles[profileId]) ? [...profiles[profileId]] : [];
}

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
  const existingDocs = scanExistingDocs(root);
  const hasV1Manifest = fs.existsSync(path.join(root, ".agentlock.json"));
  const hasUntrackedCoreDocs =
    !hasV1Manifest &&
    ["AGENTS.md", "SESSION.md", "docs/00-context.md", "docs/README.md"].some((f) => fs.existsSync(path.join(root, f)));
  const hasLegacyDocs = !hasV1Manifest && (existingDocs.length > 0 || hasUntrackedCoreDocs);

  const stackSuggestedProfile = suggestedProfile;
  if (hasLegacyDocs && suggestedProfile !== "minimal") {
    notes.push(
      `Detected ${existingDocs.length} existing docs under docs/ (or root AGENTS/SESSION). Defaulting thin-route profile to "minimal" to prevent duplicate Draft templates.`
    );
    suggestedProfile = "minimal";
  }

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
    existingDocs,
    hasV1Manifest,
    hasUntrackedCoreDocs,
    hasLegacyDocs,
    recommendedDocsStrategy: "thin-route",
    specDiscovery,
    stackSuggestedProfile,
    suggestedProfile,
    suggestedHosts: [...VALID_HOSTS],
    notes,
  };
}

/**
 * Generates a compact `docs/00-context.md` strictly within AgentLock v1's entry budget
 * (<= 80 lines, <= 2,200 characters) and explicitly marked `status: Unverified`.
 */
export function renderAdoptedContextMd(scan, locale = "zh-CN", { archiveDir = null } = {}) {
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
  const existingDocs = Array.isArray(scan.existingDocs) ? scan.existingDocs : [];
  const legacyRowZh = archiveDir
    ? `| 归档旧文档参考 | \`${archiveDir}/\`（${existingDocs.length} 份已隔离） | 只读蒸馏参考，已排除检索 |`
    : existingDocs.length > 0
      ? `| 既有项目文档 | ${existingDocs.slice(0, 3).map((d) => `\`${d}\``).join(", ")}${existingDocs.length > 3 ? ` 等 ${existingDocs.length} 份` : ""} | 薄路由保留，唯一事实源 |`
      : null;
  const legacyRowEn = archiveDir
    ? `| Archived Legacy Docs | \`${archiveDir}/\` (${existingDocs.length} isolated) | Read-only distillation ref |`
    : existingDocs.length > 0
      ? `| Existing Project Docs | ${existingDocs.slice(0, 3).map((d) => `\`${d}\``).join(", ")}${existingDocs.length > 3 ? ` (+${existingDocs.length - 3} more)` : ""} | Preserved thin-route truth |`
      : null;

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
      ...(legacyRowZh ? [legacyRowZh] : []),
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
    ...(legacyRowEn ? [legacyRowEn] : []),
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

function chooseArchiveDirRel(root) {
  const base = `docs/${LEGACY_ARCHIVE_PREFIX}`;
  if (!fs.existsSync(path.join(root, base))) return base;
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  let candidate = `docs/${LEGACY_ARCHIVE_PREFIX}-${stamp}`;
  let idx = 1;
  while (fs.existsSync(path.join(root, candidate))) {
    candidate = `docs/${LEGACY_ARCHIVE_PREFIX}-${stamp}-${idx++}`;
  }
  return candidate;
}

/**
 * Plans non-destructive archival of untracked legacy docs into `docs/legacy-archive/`.
 * Refuses if `.agentlock.json` already exists so AgentLock-managed docs are never archived.
 */
export function planLegacyDocsArchive(targetRoot, { profileId = "minimal", locale = "zh-CN" } = {}) {
  const root = path.resolve(targetRoot);
  if (fs.existsSync(path.join(root, ".agentlock.json"))) {
    return {
      ok: false,
      alreadyManaged: true,
      reason: "Repository is already managed by AgentLock (.agentlock.json exists). Use update/thin-route instead of archive-switch.",
      archiveDir: null,
      moves: [],
      archivedDocFiles: [],
      profileDocs: getProfileDocs(profileId, locale),
      plannedTasks: [],
    };
  }

  // Pre-flight check: refuse BEFORE moving anything if untracked v1 tooling/config files would block init-docs.mjs
  const blockingToolFiles = [
    "docs.config.json",
    "scripts/doc-tools.mjs",
    "scripts/validate-docs.mjs",
    "scripts/doc-map.mjs",
    "scripts/doc-find.mjs",
    "scripts/README.md",
  ].filter((rel) => fs.existsSync(path.join(root, rel)));
  if (blockingToolFiles.length > 0) {
    return {
      ok: false,
      alreadyManaged: false,
      reason: `Pre-flight aborted before moving files: untracked files would collide with v1 init (${blockingToolFiles.join(", ")}).`,
      archiveDir: null,
      moves: [],
      archivedDocFiles: [],
      profileDocs: getProfileDocs(profileId, locale),
      plannedTasks: [],
    };
  }

  const archiveDir = chooseArchiveDirRel(root);
  const moves = [];
  const usedDestNames = new Set();
  const existingDocs = scanExistingDocs(root);

  const docsDirAbs = path.join(root, "docs");
  if (fs.existsSync(docsDirAbs)) {
    const dStat = fs.lstatSync(docsDirAbs);
    if (dStat.isSymbolicLink()) {
      return {
        ok: false,
        alreadyManaged: false,
        reason: "Pre-flight aborted: docs/ is a symlink; refusing automated archive-switch.",
        archiveDir: null,
        moves: [],
        archivedDocFiles: [],
        profileDocs: getProfileDocs(profileId, locale),
        plannedTasks: [],
      };
    }
    if (dStat.isDirectory()) {
      for (const ent of fs.readdirSync(docsDirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (ent.name === ".DS_Store" || isLegacyArchiveEntry(ent.name)) continue;
        if (ent.isSymbolicLink()) {
          return {
            ok: false,
            alreadyManaged: false,
            reason: `Pre-flight aborted: symlink detected at docs/${ent.name}; resolve manually before archive-switch.`,
            archiveDir: null,
            moves: [],
            archivedDocFiles: [],
            profileDocs: getProfileDocs(profileId, locale),
            plannedTasks: [],
          };
        }
        const from = `docs/${ent.name}`;
        const to = `${archiveDir}/${ent.name}`;
        assertSafeDestination(root, from);
        assertSafeDestination(root, to);
        moves.push({ from, to, isDir: ent.isDirectory() });
        usedDestNames.add(ent.name.toLowerCase());
      }
    }
  }

  const rootLegacyFiles = ["AGENTS.md", "SESSION.md", "DOCS_MAINTENANCE.md"];
  const rootArchivedDocs = [];
  for (const name of rootLegacyFiles) {
    const abs = path.join(root, name);
    if (!fs.existsSync(abs)) continue;
    const lst = fs.lstatSync(abs);
    if (lst.isSymbolicLink() || !lst.isFile()) continue;
    const destName = usedDestNames.has(name.toLowerCase()) ? name.replace(/\.md$/i, ".root.md") : name;
    const to = `${archiveDir}/${destName}`;
    assertSafeDestination(root, name);
    assertSafeDestination(root, to);
    moves.push({ from: name, to, isDir: false });
    usedDestNames.add(destName.toLowerCase());
    rootArchivedDocs.push(name);
  }

  const profileDocs = getProfileDocs(profileId, locale);
  const archivedDocFiles = [...rootArchivedDocs, ...existingDocs];
  const plannedTasks = buildDistillationTaskSpecs({ archiveDir, profileDocs, locale });

  return {
    ok: true,
    alreadyManaged: false,
    archiveDir,
    moves,
    archivedDocFiles,
    profileDocs,
    excludePath: archiveDir,
    plannedTasks,
  };
}

export function executeLegacyDocsArchive(targetRoot, plan) {
  const root = path.resolve(targetRoot);
  if (!plan || !plan.ok) {
    throw new Error(plan?.reason || "Invalid legacy archive plan.");
  }
  if (!plan.moves || plan.moves.length === 0) {
    return { archiveDir: plan.archiveDir, moved: [], archivedDocFiles: [] };
  }

  const archiveAbs = assertSafeDestination(root, plan.archiveDir);
  fs.mkdirSync(archiveAbs, { recursive: true });

  const moved = [];
  for (const m of plan.moves) {
    const srcAbs = assertSafeDestination(root, m.from);
    const destAbs = assertSafeDestination(root, m.to);
    if (!fs.existsSync(srcAbs)) continue;
    if (fs.lstatSync(srcAbs).isSymbolicLink()) continue;
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.renameSync(srcAbs, destAbs);
    moved.push(m);
  }
  return {
    archiveDir: plan.archiveDir,
    moved,
    archivedDocFiles: plan.archivedDocFiles,
  };
}

export function excludeArchiveInDocsConfig(targetRoot, archiveDirRel) {
  const root = path.resolve(targetRoot);
  const cfgPath = assertSafeDestination(root, "docs.config.json");
  if (!fs.existsSync(cfgPath)) return false;
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
  const norm = String(archiveDirRel || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!norm) return false;
  cfg.exclude = Array.isArray(cfg.exclude) ? cfg.exclude : [];
  if (!cfg.exclude.includes(norm)) {
    cfg.exclude.push(norm);
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf-8");
    return true;
  }
  return false;
}

function buildDistillationTaskSpecs({ archiveDir, profileDocs = [], locale = "zh-CN" }) {
  const zh = locale !== "en-US";
  const specs = [
    {
      key: "verify-context",
      priority: "P0",
      title: zh
        ? "核验 docs/00-context.md 与 agentlock-harness.json 构建测试命令（对照真实源码）"
        : "Verify docs/00-context.md & agentlock-harness.json commands against live code",
    },
  ];
  for (const docPath of profileDocs) {
    specs.push({
      key: `distill:${docPath}`,
      priority: "P1",
      title: zh
        ? `双向蒸馏 ${docPath}（对照 ${archiveDir}/ × 现网源码，冲突项显式标出待人裁决）`
        : `Cross-distill ${docPath} (${archiveDir}/ x live code; flag conflicts for human review)`,
    });
  }
  specs.push({
    key: "cleanup-archive",
    priority: "P2",
    title: zh
      ? `全部核心规范晋升 Current 后，人工审校并决定是否移除 ${archiveDir}/`
      : `After core specs reach Current, review and decide whether to remove ${archiveDir}/`,
  });
  return specs;
}

export function seedMigrationTasks(targetRoot, { archiveDir, profileDocs = [], locale = "zh-CN" }) {
  const specs = buildDistillationTaskSpecs({ archiveDir, profileDocs, locale });
  const existingLedger = readLedger(targetRoot);
  const existingByTitle = new Map(existingLedger.tasks.map((t) => [t.title, t.id]));

  const created = [];
  let rootTaskId = existingByTitle.get(specs[0].title) || null;
  if (!rootTaskId) {
    const t0 = addTask(targetRoot, { title: specs[0].title, priority: specs[0].priority });
    rootTaskId = t0.id;
    created.push(t0);
  }

  const topicIds = [];
  for (const sp of specs.slice(1, -1)) {
    let tid = existingByTitle.get(sp.title) || null;
    if (!tid) {
      const t = addTask(targetRoot, { title: sp.title, priority: sp.priority, dependsOn: [rootTaskId] });
      tid = t.id;
      created.push(t);
    }
    topicIds.push(tid);
  }

  const finalSpec = specs[specs.length - 1];
  if (!existingByTitle.has(finalSpec.title)) {
    const deps = topicIds.length > 0 ? topicIds : [rootTaskId];
    const tf = addTask(targetRoot, { title: finalSpec.title, priority: finalSpec.priority, dependsOn: deps });
    created.push(tf);
  }

  return created;
}

export function renderMigrationPlanMd({
  projectName,
  archiveDir,
  archivedDocFiles = [],
  profileId = "minimal",
  profileDocs = [],
  locale = "zh-CN",
}) {
  const zh = locale !== "en-US";
  const archiveList = archivedDocFiles.length
    ? archivedDocFiles.slice(0, 40).map((f) => `- \`${f}\` → \`${archiveDir}/\``).join("\n") +
      (archivedDocFiles.length > 40 ? `\n- ... (+${archivedDocFiles.length - 40})` : "")
    : zh ? "- （本次未移动既有文档）" : "- (No legacy docs moved)";
  const draftList = profileDocs.length
    ? profileDocs.map((d) => `- \`${d}\` (\`status: Draft\`)`).join("\n")
    : zh ? "- `docs/00-context.md`（`minimal` 极简核心路由）" : "- `docs/00-context.md` (`minimal` thin router)";

  if (zh) {
    return [
      `# ${projectName} — 存量文档双向蒸馏迁移计划（Archive & Distill）`,
      "",
      `> 已将旧文档非破坏性归档至 \`${archiveDir}/\`，并自动加入 \`docs.config.json\` 排除列表（避免双真相源污染检索与校验）。`,
      "> **严禁仅凭源码自动重写全部规范**：代码只反映现状（含历史 Bug 与妥协），业务意图与设计权衡藏在旧文档中。",
      "",
      "## 1. 已归档的旧文档（只读参考源）",
      "",
      archiveList,
      "",
      `## 2. 本次生成的新骨架（Profile: \`${profileId}\`）`,
      "",
      draftList,
      "",
      "## 3. 推荐的「旧文档 × 现网源码」双向蒸馏提示词（可直接交给本地 AI 逐模块执行）",
      "",
      "```text",
      "请查看 alh task ready 认领下一项文档蒸馏任务：",
      `1. 同时阅读 ${archiveDir}/ 下对应模块的旧文档（提取业务契约、边界条件、ADR 原因）与当前活跃源码及测试；`,
      "2. 两者一致的事实，整理写入目标 Draft 文档并补全 code_refs 与测试证据；",
      "3. 若旧文档与现网代码存在冲突，严禁自行把代码 Bug 洗白成规范，也严禁盲信旧文档——必须单独列出冲突清单交由我裁决；",
      "4. 全部核验完成后再将文档状态从 Draft 晋升为 Current 并执行 alh verify。",
      "```",
      "",
      "## 4. 已自动创建的 DAG 迁移任务",
      "",
      "运行 `alh task graph` 或在 `alh ui` 的「Spec 变更与 DAG」面板中查看并逐项推进。",
      "",
    ].join("\n");
  }

  return [
    `# ${projectName} — Legacy Documentation Cross-Distillation Plan`,
    "",
    `> Legacy docs were safely moved to \`${archiveDir}/\` and automatically excluded in \`docs.config.json\` to prevent dual-truth drift.`,
    "> **Never regenerate specs from source code alone**: code reflects current reality (including bugs & workarounds), while intent and ADR rationale live in archived docs.",
    "",
    "## 1. Archived Legacy Docs (Read-Only Reference)",
    "",
    archiveList,
    "",
    `## 2. Newly Scaffolded Draft Skeletons (Profile: \`${profileId}\`)`,
    "",
    draftList,
    "",
    "## 3. Recommended Dual-Source Distillation Prompt (Run Module by Module)",
    "",
    "```text",
    "Run 'alh task ready' and claim the next distillation task:",
    `1. Cross-read relevant legacy docs under ${archiveDir}/ (business intent, SLA, ADR rationale) alongside live source code and tests;`,
    "2. Write verified matching contracts into the target Draft doc with accurate code_refs and evidence;",
    "3. Whenever legacy docs conflict with live code, DO NOT whitewash code bugs into specs and DO NOT trust stale docs blindly — list every conflict explicitly for human arbitration;",
    "4. Promote status from Draft to Current only after verification, then run 'alh verify'.",
    "```",
    "",
    "## 4. Seeded DAG Migration Tasks",
    "",
    "Run `alh task graph` or inspect the Spec & DAG panel in `alh ui`.",
    "",
  ].join("\n");
}
