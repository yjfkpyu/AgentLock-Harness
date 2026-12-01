import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "../bin/agentlock-harness.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("parseArgs handles boolean flags, positional targets, and hooks subcommands cleanly", () => {
  const a = parseArgs(["init", "--dry-run", "./my-dir", "--hosts", "claude,codex", "--install-git-hooks", "-y"]);
  assert.equal(a.command, "init");
  assert.equal(a.flags.dryRun, true);
  assert.equal(a.flags.target, "./my-dir");
  assert.equal(a.flags.hosts, "claude,codex");
  assert.equal(a.flags.installGitHooks, true);
  assert.equal(a.flags.yes, true);

  const b = parseArgs(["hooks", "install", "./repo-dir", "--dry-run"]);
  assert.equal(b.command, "hooks");
  assert.equal(b.flags.hooksAction, "install");
  assert.equal(b.flags.target, "./repo-dir");
  assert.equal(b.flags.dryRun, true);
});

test("v2.1 init docs-only preserves pure v1 behavior with zero harness files", () => {
  const dir = makeTmpDir("alh-v21-docs-");
  try {
    const res = spawnSync(
      process.execPath,
      [CLI, "init", dir, "--mode", "docs-only", "--profile", "minimal", "--yes"],
      { encoding: "utf-8" }
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.ok(fs.existsSync(path.join(dir, "AGENTS.md")));
    assert.ok(fs.existsSync(path.join(dir, ".agentlock.json")));
    assert.ok(!fs.existsSync(path.join(dir, "agentlock-harness.json")));

    const verify = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("v2.1 init generates all three multi-host native adapters (Claude, Codex, Gemini) in en-US and passes verify", () => {
  const dir = makeTmpDir("alh-v21-multihost-");
  try {
    const res = spawnSync(
      process.execPath,
      [CLI, "init", dir, "--mode", "dual-core", "--profile", "cli-tool", "--hosts", "all", "--locale", "en-US", "-y"],
      { encoding: "utf-8" }
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.ok(fs.existsSync(path.join(dir, "CLAUDE.md")));
    assert.ok(fs.existsSync(path.join(dir, ".claude/settings.json")));
    assert.ok(fs.existsSync(path.join(dir, ".codex/config.toml")));
    assert.ok(fs.existsSync(path.join(dir, "GEMINI.md")));
    assert.ok(fs.existsSync(path.join(dir, ".gemini/settings.json")));

    const geminiMd = fs.readFileSync(path.join(dir, "GEMINI.md"), "utf-8");
    assert.ok(geminiMd.includes("Thin host entrypoint for Gemini CLI"), "GEMINI.md should be localized to en-US");
    const codexToml = fs.readFileSync(path.join(dir, ".codex/config.toml"), "utf-8");
    assert.ok(codexToml.includes('sandbox_mode = "workspace-write"'));

    const verify = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("v2.1 selective --hosts codex,gemini omits Claude files and still passes verify", () => {
  const dir = makeTmpDir("alh-v21-selective-");
  try {
    const res = spawnSync(
      process.execPath,
      [CLI, "init", dir, "--mode", "dual-core", "--hosts", "codex,gemini", "-y"],
      { encoding: "utf-8" }
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.ok(!fs.existsSync(path.join(dir, "CLAUDE.md")));
    assert.ok(!fs.existsSync(path.join(dir, ".claude/settings.json")));
    assert.ok(fs.existsSync(path.join(dir, ".codex/config.toml")));
    assert.ok(fs.existsSync(path.join(dir, "GEMINI.md")));
    assert.ok(fs.existsSync(path.join(dir, ".gemini/settings.json")));

    const verify = spawnSync(process.execPath, [CLI, "verify", dir], { encoding: "utf-8" });
    assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("v2.1 dual-mode CLI routing uses read-only flags for review and write flags for ralph", () => {
  const dir = makeTmpDir("alh-v21-routing-");
  try {
    spawnSync(process.execPath, [CLI, "init", dir, "--mode", "ralph-factory", "--primary", "codex", "--reviewer", "claude", "-y"]);

    const revCodex = spawnSync(process.execPath, [CLI, "review", dir, "--reviewer", "codex", "--dry-run"], { encoding: "utf-8" });
    assert.equal(revCodex.status, 0, revCodex.stdout + revCodex.stderr);
    assert.ok(revCodex.stdout.includes("--sandbox read-only"), revCodex.stdout);

    const revClaude = spawnSync(process.execPath, [CLI, "review", dir, "--reviewer", "claude", "--dry-run"], { encoding: "utf-8" });
    assert.equal(revClaude.status, 0, revClaude.stdout + revClaude.stderr);
    assert.ok(revClaude.stdout.includes("--permission-mode plan"), revClaude.stdout);

    const ralphCodex = spawnSync(process.execPath, [CLI, "ralph", dir, "--agent", "codex", "--dry-run"], { encoding: "utf-8" });
    assert.equal(ralphCodex.status, 0, ralphCodex.stdout + ralphCodex.stderr);
    assert.ok(ralphCodex.stdout.includes("--approve-for-me") || ralphCodex.stdout.includes("--full-auto"), ralphCodex.stdout);

    const ralphGemini = spawnSync(process.execPath, [CLI, "ralph", dir, "--agent", "gemini", "--dry-run"], { encoding: "utf-8" });
    assert.equal(ralphGemini.status, 0, ralphGemini.stdout + ralphGemini.stderr);
    assert.ok(ralphGemini.stdout.includes("--approval-mode auto_edit"), ralphGemini.stdout);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("v2.1 pre-tool-guard blocks both Claude Code and Gemini CLI dangerous payloads + enterprise policy.json", () => {
  const dir = makeTmpDir("alh-v21-guard-");
  try {
    spawnSync(process.execPath, [CLI, "init", dir, "--mode", "enterprise-platform", "-y"]);
    const guard = path.join(dir, ".agentlock-harness/hooks/pre-tool-guard.mjs");

    // Gemini CLI BeforeTool shell payload
    const geminiShell = spawnSync(process.execPath, [guard], {
      cwd: dir,
      input: JSON.stringify({ tool_name: "run_shell_command", args: { command: "git   push --force origin main" } }),
      encoding: "utf-8",
    });
    assert.equal(geminiShell.status, 2);

    // Gemini CLI BeforeTool write_file payload hitting policy.json
    const geminiPolicy = spawnSync(process.execPath, [guard], {
      cwd: dir,
      input: JSON.stringify({ tool_name: "write_file", args: { path: "migrations/001.sql" } }),
      encoding: "utf-8",
    });
    assert.equal(geminiPolicy.status, 2);

    // Claude Code Write payload with approval env succeeds
    const approved = spawnSync(process.execPath, [guard], {
      cwd: dir,
      env: { ...process.env, AGENTLOCK_HARNESS_HUMAN_APPROVED: "1" },
      input: JSON.stringify({ tool_name: "Edit", tool_input: { file_path: "migrations/001.sql" } }),
      encoding: "utf-8",
    });
    assert.equal(approved.status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("v2.1 universal Git hooks install/status/uninstall and staged-guard blocks .env commits", () => {
  const dir = makeTmpDir("alh-v21-githooks-");
  try {
    const gitInit = spawnSync("git", ["init"], { cwd: dir, encoding: "utf-8" });
    assert.equal(gitInit.status, 0);

    const initRes = spawnSync(
      process.execPath,
      [CLI, "init", dir, "--mode", "dual-core", "--install-git-hooks", "-y"],
      { encoding: "utf-8" }
    );
    assert.equal(initRes.status, 0, initRes.stdout + initRes.stderr);

    const statusOn = spawnSync(process.execPath, [CLI, "hooks", "status", dir], { encoding: "utf-8" });
    assert.equal(statusOn.status, 0);
    assert.ok(statusOn.stdout.includes(".agentlock-harness/git-hooks"), statusOn.stdout);

    // Stage a protected .env file and run staged-guard.mjs
    fs.writeFileSync(path.join(dir, ".env"), "SECRET=123\n");
    spawnSync("git", ["add", ".env"], { cwd: dir });
    const stagedGuard = spawnSync(process.execPath, [path.join(dir, ".agentlock-harness/hooks/staged-guard.mjs")], {
      cwd: dir,
      encoding: "utf-8",
    });
    assert.equal(stagedGuard.status, 1, "staged-guard must block staged .env file");

    // Uninstall cleanly restores default hooksPath
    const uninstall = spawnSync(process.execPath, [CLI, "hooks", "uninstall", dir], { encoding: "utf-8" });
    assert.equal(uninstall.status, 0, uninstall.stdout + uninstall.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
