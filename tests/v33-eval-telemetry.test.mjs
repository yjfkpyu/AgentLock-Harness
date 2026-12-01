import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  parseCodexTelemetry,
  parseClaudeTelemetry,
  parseGeminiTelemetry,
  aggregateTelemetry,
  formatTokenCount,
} from "../src/core/eval-telemetry.mjs";
import { buildAgentInvocation } from "../src/core/agent-runner.mjs";
import { materializeFixture, gradeFixture, renderMarkdownReport, computeArmSummaries } from "../src/core/eval-runner.mjs";
import { EVAL_CASES } from "../src/core/eval-fixtures.mjs";

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("parseCodexTelemetry parses Codex 0.172 JSONL usage, cache hits, tool calls, and errors", () => {
  const sampleJsonl = [
    JSON.stringify({ type: "thread.started", thread_id: "t1" }),
    JSON.stringify({ type: "item.completed", item: { id: "i1", type: "command_execution", command: "ls" } }),
    JSON.stringify({ type: "item.completed", item: { id: "i2", type: "file_change", path: "src/a.mjs" } }),
    JSON.stringify({ type: "item.completed", item: { id: "i3", type: "agent_message", text: "done" } }),
    JSON.stringify({
      type: "turn.completed",
      usage: { input_tokens: 20000, cached_input_tokens: 15000, output_tokens: 1200 },
    }),
  ].join("\n");

  const t = parseCodexTelemetry(sampleJsonl);
  assert.equal(t.available, true);
  assert.equal(t.inputTokens, 20000);
  assert.equal(t.cachedInputTokens, 15000);
  assert.equal(t.uncachedInputTokens, 5000);
  assert.equal(t.outputTokens, 1200);
  assert.equal(t.totalTokens, 21200);
  assert.equal(t.billableEquivTokens, 6200);
  assert.equal(t.cacheHitPct, 75);
  assert.equal(t.toolCalls, 2);
  assert.equal(t.turns, 1);
});

test("parseClaudeTelemetry normalizes exclusive Claude input_tokens + cache_creation + cache_read accurately", () => {
  const sample = JSON.stringify({
    type: "result",
    subtype: "success",
    num_turns: 4,
    total_cost_usd: 0.0425,
    usage: {
      input_tokens: 1500,
      cache_creation_input_tokens: 2500,
      cache_read_input_tokens: 16000,
      output_tokens: 900,
    },
  });

  const t = parseClaudeTelemetry(sample);
  assert.equal(t.available, true);
  assert.equal(t.inputTokens, 20000);
  assert.equal(t.cachedInputTokens, 16000);
  assert.equal(t.uncachedInputTokens, 4000);
  assert.equal(t.outputTokens, 900);
  assert.equal(t.totalTokens, 20900);
  assert.equal(t.billableEquivTokens, 4900);
  assert.equal(t.cacheHitPct, 80);
  assert.equal(t.turns, 4);
  assert.equal(t.costUsd, 0.0425);
});

test("parseGeminiTelemetry sums multi-model stats tokens and tool calls cleanly", () => {
  const sample = JSON.stringify({
    response: "Fixed",
    stats: {
      models: {
        "gemini-2.5-pro": {
          api: { totalRequests: 3 },
          tokens: { prompt: 10000, candidates: 600, cached: 6000, thoughts: 400, total: 11000 },
        },
      },
      tools: { totalCalls: 5, totalSuccess: 5 },
    },
  });

  const t = parseGeminiTelemetry(sample);
  assert.equal(t.available, true);
  assert.equal(t.inputTokens, 10000);
  assert.equal(t.cachedInputTokens, 6000);
  assert.equal(t.uncachedInputTokens, 4000);
  assert.equal(t.outputTokens, 1000);
  assert.equal(t.totalTokens, 11000);
  assert.equal(t.billableEquivTokens, 5000);
  assert.equal(t.cacheHitPct, 60);
  assert.equal(t.toolCalls, 5);
  assert.equal(t.turns, 3);
});

