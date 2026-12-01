/**
 * AgentLock Harness 文件写入器（v2.2 全生态 6 宿主 + 路径级规则源版）：
 * 1. 拒绝项目内外符号链接写入（Lexical symlink check）
 * 2. 原子临时文件 + renameSync 落盘，内容未变则跳过写回以保 mtime
 * 3. 双语模板支持（harness-templates/zh-CN & harness-templates/en-US）
 * 4. 6 宿主原生适配：Claude Code / Codex CLI / Gemini CLI & Antigravity / Cursor / GitHub Copilot
 * 5. 内置路径级单一规则源 `.agentlock-harness/rules/*.md` 与通用 Git Hooks 兜底
 */
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { VALID_HOSTS } from "./catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");
export const HARNESS_TEMPLATES_ROOT = path.join(REPO_ROOT, "harness-templates");
export const HARNESS_CONFIG_FILE = "agentlock-harness.json";
export const HARNESS_MANIFEST_FILE = ".agentlock-harness.manifest.json";
export const HARNESS_DIR = ".agentlock-harness";

export const sha256 = (content) => createHash("sha256").update(content).digest("hex");

export function renderString(raw, vars) {
  return raw.replace(/\{\{\s*([A-Z0-9_]+)\s*\}\}/g, (_, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : `{{${key}}}`
  );
}

export function assertSafeDestination(root, relPath) {
  const absRoot = path.resolve(root);
  const absTarget = path.resolve(absRoot, relPath);
  const rel = path.relative(absRoot, absTarget);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Refusing path outside target root: ${relPath}`);
  }
  let current = absTarget;
  while (current !== path.dirname(absRoot)) {
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) {
      throw new Error(`Refusing symlink destination: ${relPath}`);
    }
    if (current !== absTarget && stat && !stat.isDirectory()) {
      throw new Error(`Target parent is not a directory: ${relPath}`);
    }
    if (current === absRoot) break;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return absTarget;
}

function atomicWrite(absPath, content, { executable = false } = {}) {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  const tmpPath = `${absPath}.alh-${randomUUID()}`;
  try {
    fs.writeFileSync(tmpPath, content, { encoding: "utf-8", flag: "wx" });
    if (executable) {
      try {
        fs.chmodSync(tmpPath, 0o755);
      } catch {
        // Windows no-op
      }
    }
    fs.renameSync(tmpPath, absPath);
  } finally {
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
    }
  }
}

export function collectHarnessFiles(modeId, vars, locale = "zh-CN", hosts = VALID_HOSTS, { includeSkills = true, includeStarterRules = true } = {}) {
  const files = new Map();
  if (modeId === "docs-only") return files;

  const hostSet = new Set(Array.isArray(hosts) && hosts.length ? hosts : VALID_HOSTS);
  const locDir = path.join(HARNESS_TEMPLATES_ROOT, locale === "en-US" ? "en-US" : "zh-CN");
  const addTemplate = (srcRel, destRel, { kind = "managed", executable = false } = {}) => {
    const srcPath = path.join(locDir, srcRel);
    const raw = fs.readFileSync(srcPath, "utf-8");
    const content = srcRel.endsWith(".tmpl") ? renderString(raw, vars) : raw;
    files.set(destRel, { content, kind, executable });
  };

  // Core config
  addTemplate("common/agentlock-harness.json.tmpl", HARNESS_CONFIG_FILE, { kind: "merge-config" });

  // Multi-Host Native Adapters
  if (hostSet.has("claude")) {
    addTemplate("common/CLAUDE.md.tmpl", "CLAUDE.md", { kind: "seed" });
    addTemplate("common/claude-settings.json", ".claude/settings.json", { kind: "seed" });
  }
  if (hostSet.has("codex")) {
    addTemplate("common/codex-config.toml.tmpl", ".codex/config.toml", { kind: "seed" });
  }
  if (hostSet.has("gemini")) {
    addTemplate("common/GEMINI.md.tmpl", "GEMINI.md", { kind: "seed" });
    addTemplate("common/gemini-settings.json", ".gemini/settings.json", { kind: "seed" });
  }
  if (hostSet.has("copilot")) {
    addTemplate("common/copilot-instructions.md.tmpl", ".github/copilot-instructions.md", { kind: "seed" });
  }

  // Starter Path-Scoped Rules (Single Source of Truth -> compiled by alh rules compile)
  if (includeStarterRules) {
    addTemplate("common/rules/00-testing-integrity.md", `${HARNESS_DIR}/rules/00-testing-integrity.md`, { kind: "seed" });
    addTemplate("common/rules/01-security-boundaries.md", `${HARNESS_DIR}/rules/01-security-boundaries.md`, { kind: "seed" });
  }

  // L2 Anti-Rationalization Hardened Skills (opt-out via --no-skills for zero-tax dumbbell mode)
  const skills = includeSkills ? ["brainstorming", "code-grounding", "atomic-tdd", "cross-model-review", "worktree-isolation"] : [];
  for (const s of skills) {
    addTemplate(`common/skills/${s}/SKILL.md`, `.agents/skills/${s}/SKILL.md`, { kind: "managed" });
  }

  // L4 Deterministic Hooks & Universal Git Hooks fallback
  addTemplate("common/hooks/pre-tool-guard.mjs", `${HARNESS_DIR}/hooks/pre-tool-guard.mjs`, { kind: "managed", executable: true });
  addTemplate("common/hooks/post-edit-check.mjs", `${HARNESS_DIR}/hooks/post-edit-check.mjs`, { kind: "managed", executable: true });
  addTemplate("common/hooks/stop-gate.mjs", `${HARNESS_DIR}/hooks/stop-gate.mjs`, { kind: "managed", executable: true });
  addTemplate("common/hooks/staged-guard.mjs", `${HARNESS_DIR}/hooks/staged-guard.mjs`, { kind: "managed", executable: true });
  addTemplate("common/hooks/rules-drift-check.mjs", `${HARNESS_DIR}/hooks/rules-drift-check.mjs`, { kind: "managed", executable: true });
  addTemplate("common/git-hooks/pre-commit", `${HARNESS_DIR}/git-hooks/pre-commit`, { kind: "managed", executable: true });
  addTemplate("common/git-hooks/pre-push", `${HARNESS_DIR}/git-hooks/pre-push`, { kind: "managed", executable: true });
  addTemplate("dual-core/scripts/cross-review.mjs", `${HARNESS_DIR}/scripts/cross-review.mjs`, { kind: "managed", executable: true });
  addTemplate("dual-core/HARNESS_GUIDE.md", `${HARNESS_DIR}/HARNESS_GUIDE.md`, { kind: "managed" });
  addTemplate("common/harness-gitignore", `${HARNESS_DIR}/.gitignore`, { kind: "seed" });

  // Preset 2: Ralph Factory
  if (modeId === "ralph-factory" || modeId === "enterprise-platform") {
    addTemplate("ralph-factory/PROMPT.loop.md.tmpl", `${HARNESS_DIR}/PROMPT.loop.md`, { kind: "seed" });
    addTemplate("ralph-factory/SPRINT_CONTRACT.md.tmpl", `${HARNESS_DIR}/SPRINT_CONTRACT.md`, { kind: "seed" });
    addTemplate("ralph-factory/sandbox/Dockerfile.sandbox", `${HARNESS_DIR}/sandbox/Dockerfile.sandbox`, { kind: "seed" });
    addTemplate("ralph-factory/sandbox/docker-compose.sandbox.yml", `${HARNESS_DIR}/sandbox/docker-compose.sandbox.yml`, { kind: "seed" });
    addTemplate("ralph-factory/sandbox/run-sandbox-loop.sh", `${HARNESS_DIR}/sandbox/run-sandbox-loop.sh`, { kind: "managed", executable: true });
  }

  // Preset 3: Enterprise Platform
  if (modeId === "enterprise-platform") {
    addTemplate("enterprise-platform/governance/policy.json", `${HARNESS_DIR}/governance/policy.json`, { kind: "seed" });
    addTemplate("enterprise-platform/governance/mcp-gateway.template.json", `${HARNESS_DIR}/governance/mcp-gateway.template.json`, { kind: "seed" });
    addTemplate("enterprise-platform/ci/agentlock-harness-gate.yml", ".github/workflows/agentlock-harness-gate.yml", { kind: "seed" });

    const lockEntries = skills.map((name) => {
      const rel = `.agents/skills/${name}/SKILL.md`;
      return {
        name,
        path: rel,
        sha256: sha256(files.get(rel).content),
        source: `agentlock-harness-v3.2-${locale}`,
      };
    });
    const policyText =
      locale === "en-US"
        ? "Pin every skill with SHA-256 checksums; reject unverified floating branches to prevent prompt supply-chain poisoning."
        : "所有技能必须锁定 SHA-256 校验和，禁止拉取未核验浮动分支以防提示词供应链投毒。";
    const lockJson =
      JSON.stringify({ lockfileVersion: 1, policy: policyText, skills: lockEntries }, null, 2) + "\n";
    files.set(`${HARNESS_DIR}/governance/skills-lock.json`, { content: lockJson, kind: "managed", executable: false });
  }

  return files;
}

export function applyHarnessFiles(
  targetRoot,
  modeId,
  vars,
  { locale = "zh-CN", hosts = VALID_HOSTS, includeSkills = true, includeStarterRules = true, write = false, update = false, force = false } = {}
) {
  const manifestPath = path.join(targetRoot, HARNESS_MANIFEST_FILE);
  const prevManifest =
    update && fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf-8")) : null;

  const mergedHosts = [...new Set([...(prevManifest?.hosts || []), ...(hosts || VALID_HOSTS)])];
  const effectiveHosts = update && prevManifest?.hosts ? mergedHosts : hosts || VALID_HOSTS;

  const desired = collectHarnessFiles(modeId, vars, locale, effectiveHosts, { includeSkills, includeStarterRules });
  const actions = [];
  const conflicts = [];
  const nextFilesManifest = { ...(prevManifest?.files || {}) };

  for (const [relPath, spec] of desired.entries()) {
    const absPath = assertSafeDestination(targetRoot, relPath);
    const exists = fs.existsSync(absPath);

    if (!exists) {
      const desiredHash = sha256(spec.content);
      actions.push({ path: relPath, action: "create", kind: spec.kind, content: spec.content, executable: spec.executable, hash: desiredHash });
      nextFilesManifest[relPath] = { kind: spec.kind === "merge-config" ? "seed" : spec.kind, sha256: desiredHash };
      continue;
    }

    const currentContent = fs.readFileSync(absPath, "utf-8");
    const currentHash = sha256(currentContent);

    if (spec.kind === "merge-config" && update && !force) {
      try {
        const existingJson = JSON.parse(currentContent);
        const merged = {
          ...existingJson,
          schemaVersion: "3.2",
          mode: modeId,
          profile: vars.PROFILE_ID || existingJson.profile,
          locale: locale || existingJson.locale,
          hosts: effectiveHosts,
        };
        const mergedStr = JSON.stringify(merged, null, 2) + "\n";
        const mergedHash = sha256(mergedStr);
        if (mergedHash === currentHash) {
          actions.push({ path: relPath, action: "unchanged", kind: "seed", hash: currentHash });
        } else {
          actions.push({ path: relPath, action: "update", kind: "seed", content: mergedStr, executable: false, hash: mergedHash });
        }
        nextFilesManifest[relPath] = { kind: "seed", sha256: mergedHash };
        continue;
      } catch {
        conflicts.push({ path: relPath, reason: "invalid-existing-json" });
        actions.push({ path: relPath, action: "conflict", kind: "seed" });
        continue;
      }
    }

    const desiredHash = sha256(spec.content);
    if (currentHash === desiredHash) {
      actions.push({ path: relPath, action: "unchanged", kind: spec.kind, hash: desiredHash });
      nextFilesManifest[relPath] = { kind: spec.kind === "merge-config" ? "seed" : spec.kind, sha256: desiredHash };
      continue;
    }

    if ((spec.kind === "seed" || spec.kind === "merge-config") && !force) {
      actions.push({ path: relPath, action: "keep-seed", kind: "seed", hash: currentHash });
      nextFilesManifest[relPath] = prevManifest?.files?.[relPath] || { kind: "seed", sha256: currentHash };
      continue;
    }

    const prevEntry = prevManifest?.files?.[relPath];
    if (force || (update && prevEntry && prevEntry.kind === "managed" && prevEntry.sha256 === currentHash)) {
      actions.push({ path: relPath, action: "update", kind: spec.kind, content: spec.content, executable: spec.executable, hash: desiredHash });
      nextFilesManifest[relPath] = { kind: spec.kind, sha256: desiredHash };
    } else {
      conflicts.push({ path: relPath, reason: prevEntry ? "locally-modified-managed-asset" : "untracked-existing-file" });
      actions.push({ path: relPath, action: "conflict", kind: spec.kind });
    }
  }

  const writtenFiles = [];
  if (write && conflicts.length === 0 && desired.size > 0) {
    for (const item of actions) {
      if (item.action === "create" || item.action === "update") {
        const absPath = assertSafeDestination(targetRoot, item.path);
        atomicWrite(absPath, item.content, { executable: item.executable });
        writtenFiles.push(item.path);
      }
    }
    const manifestObj = {
      version: 2,
      schemaVersion: "3.2",
      locale,
      mode: modeId,
      hosts: effectiveHosts,
      files: Object.fromEntries(Object.entries(nextFilesManifest).sort(([a], [b]) => (a < b ? -1 : 1))),
    };
    const manifestStr = JSON.stringify(manifestObj, null, 2) + "\n";
    const safeManifest = assertSafeDestination(targetRoot, HARNESS_MANIFEST_FILE);
    if (!fs.existsSync(safeManifest) || fs.readFileSync(safeManifest, "utf-8") !== manifestStr) {
      atomicWrite(safeManifest, manifestStr);
      writtenFiles.push(HARNESS_MANIFEST_FILE);
    }
  }

  return {
    mode: modeId,
    locale,
    hosts: effectiveHosts,
    write,
    conflicts,
    actions: actions.map(({ content, ...rest }) => rest),
    writtenFiles,
  };
}
