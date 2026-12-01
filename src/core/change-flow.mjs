/**
 * AgentLock Harness v2.3 — Lightweight Brownfield Change Workflow
 *
 * Absorbs OpenSpec's spec-delta + archive ergonomics with minimal ceremony (only 2 files per change):
 *   - `.agentlock-harness/changes/<slug>/delta.md`       (Added / Modified / Removed + impacted paths)
 *   - `.agentlock-harness/changes/<slug>/acceptance.md`  (Verifiable AC checklist + exact commands)
 *
 * Archiving strictly checks acceptance completion & linked DAG tasks before moving to
 * `.agentlock-harness/changes/archive/<YYYY-MM-DD>-<slug>/` and outputs a clean sync snippet
 * without silently mutating user-owned specs or SESSION.md.
 */
import fs from "node:fs";
import path from "node:path";
import { assertSafeDestination, HARNESS_DIR } from "./harness-writer.mjs";
import { readLedger } from "./task-ledger.mjs";
import { recordEvent } from "./audit.mjs";

export const CHANGES_DIR_REL = `${HARNESS_DIR}/changes`;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;

export function validateSlug(slug) {
  const clean = String(slug || "").trim().toLowerCase();
  if (!SLUG_RE.test(clean) || clean === "archive") {
    throw new Error(`Invalid change slug "${slug}". Use 2–49 lowercase letters, digits, or hyphens (and not "archive").`);
  }
  return clean;
}

function renderDeltaTemplate(slug, title, locale) {
  const today = new Date().toISOString().slice(0, 10);
  if (locale === "en-US") {
    return [
      "---",
      `slug: ${slug}`,
      "status: Active",
      `created: ${today}`,
      "---",
      "",
      `# Change Delta: ${title || slug}`,
      "",
      "## Summary & Non-Goals",
      "",
      "- **Goal**: TBD",
      "- **Explicit Non-Goals**: TBD",
      "",
      "## Specification Delta",
      "",
      "### Added",
      "- (New interfaces, behaviors, or constraints)",
      "",
      "### Modified",
      "- (Changes to existing contracts or behaviors)",
      "",
      "### Removed",
      "- (Deprecated or removed paths/flags)",
      "",
      "## Impacted Paths & Canonical Docs to Sync on Archive",
      "",
      "- Code paths: `src/`",
      "- Canonical specs to sync: `docs/00-context.md`",
      "",
    ].join("\n");
  }
  return [
    "---",
    `slug: ${slug}`,
    "status: Active",
    `created: ${today}`,
    "---",
    "",
    `# 变更增量说明 (Delta): ${title || slug}`,
    "",
    "## 目标与明确非目标",
    "",
    "- **变更目标**：待填写",
    "- **明确非目标**：待填写（防止范围蔓延）",
    "",
    "## 规范增量 (Spec Delta)",
    "",
    "### 新增 (Added)",
    "- （新增的接口、行为或不变式）",
    "",
    "### 修改 (Modified)",
    "- （对既有契约或行为的调整）",
    "",
    "### 移除 (Removed)",
    "- （废弃或删除的路径、参数与旧逻辑）",
    "",
    "## 受影响路径与归档同步目标",
    "",
    "- 受影响代码路径：`src/`",
    "- 归档后需同步的正式规范：`docs/00-context.md`",
    "",
  ].join("\n");
}

function renderAcceptanceTemplate(slug, title, locale) {
  if (locale === "en-US") {
    return [
      `# Acceptance Criteria: ${title || slug}`,
      "",
      "> Check off each `[x]` item ONLY after observing real execution output. `alh change archive` verifies zero unchecked boxes.",
      "",
      "## Verifiable Checklist",
      "",
      "- [ ] **AC-01**: Core behavior verified through the active public entrypoint",
      "- [ ] **AC-02**: Edge/error paths covered by automated tests",
      "- [ ] **AC-03**: Lint, typecheck, and `alh verify` pass with zero errors",
      "",
      "## Verification Evidence",
      "",
      "- Commands & results: TBD",
      "",
    ].join("\n");
  }
  return [
    `# 验收标准 (Acceptance): ${title || slug}`,
    "",
    "> 仅在真实执行并观测到通过结果后勾选 `[x]`；执行 `alh change archive` 前将自动校验全部条目已关闭。",
    "",
    "## 可验证验收清单",
    "",
    "- [ ] **AC-01**：核心行为已从真实公共入口端到端验证通过",
    "- [ ] **AC-02**：关键异常与边界路径已补充自动化测试",
    "- [ ] **AC-03**：静态检查、单元测试与 `alh verify` 全部零错误通过",
    "",
    "## 验证回执指针",
    "",
    "- 实际命令与结果摘要：待填写",
    "",
  ].join("\n");
}

