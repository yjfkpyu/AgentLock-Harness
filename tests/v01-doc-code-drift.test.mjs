import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { detectWorkingTreeDocDrift } from "../src/core/doc-drift.mjs";
import { getHealthSnapshot } from "../src/ui/service.mjs";

const CLI = path.resolve(process.cwd(), "bin/agentlock-harness.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function git(cwd, args) {
  const res = spawnSync("git", args, { cwd, encoding: "utf-8", env: cleanEnv() });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr || res.stdout}`);
  return (res.stdout || "").trim();
}

function createMappedGitRepo(prefix) {
  const dir = makeTmpDir(prefix);
  const init = spawnSync(
    process.execPath,
    [CLI, "init", dir, "--mode", "dual-core", "--profile", "minimal", "--hosts", "codex", "--locale", "en-US", "-y", "--skip-env-check"],
    { encoding: "utf-8", env: cleanEnv() }
  );
  assert.equal(init.status, 0, init.stdout + init.stderr);

  // Promote freshly scaffolded entry templates from Draft -> clean Current so baseline passes `alh verify --strict`
  for (const rel of ["AGENTS.md", "SESSION.md", "docs/00-context.md", "docs/README.md"]) {
    const abs = path.join(dir, rel);
    if (!fs.existsSync(abs)) continue;
    let body = fs.readFileSync(abs, "utf-8");
    body = body.replace(/^status:\s*Draft$/m, "status: Current");
    if (/^last_verified:/m.test(body)) {
      body = body.replace(/^last_verified:.*$/m, "last_verified: 2026-12-01");
    } else {
      body = body.replace(/^status:\s*Current$/m, "status: Current\nlast_verified: 2026-12-01");
    }
    body = body.replace(/\{\{[^}]+\}\}/g, "billing-service");
    body = body.replace(/\b(TBD|TODO|FIXME)\b/g, "done");
    fs.writeFileSync(abs, body, "utf-8");
  }

  // Add a real Current spec with code_refs mapped to src/billing/**
  fs.mkdirSync(path.join(dir, "docs/04-design"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src/billing"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src/misc"), { recursive: true });

  fs.writeFileSync(
    path.join(dir, "docs/04-design/billing.md"),
    [
      "---",
      "title: Billing Refund Contract",
      "status: Current",
      "owner: billing-team",
      "last_verified: 2026-12-01",
      "code_refs:",
      "  - src/billing/**",
      "---",
      "",
      "# Billing Refund Contract",
      "",
      "- Default refund idempotency window: 30 seconds.",
      "- Refunds require a non-empty orderId.",
      "",
    ].join("\n"),
    "utf-8"
  );
  fs.writeFileSync(
    path.join(dir, "src/billing/refund.mjs"),
    "export const REFUND_WINDOW_SEC = 30;\nexport function refund(orderId) { return Boolean(orderId); }\n",
    "utf-8"
  );
  fs.writeFileSync(path.join(dir, "src/misc/util.mjs"), "export const noop = () => true;\n", "utf-8");

  // Ensure commands.test is deterministic and fast
  const cfgPath = path.join(dir, "agentlock-harness.json");
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
  cfg.commands = { lint: "", typecheck: "", test: 'node -e "process.exit(0)"' };
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf-8");

  git(dir, ["init"]);
  git(dir, ["config", "user.name", "Test"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-m", "chore: initial baseline"]);
  return dir;
}

test("staged-guard.mjs emits 0-token doc-code drift advisory by default and hard-blocks when requireDocSyncOnMappedChanges=true", () => {
  const dir = createMappedGitRepo("alh-drift-staged-");
  try {
    // Edit mapped code without updating docs/04-design/billing.md
    fs.writeFileSync(
      path.join(dir, "src/billing/refund.mjs"),
      "export const REFUND_WINDOW_SEC = 60;\nexport function refund(orderId) { return Boolean(orderId); }\n",
      "utf-8"
    );
    git(dir, ["add", "src/billing/refund.mjs"]);

    const guard = path.join(dir, ".agentlock-harness/hooks/staged-guard.mjs");

    // 1. Default advisory mode: exit 0 + stderr warning + audit log
    const adv = spawnSync(process.execPath, [guard], { cwd: dir, encoding: "utf-8", env: cleanEnv() });
    assert.equal(adv.status, 0, adv.stdout + adv.stderr);
    assert.match(adv.stderr, /Doc-Code Drift Advisory/);
    assert.match(adv.stderr, /docs\/04-design\/billing\.md/);

    const eventsFile = path.join(dir, ".agentlock-harness/audit-logs/events.jsonl");
    const events = fs.readFileSync(eventsFile, "utf-8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(events.some((e) => e.source === "staged-guard" && e.action === "warn" && e.rule === "doc-code-drift"));

    // 2. Strict opt-in mode: requireDocSyncOnMappedChanges=true -> hard block (exit 1)
    const cfgPath = path.join(dir, "agentlock-harness.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    cfg.guardrails = { ...(cfg.guardrails || {}), requireDocSyncOnMappedChanges: true };
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf-8");

    const blk = spawnSync(process.execPath, [guard], { cwd: dir, encoding: "utf-8", env: cleanEnv() });
    assert.equal(blk.status, 1, "Strict mode must block commit when mapped Current doc is not staged");
    assert.match(blk.stderr, /Git Pre-Commit BLOCKED/);
    assert.match(blk.stderr, /docs\/04-design\/billing\.md/);

    // 3. One-time bypass via AGENTLOCK_HARNESS_SKIP_DOC_DRIFT=1
    const skip = spawnSync(process.execPath, [guard], {
      cwd: dir,
      encoding: "utf-8",
      env: cleanEnv({ AGENTLOCK_HARNESS_SKIP_DOC_DRIFT: "1" }),
    });
    assert.equal(skip.status, 0, skip.stdout + skip.stderr);

    // 4. Syncing the mapped doc clears the block cleanly
    const specPath = path.join(dir, "docs/04-design/billing.md");
    fs.writeFileSync(specPath, fs.readFileSync(specPath, "utf-8").replace("30 seconds", "60 seconds"), "utf-8");
    git(dir, ["add", "docs/04-design/billing.md"]);

    const synced = spawnSync(process.execPath, [guard], { cwd: dir, encoding: "utf-8", env: cleanEnv() });
    assert.equal(synced.status, 0, synced.stdout + synced.stderr);
    assert.doesNotMatch(synced.stderr, /Doc-Code Drift/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cross-review.mjs --dry-run resolves mapped Current specs via code_refs for spec-aware semantic diff auditing", () => {
  const dir = createMappedGitRepo("alh-drift-review-");
  try {
    const reviewerScript = path.join(dir, ".agentlock-harness/scripts/cross-review.mjs");

    // Edit unmapped utility file -> mappedSpecs=0
    fs.writeFileSync(path.join(dir, "src/misc/util.mjs"), "export const noop = () => false;\n", "utf-8");
    const unmapped = spawnSync(process.execPath, [reviewerScript, "--dry-run"], {
      cwd: dir,
      encoding: "utf-8",
      env: cleanEnv(),
    });
    assert.equal(unmapped.status, 0, unmapped.stdout + unmapped.stderr);
    assert.match(unmapped.stdout, /mappedSpecs=0\b/);

    // Edit mapped billing code -> mappedSpecs=1 (docs/04-design/billing.md)
    fs.writeFileSync(
      path.join(dir, "src/billing/refund.mjs"),
      "export const REFUND_WINDOW_SEC = 60;\nexport function refund(orderId) { return Boolean(orderId); }\n",
      "utf-8"
    );
    const mapped = spawnSync(process.execPath, [reviewerScript, "--dry-run"], {
      cwd: dir,
      encoding: "utf-8",
      env: cleanEnv(),
    });
    assert.equal(mapped.status, 0, mapped.stdout + mapped.stderr);
    assert.match(mapped.stdout, /mappedSpecs=1 \(docs\/04-design\/billing\.md\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("detectWorkingTreeDocDrift, alh verify (--strict), and alh ui health snapshot surface and clear live doc-code drift", async () => {
  const dir = createMappedGitRepo("alh-drift-verify-ui-");
  try {
    // Baseline clean repo -> 0 stale docs
    const cleanDrift = await detectWorkingTreeDocDrift(dir);
    assert.equal(cleanDrift.checked, true);
    assert.equal(cleanDrift.staleDocs.length, 0);

    // Edit mapped code in working tree without updating billing.md
    fs.writeFileSync(
      path.join(dir, "src/billing/refund.mjs"),
      "export const REFUND_WINDOW_SEC = 90;\nexport function refund(orderId) { return Boolean(orderId); }\n",
      "utf-8"
    );

    const dirtyDrift = await detectWorkingTreeDocDrift(dir);
    assert.equal(dirtyDrift.checked, true);
    assert.equal(dirtyDrift.staleDocs.length, 1);
    assert.equal(dirtyDrift.staleDocs[0].document, "docs/04-design/billing.md");
    assert.deepEqual(dirtyDrift.staleDocs[0].matchedCodeFiles, ["src/billing/refund.mjs"]);

    // alh verify warns (exit 0), alh verify --strict fails (exit 1)
    const verWarn = spawnSync(process.execPath, [CLI, "verify", dir], {
      encoding: "utf-8",
      env: cleanEnv(),
    });
    assert.equal(verWarn.status, 0, verWarn.stdout + verWarn.stderr);
    assert.match(verWarn.stdout, /\[doc-drift\].*docs\/04-design\/billing\.md/);

    const verStrict = spawnSync(process.execPath, [CLI, "verify", dir, "--strict"], {
      encoding: "utf-8",
      env: cleanEnv(),
    });
    assert.equal(verStrict.status, 1, "alh verify --strict must block on un-synced mapped Current doc");
    assert.match(verStrict.stdout + verStrict.stderr, /\[doc-drift\].*docs\/04-design\/billing\.md/);

    // alh ui health snapshot exposes docDrift and advisory diagnostic
    const health = await getHealthSnapshot(dir);
    assert.equal(health.docDrift.staleDocs.length, 1);
    assert.ok(
      health.diagnostics.advisory.some(
        (item) => item.category === "doc-drift" && item.message.includes("docs/04-design/billing.md")
      ),
      "UI health diagnostics must include a doc-drift advisory item"
    );

    // Update docs/04-design/billing.md -> drift clears everywhere
    const specPath = path.join(dir, "docs/04-design/billing.md");
    fs.writeFileSync(specPath, fs.readFileSync(specPath, "utf-8").replace("30 seconds", "90 seconds"), "utf-8");

    const cleared = await detectWorkingTreeDocDrift(dir);
    assert.equal(cleared.staleDocs.length, 0);

    const healthAfter = await getHealthSnapshot(dir);
    assert.equal(healthAfter.docDrift.staleDocs.length, 0);
    assert.ok(!healthAfter.diagnostics.advisory.some((item) => item.category === "doc-drift"));

    const verStrictAfter = spawnSync(process.execPath, [CLI, "verify", dir, "--strict"], {
      encoding: "utf-8",
      env: cleanEnv(),
    });
    assert.equal(verStrictAfter.status, 0, verStrictAfter.stdout + verStrictAfter.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
