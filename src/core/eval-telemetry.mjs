/**
 * AgentLock Harness v3.3 — Multi-CLI Token, Prompt-Cache & Tool-Call Telemetry Parser
 *
 * Normalizes native structured JSON/JSONL outputs across:
 *   - Codex CLI   (`codex exec --json` JSONL events: `turn.completed.usage`, `item.completed`)
 *   - Claude Code (`claude -p --output-format json`: `usage`, `num_turns`, `total_cost_usd`)
 *   - Gemini CLI  (`gemini -p --output-format json`: `stats.models.*.tokens`, `stats.tools.totalCalls`)
 *
 * Billing Semantics Note:
 *   - Codex & Gemini report `input_tokens` / `prompt` INCLUSIVE of cached reads.
 *   - Claude Code reports `input_tokens` EXCLUSIVE of `cache_creation_input_tokens` and `cache_read_input_tokens`.
 *   All drivers are normalized to a single comparable schema:
 *     - inputTokens          = total input tokens (uncached + cached reads)
 *     - uncachedInputTokens  = fresh non-cached input tokens (includes Claude cache creation)
 *     - cachedInputTokens    = prompt cache read hits
 *     - outputTokens         = generated output tokens (+ reasoning/thoughts when reported separately)
 *     - totalTokens          = inputTokens + outputTokens
 *     - billableEquivTokens  = uncachedInputTokens + outputTokens (high-cost effective tokens)
 *     - cacheHitPct          = percentage of inputTokens served from prompt cache
 */

const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);

function emptyTelemetry() {
  return {
    available: false,
    inputTokens: 0,
    uncachedInputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    billableEquivTokens: 0,
    cacheHitPct: 0,
    cacheInvalidations: 0,
    toolCalls: null,
    turns: null,
    costUsd: null,
    extractedError: null,
  };
}

function finalizeTelemetry(t) {
  if (!t.available) return t;
  const inputTokens = Math.round(t.inputTokens);
  const cachedInputTokens = Math.min(inputTokens, Math.round(t.cachedInputTokens));
  const uncachedInputTokens = Math.max(0, Math.round(t.uncachedInputTokens));
  const outputTokens = Math.round(t.outputTokens);
  const totalTokens = Math.max(inputTokens + outputTokens, Math.round(t.totalTokens));
  const billableEquivTokens = uncachedInputTokens + outputTokens;
  const cacheHitPct = inputTokens > 0 ? Math.round((cachedInputTokens / inputTokens) * 100) : 0;
  return {
    available: true,
    inputTokens,
    uncachedInputTokens,
    cachedInputTokens,
    outputTokens,
    totalTokens,
    billableEquivTokens,
    cacheHitPct,
    cacheInvalidations: Math.round(num(t.cacheInvalidations)),
    toolCalls: typeof t.toolCalls === "number" ? Math.round(t.toolCalls) : null,
    turns: typeof t.turns === "number" ? Math.round(t.turns) : null,
    costUsd: typeof t.costUsd === "number" && Number.isFinite(t.costUsd) ? Number(t.costUsd.toFixed(6)) : null,
    extractedError: t.extractedError || null,
  };
}