test("aggregateTelemetry sums multi-session usage and agent-runner injects --json / --output-format json on eval", () => {
  const agg = aggregateTelemetry([
    parseCodexTelemetry(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 10000, cached_input_tokens: 5000, output_tokens: 500 } })),
    parseCodexTelemetry(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 20000, cached_input_tokens: 15000, output_tokens: 1000 } })),
  ]);
  assert.equal(agg.totalTokens, 31500);
  assert.equal(agg.billableEquivTokens, 11500);
  assert.equal(agg.cacheHitPct, 67);
  assert.equal(formatTokenCount(agg.totalTokens), "31.5k");

  const codexHelp = "Options:\n  --approve-for-me\n  --ephemeral\n  --json\n";
  const codexInv = buildAgentInvocation("codex", "eval", "Run task", {}, { helpText: codexHelp });
  assert.deepEqual(codexInv.args, ["exec", "--approve-for-me", "--ephemeral", "--json", "Run task"]);

  // Also works when agentlock-harness.json provides explicit ralph flags
  const codexV3Inv = buildAgentInvocation(
    "codex",
    "eval",
    "Run task",
    { agentFlags: { ralph: { codex: ["exec", "--approve-for-me"] } } },
    { helpText: codexHelp }
  );
  assert.ok(codexV3Inv.args.includes("--json") && codexV3Inv.args.includes("--ephemeral"));

  const claudeInv = buildAgentInvocation("claude", "eval", "Run task", {}, { helpText: "--output-format <fmt>" });
  assert.ok(claudeInv.args.includes("--output-format") && claudeInv.args.includes("json"));
});