export function createChange(targetRoot, slug, { title = "", locale = "zh-CN" } = {}) {
  const cleanSlug = validateSlug(slug);
  const absRoot = path.resolve(targetRoot);
  const changeRel = `${CHANGES_DIR_REL}/${cleanSlug}`;
  const changeAbs = assertSafeDestination(absRoot, changeRel);

  if (fs.existsSync(changeAbs)) {
    throw new Error(`Change "${cleanSlug}" already exists at ${changeRel}`);
  }

  const deltaAbs = assertSafeDestination(absRoot, `${changeRel}/delta.md`);
  const accAbs = assertSafeDestination(absRoot, `${changeRel}/acceptance.md`);
  fs.mkdirSync(changeAbs, { recursive: true });
  fs.writeFileSync(deltaAbs, renderDeltaTemplate(cleanSlug, title, locale), { encoding: "utf-8", flag: "wx" });
  fs.writeFileSync(accAbs, renderAcceptanceTemplate(cleanSlug, title, locale), { encoding: "utf-8", flag: "wx" });

  recordEvent(absRoot, { source: "change", action: "new", detail: cleanSlug });
  return {
    slug: cleanSlug,
    dir: changeRel,
    files: [`${changeRel}/delta.md`, `${changeRel}/acceptance.md`],
  };
}

export function inspectChange(targetRoot, slug) {
  const cleanSlug = validateSlug(slug);
  const absRoot = path.resolve(targetRoot);
  const changeRel = `${CHANGES_DIR_REL}/${cleanSlug}`;
  const changeAbs = assertSafeDestination(absRoot, changeRel);

  if (!fs.existsSync(changeAbs) || !fs.statSync(changeAbs).isDirectory()) {
    throw new Error(`Active change "${cleanSlug}" not found at ${changeRel}`);
  }

  const deltaPath = path.join(changeAbs, "delta.md");
  const accPath = path.join(changeAbs, "acceptance.md");
  const hasDelta = fs.existsSync(deltaPath);
  const hasAcceptance = fs.existsSync(accPath);

  let openAC = 0;
  let doneAC = 0;
  if (hasAcceptance) {
    const text = fs.readFileSync(accPath, "utf-8");
    openAC = (text.match(/^- \[ \]/gm) || []).length;
    doneAC = (text.match(/^- \[x\]/gim) || []).length;
  }

  const ledger = readLedger(absRoot);
  const linkedTasks = ledger.tasks.filter((t) => t.change === cleanSlug);
  const openTasks = linkedTasks.filter((t) => t.status !== "done");

  const issues = [];
  if (!hasDelta) issues.push("Missing delta.md");
  if (!hasAcceptance) issues.push("Missing acceptance.md");
  if (hasAcceptance && doneAC === 0 && openAC === 0) issues.push("acceptance.md has no verifiable checklist items");
  if (openAC > 0) issues.push(`${openAC} acceptance checklist item(s) still unchecked`);
  if (openTasks.length > 0) issues.push(`${openTasks.length} linked DAG task(s) not done: ${openTasks.map((t) => t.id).join(", ")}`);

  return {
    slug: cleanSlug,
    dir: changeRel,
    readyToArchive: issues.length === 0,
    acceptance: { done: doneAC, open: openAC },
    linkedTasks: { total: linkedTasks.length, open: openTasks.length, ids: linkedTasks.map((t) => t.id) },
    issues,
  };
}

export function listChanges(targetRoot, { includeArchived = false } = {}) {
  const absRoot = path.resolve(targetRoot);
  const baseDir = path.join(absRoot, CHANGES_DIR_REL);
  if (!fs.existsSync(baseDir)) return { active: [], archived: [] };

  const active = fs
    .readdirSync(baseDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== "archive" && SLUG_RE.test(e.name))
    .map((e) => inspectChange(absRoot, e.name))
    .sort((a, b) => (a.slug < b.slug ? -1 : 1));

  let archived = [];
  const archDir = path.join(baseDir, "archive");
  if (includeArchived && fs.existsSync(archDir)) {
    archived = fs
      .readdirSync(archDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => ({ name: e.name, dir: `${CHANGES_DIR_REL}/archive/${e.name}` }))
      .sort((a, b) => (a.name < b.name ? -1 : 1));
  }

  return { active, archived };
}