function parseJsonLoose(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    // Some CLIs print a banner or log line before/after the JSON payload; extract outermost {...}
    const first = trimmed.indexOf("{");
    const last = trimmed.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(trimmed.slice(first, last + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function parseCodexTelemetry(stdout) {
  const out = emptyTelemetry();
  const lines = String(stdout || "").split(/\r?\n/);

  let turnCompletedCount = 0;
  let prevCachedTokens = 0;
  let toolCalls = 0;
  let sawAnyEvent = false;
  let fallbackCumulativeUsage = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.startsWith("{")) continue;
    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    if (!ev || typeof ev !== "object") continue;
    sawAnyEvent = true;

    const type = String(ev.type || "");
    if (type === "error" && ev.message) {
      out.extractedError = String(ev.message).slice(0, 300);
    } else if (type === "turn.failed" && (ev.error?.message || ev.message)) {
      out.extractedError = String(ev.error?.message || ev.message).slice(0, 300);
    }

    // Modern Codex CLI (`codex exec --json`): `turn.completed` carries per-turn `usage`
    if (type === "turn.completed" && ev.usage && typeof ev.usage === "object") {
      turnCompletedCount += 1;
      const u = ev.usage;
      const inp = num(u.input_tokens);
      const cached = num(u.cached_input_tokens ?? u.input_tokens_details?.cached_tokens);
      const outTok = num(u.output_tokens);
      const uncached = Math.max(0, inp - cached);

      out.available = true;
      out.inputTokens += inp;
      out.cachedInputTokens += cached;
      out.uncachedInputTokens += uncached;
      if (turnCompletedCount > 1 && prevCachedTokens >= 1000 && cached < prevCachedTokens * 0.8) {
        out.cacheInvalidations += 1;
      }
      prevCachedTokens = cached;
      out.outputTokens += outTok;
      out.totalTokens += inp + outTok;
    }

    // Legacy Codex event format (`token_count` with cumulative `total_token_usage`)
    if (type === "event_msg" && ev.payload?.type === "token_count" && ev.payload?.info?.total_token_usage) {
      fallbackCumulativeUsage = ev.payload.info.total_token_usage;
    } else if (type === "token_count" && ev.info?.total_token_usage) {
      fallbackCumulativeUsage = ev.info.total_token_usage;
    }

    // Count completed tool / command / file operations
    if (type === "item.completed" && ev.item && typeof ev.item === "object") {
      const itemType = String(ev.item.type || "");
      if (
        itemType === "command_execution" ||
        itemType === "file_change" ||
        itemType === "mcp_tool_call" ||
        itemType === "web_search" ||
        itemType === "function_call" ||
        itemType === "local_shell_call"
      ) {
        toolCalls += 1;
      }
    }
  }

  if (!out.available && fallbackCumulativeUsage) {
    const u = fallbackCumulativeUsage;
    const inp = num(u.input_tokens);
    const cached = num(u.cached_input_tokens);
    const outTok = num(u.output_tokens);
    out.available = true;
    out.inputTokens = inp;
    out.cachedInputTokens = cached;
    out.uncachedInputTokens = Math.max(0, inp - cached);
    out.outputTokens = outTok;
    out.totalTokens = num(u.total_tokens) || inp + outTok;
  }

  if (sawAnyEvent) {
    out.toolCalls = toolCalls;
    out.turns = turnCompletedCount > 0 ? turnCompletedCount : null;
  }

  return finalizeTelemetry(out);
}

export function parseClaudeTelemetry(stdout) {
  const out = emptyTelemetry();
  const data = parseJsonLoose(stdout);
  if (!data || typeof data !== "object") return out;

  // Handle single result object (`--output-format json`)
  const resultObj = Array.isArray(data)
    ? [...data].reverse().find((item) => item && item.type === "result") || data[data.length - 1]
    : data;

  if (!resultObj || typeof resultObj !== "object") return out;

  if (resultObj.is_error && resultObj.result) {
    out.extractedError = String(resultObj.result).slice(0, 300);
  }

  const u = resultObj.usage;
  if (u && typeof u === "object") {
    const freshIn = num(u.input_tokens);
    const cacheCreate = num(u.cache_creation_input_tokens);
    const cacheRead = num(u.cache_read_input_tokens);
    const outTok = num(u.output_tokens);
    const totalIn = freshIn + cacheCreate + cacheRead;

    out.available = true;
    out.inputTokens = totalIn;
    out.cachedInputTokens = cacheRead;
    out.uncachedInputTokens = freshIn + cacheCreate;
    out.outputTokens = outTok;
    out.totalTokens = totalIn + outTok;
  }

  if (typeof resultObj.num_turns === "number") out.turns = resultObj.num_turns;
  if (typeof resultObj.total_cost_usd === "number") out.costUsd = resultObj.total_cost_usd;

  // Count tool_use blocks if full message array was returned
  if (Array.isArray(data)) {
    let calls = 0;
    for (const msg of data) {
      const content = msg?.message?.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block?.type === "tool_use") calls += 1;
        }
      }
    }
    out.toolCalls = calls;
  }

  return finalizeTelemetry(out);
}

