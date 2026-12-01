/**
 * AgentLock Harness — Deterministic Working-Tree Doc-Code Drift Detector
 *
 * Maps uncommitted/staged code edits via v1 `doc-map.mjs` (`code_refs` / `code_owns`)
 * to Current documents that have NOT been updated alongside those code changes.
 * Zero third-party dependencies, strictly read-only.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { REPO_ROOT } from "./harness-writer.mjs";

function isCodeFile(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  if (norm.startsWith(".agentlock-harness/") || norm.startsWith("docs/") || norm.startsWith(".github/")) return false;
  if (/\.(?:md|txt|json|lock|yaml|yml|toml)$/i.test(norm)) return false;
  return true;
}

export function getDirtyRepoFiles(targetRoot) {
  const root = path.resolve(targetRoot);
  if (!fs.existsSync(path.join(root, ".git"))) return [];
  const res = spawnSync("git", ["status", "--porcelain", "-uall"], {
    cwd: root,
    encoding: "utf-8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.status !== 0) return [];
  const files = new Set();
  for (const rawLine of (res.stdout || "").split(/\r?\n/)) {
    if (rawLine.length < 4) continue;
    let filePart = rawLine.slice(3).trim();
    if (filePart.includes(" -> ")) filePart = filePart.split(" -> ").pop().trim();
    if (filePart.startsWith('"') && filePart.endsWith('"')) filePart = filePart.slice(1, -1);
    if (filePart) files.add(filePart.replace(/\\/g, "/"));
  }
  return [...files].sort();
}

export async function detectWorkingTreeDocDrift(targetRoot, { changedFiles = null } = {}) {
  const root = path.resolve(targetRoot);
  const hasDocsConfig = fs.existsSync(path.join(root, "docs.config.json"));
  if (!hasDocsConfig) {
    return { checked: false, changedCodeFiles: [], staleDocs: [] };
  }

  const dirty = Array.isArray(changedFiles) ? changedFiles : getDirtyRepoFiles(root);
  const changedSet = new Set(dirty.map((f) => f.replace(/\\/g, "/")));
  const changedCodeFiles = dirty.filter(isCodeFile);
  if (changedCodeFiles.length === 0) {
    return { checked: true, changedCodeFiles: [], staleDocs: [] };
  }

  // Only pass paths that still exist or are valid relative paths inside root
  const mapModPath = fs.existsSync(path.join(root, "scripts/doc-map.mjs"))
    ? path.join(root, "scripts/doc-map.mjs")
    : path.join(REPO_ROOT, "templates/zh-CN/scripts/doc-map.mjs");

  let rows = [];
  try {
    const { documentMap } = await import(pathToFileURL(mapModPath).href);
    rows = documentMap(root, changedCodeFiles);
  } catch {
    return { checked: false, changedCodeFiles, staleDocs: [] };
  }

  // Group matched Current docs that were NOT also edited in the working tree
  const byDoc = new Map();
  for (const row of rows) {
    if (row.status !== "Current") continue;
    if (changedSet.has(row.document)) continue;
    if (!byDoc.has(row.document)) {
      byDoc.set(row.document, { document: row.document, patterns: new Set(), matchedCodeFiles: new Set() });
    }
    const entry = byDoc.get(row.document);
    entry.patterns.add(row.pattern);
    for (const m of row.matches || []) entry.matchedCodeFiles.add(m);
  }

  const staleDocs = [...byDoc.values()]
    .map((e) => ({
      document: e.document,
      patterns: [...e.patterns].sort(),
      matchedCodeFiles: [...e.matchedCodeFiles].sort(),
    }))
    .sort((a, b) => a.document.localeCompare(b.document));

  return {
    checked: true,
    changedCodeFiles,
    staleDocs,
  };
}