function extractVerifiedDeltaSummary(deltaText) {
  const placeholderRe = /^(?:TBD|待填写|\(New interfaces|\(Changes to|\(Deprecated|（新增的|（对既有|（废弃或)/i;
  const lines = String(deltaText || "").split(/\r?\n/);
  let goal = "";
  const bullets = [];
  for (const raw of lines) {
    const line = raw.trim();
    const gm = line.match(/^-\s+\*\*(?:Goal|变更目标)\*\*[：:]\s*(.+)$/);
    if (gm) {
      const val = gm[1].trim();
      if (val && !placeholderRe.test(val)) goal = val;
      continue;
    }
    if (line.startsWith("- ") && !line.startsWith("- **") && !line.startsWith("- Code paths") && !line.startsWith("- Canonical specs") && !line.startsWith("- 受影响代码路径") && !line.startsWith("- 归档后需同步")) {
      const item = line.slice(2).trim();
      if (item && !placeholderRe.test(item)) bullets.push(item);
    }
  }
  return { goal, bullets: bullets.slice(0, 6) };
}

function crystallizeSpecFromChange(absRoot, slug, archivedRel, deltaText, dateStr) {
  const specCandidates = ["docs/06-dev-guide/SPEC.md", "SPEC.md", "docs/SPEC.md"];
  let specRel = specCandidates.find((rel) => fs.existsSync(path.join(absRoot, rel))) || "docs/06-dev-guide/SPEC.md";
  const specAbs = assertSafeDestination(absRoot, specRel);
  const { goal, bullets } = extractVerifiedDeltaSummary(deltaText);

  if (!fs.existsSync(specAbs)) {
    fs.mkdirSync(path.dirname(specAbs), { recursive: true });
    const seed = [
      "---",
      "status: Current",
      "owner: project-owner",
      `last_verified: ${dateStr}`,
      "---",
      "",
      "# Project Engineering Specification (SPEC)",
      "",
      "> Automatically initialized and crystallized from verified `alh change` archives. Keep only verified behavioral contracts and invariants.",
      "",
      "## Verified Change Specifications",
      "",
    ].join("\n");
    fs.writeFileSync(specAbs, seed, "utf-8");
  }

  let existing = fs.readFileSync(specAbs, "utf-8");
  if (existing.includes(archivedRel)) {
    return specRel;
  }

  if (/^last_verified:\s*\d{4}-\d{2}-\d{2}\s*$/m.test(existing)) {
    existing = existing.replace(/^last_verified:\s*\d{4}-\d{2}-\d{2}\s*$/m, `last_verified: ${dateStr}`);
  }

  const entryLines = [
    "",
    `### ${dateStr} · ${slug}`,
    "",
    `- **Archive**: \`${archivedRel}\``,
    ...(goal ? [`- **Contract Goal**: ${goal}`] : []),
    ...bullets.map((b) => `- ${b}`),
    "",
  ];
  if (!/##\s+(?:Verified Change Specifications|已验证变更沉淀)/.test(existing)) {
    existing = existing.trimEnd() + "\n\n## Verified Change Specifications\n";
  }
  fs.writeFileSync(specAbs, existing.trimEnd() + "\n" + entryLines.join("\n"), "utf-8");
  return specRel;
}

export function archiveChange(targetRoot, slug, { force = false, syncSpec = true } = {}) {
  const status = inspectChange(targetRoot, slug);
  if (!status.readyToArchive && !force) {
    throw new Error(`Change "${status.slug}" is not ready to archive: ${status.issues.join("; ")}`);
  }

  const absRoot = path.resolve(targetRoot);
  const srcAbs = assertSafeDestination(absRoot, status.dir);
  const datePrefix = new Date().toISOString().slice(0, 10);
  let destRel = `${CHANGES_DIR_REL}/archive/${datePrefix}-${status.slug}`;
  let destAbs = assertSafeDestination(absRoot, destRel);

  // Avoid collision if archiving same slug twice on same date
  let suffix = 2;
  while (fs.existsSync(destAbs)) {
    destRel = `${CHANGES_DIR_REL}/archive/${datePrefix}-${status.slug}-${suffix++}`;
    destAbs = assertSafeDestination(absRoot, destRel);
  }

  // Update status in delta.md to Archived before moving
  const deltaPath = path.join(srcAbs, "delta.md");
  let deltaContent = "";
  if (fs.existsSync(deltaPath)) {
    deltaContent = fs.readFileSync(deltaPath, "utf-8").replace(/^status:\s*Active\s*$/m, "status: Archived");
    fs.writeFileSync(deltaPath, deltaContent, "utf-8");
  }

  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  fs.renameSync(srcAbs, destAbs);

  let syncedSpec = null;
  if (syncSpec !== false) {
    syncedSpec = crystallizeSpecFromChange(absRoot, status.slug, destRel, deltaContent, datePrefix);
  }

  recordEvent(absRoot, { source: "change", action: "archive", detail: `${status.slug} -> ${destRel}${syncedSpec ? ` (spec:${syncedSpec})` : ""}` });

  return {
    slug: status.slug,
    archivedTo: destRel,
    syncedSpec,
    forced: Boolean(force && !status.readyToArchive),
    syncReminder: syncedSpec
      ? `Change "${status.slug}" archived to ${destRel} and crystallized into ${syncedSpec}. Replace-update SESSION.md if needed.`
      : `Change "${status.slug}" archived to ${destRel}. Sync impacted canonical specs and replace-update SESSION.md if needed.`,
  };
}