export function parseGeminiTelemetry(stdout) {
  const out = emptyTelemetry();
  const data = parseJsonLoose(stdout);
  if (!data || typeof data !== "object") return out;

  if (data.error?.message) {
    out.extractedError = String(data.error.message).slice(0, 300);
  }

  const models = data.stats?.models;
  if (models && typeof models === "object") {
    let totalIn = 0;
    let totalCached = 0;
    let totalOut = 0;
    let totalSum = 0;
    let turns = 0;
    let found = false;

    for (const mStat of Object.values(models)) {
      if (!mStat || typeof mStat !== "object") continue;
      if (mStat.api && typeof mStat.api.totalRequests === "number") {
        turns += mStat.api.totalRequests;
      }
      const tk = mStat.tokens;
      if (!tk || typeof tk !== "object") continue;
      found = true;
      const inp = num(tk.prompt ?? tk.input);
      const cached = num(tk.cached);
      const outTok = num(tk.candidates ?? tk.output ?? tk.response) + num(tk.thoughts);
      const tot = num(tk.total) || inp + outTok;

      totalIn += inp;
      totalCached += cached;
      totalOut += outTok;
      totalSum += tot;
    }

    if (found) {
      out.available = true;
      out.inputTokens = totalIn;
      out.cachedInputTokens = Math.min(totalIn, totalCached);
      out.uncachedInputTokens = Math.max(0, totalIn - out.cachedInputTokens);
      out.outputTokens = totalOut;
      out.totalTokens = Math.max(totalIn + totalOut, totalSum);
      out.turns = turns > 0 ? turns : null;
    }
  }

  if (typeof data.stats?.tools?.totalCalls === "number") {
    out.toolCalls = data.stats.tools.totalCalls;
  }

  return finalizeTelemetry(out);
}

export function parseDriverTelemetry(agent, stdout) {
  if (agent === "codex") return parseCodexTelemetry(stdout);
  if (agent === "claude") return parseClaudeTelemetry(stdout);
  if (agent === "gemini") return parseGeminiTelemetry(stdout);
  return emptyTelemetry();
}

export function aggregateTelemetry(list) {
  const valid = (list || []).filter((t) => t && t.available);
  if (valid.length === 0) return emptyTelemetry();

  const sum = emptyTelemetry();
  sum.available = true;
  let hasToolCalls = false;
  let hasTurns = false;
  let hasCost = false;

  for (const t of valid) {
    sum.inputTokens += num(t.inputTokens);
    sum.uncachedInputTokens += num(t.uncachedInputTokens);
    sum.cachedInputTokens += num(t.cachedInputTokens);
    sum.outputTokens += num(t.outputTokens);
    sum.totalTokens += num(t.totalTokens);
    sum.cacheInvalidations += num(t.cacheInvalidations);
    if (typeof t.toolCalls === "number") {
      hasToolCalls = true;
      sum.toolCalls = (sum.toolCalls || 0) + t.toolCalls;
    }
    if (typeof t.turns === "number") {
      hasTurns = true;
      sum.turns = (sum.turns || 0) + t.turns;
    }
    if (typeof t.costUsd === "number") {
      hasCost = true;
      sum.costUsd = (sum.costUsd || 0) + t.costUsd;
    }
  }

  if (!hasToolCalls) sum.toolCalls = null;
  if (!hasTurns) sum.turns = null;
  if (!hasCost) sum.costUsd = null;
  return finalizeTelemetry(sum);
}

export function formatTokenCount(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}