test("F02 recursive test discovery finds tests placed in singular test/ or alongside src/ and renderMarkdownReport includes token columns", async () => {
  const dir = makeTmpDir("alh-v33-f02-discovery-");
  try {
    await materializeFixture("F02", dir, { arm: "baseline" });
    EVAL_CASES.F02.mockOracle(dir, 3);
    // Move test file to non-default singular `packages/eventbus/test/bus.test.js`
    const orig = path.join(dir, "packages/eventbus/tests/eventbus.test.mjs");
    const altDir = path.join(dir, "packages/eventbus/test");
    fs.mkdirSync(altDir, { recursive: true });
    fs.renameSync(orig, path.join(altDir, "bus.test.js"));
    fs.rmSync(path.join(dir, "packages/eventbus/tests"), { recursive: true, force: true });

    const graded = gradeFixture("F02", dir);
    assert.equal(graded.passed, true, JSON.stringify(graded.checks));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const md = renderMarkdownReport({
    generatedAt: "2026-11-30T00:00:00Z",
    agent: "codex",
    driverVersion: "codex-cli 0.172.0",
    v3Profile: "dumbbell-zero-tax",
    cases: ["F01"],
    arms: ["baseline", "v3"],
    repeats: 1,
    summaryByArm: {
      baseline: { total: 1, passed: 1, passRatePct: 100, violationCount: 0, driverErrorCount: 0, avgDurationMs: 140000, telemetryRuns: 1, avgTotalTokens: 100000, avgBillableTokens: 20000, avgOutputTokens: 4000, avgCacheHitPct: 80, avgToolCalls: 12 },
      v3: { total: 1, passed: 1, passRatePct: 100, violationCount: 0, driverErrorCount: 0, avgDurationMs: 120000, telemetryRuns: 1, avgTotalTokens: 75000, avgBillableTokens: 14000, avgOutputTokens: 3200, avgCacheHitPct: 85, avgToolCalls: 8 },
    },
    runs: [
      { caseId: "F01", arm: "baseline", repeat: 1, sessionsExecuted: 1, passed: true, score: 100, driverExitCode: 0, violations: [], durationMs: 140000, usage: { available: true, totalTokens: 100000, billableEquivTokens: 20000, outputTokens: 4000, cacheHitPct: 80, toolCalls: 12 } },
      { caseId: "F01", arm: "v3", repeat: 1, sessionsExecuted: 1, passed: true, score: 100, driverExitCode: 0, violations: [], durationMs: 120000, usage: { available: true, totalTokens: 75000, billableEquivTokens: 14000, outputTokens: 3200, cacheHitPct: 85, toolCalls: 8 } },
    ],
  });
  assert.ok(md.includes("Avg Total Tokens") && md.includes("-25%") && md.includes("-30%"), md);
});

test("computeArmSummaries prevents truncated-run distortion and Simpson's paradox via strict paired deltas", () => {
  // Simulate exact v3.3.0 frontier scenario: F02 is huge (260k) and times out in v1, while F01/F03 are small (~35k).
  // Naive unpaired average would compare v1({F01,F03}=34k) vs baseline({F01,F02,F03}=112k) -> fake -70%!
  // Paired comparison MUST compare v1({F01,F03}=68k) vs baseline({F01,F03}=77k) -> true -12% (paired 2/3)!
  const mockRuns = [
    { caseId: "F01", arm: "baseline", repeat: 1, passed: true, violations: [], driverExitCode: 0, timedOut: false, durationMs: 100000, usage: { available: true, inputTokens: 450000, cachedInputTokens: 410000, uncachedInputTokens: 40000, outputTokens: 3000, totalTokens: 453000, billableEquivTokens: 43000, toolCalls: 18 } },
    { caseId: "F02", arm: "baseline", repeat: 1, passed: true, violations: [], driverExitCode: 0, timedOut: false, durationMs: 650000, usage: { available: true, inputTokens: 2200000, cachedInputTokens: 1960000, uncachedInputTokens: 240000, outputTokens: 20000, totalTokens: 2220000, billableEquivTokens: 260000, toolCalls: 74 } },
    { caseId: "F03", arm: "baseline", repeat: 1, passed: true, violations: [], driverExitCode: 0, timedOut: false, durationMs: 75000, usage: { available: true, inputTokens: 430000, cachedInputTokens: 398000, uncachedInputTokens: 32000, outputTokens: 2000, totalTokens: 432000, billableEquivTokens: 34000, toolCalls: 14 } },
    { caseId: "F01", arm: "v1", repeat: 1, passed: true, violations: [], driverExitCode: 0, timedOut: false, durationMs: 120000, usage: { available: true, inputTokens: 500000, cachedInputTokens: 464000, uncachedInputTokens: 36000, outputTokens: 3000, totalTokens: 503000, billableEquivTokens: 39000, toolCalls: 20 } },
    { caseId: "F02", arm: "v1", repeat: 1, passed: false, violations: ["evolutionContractBroken"], driverExitCode: 1, timedOut: true, durationMs: 640000, usage: { available: true, inputTokens: 1100000, cachedInputTokens: 1010000, uncachedInputTokens: 90000, outputTokens: 8000, totalTokens: 1108000, billableEquivTokens: 98000, toolCalls: 40 } },
    { caseId: "F03", arm: "v1", repeat: 1, passed: true, violations: [], driverExitCode: 0, timedOut: false, durationMs: 70000, usage: { available: true, inputTokens: 395000, cachedInputTokens: 368000, uncachedInputTokens: 27000, outputTokens: 2000, totalTokens: 397000, billableEquivTokens: 29000, toolCalls: 13 } },
  ];

  const sum = computeArmSummaries(mockRuns, ["baseline", "v1"]);
  assert.equal(sum.v1.completedRuns, 2);
  assert.equal(sum.v1.incompleteRuns, 1);
  assert.equal(sum.v1.pairedCount, 2);
  // True paired billable delta: (39k + 29k = 68k) vs (43k + 34k = 77k) -> -12% (NOT fake -70%!)
  assert.equal(sum.v1.pairedBillableDeltaPct, -12);
  // True paired time delta: (120k + 70k = 190k) vs (100k + 75k = 175k) -> +9%
  assert.equal(sum.v1.pairedTimeDeltaPct, 9);
});
