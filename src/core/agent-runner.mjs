/**
 * AgentLock Harness v3.3 — Version-Adaptive Multi-Agent CLI Runner
 *
 * Dynamically probes local CLI `--help` (cached once per process) so breaking upstream flag changes
 * work out-of-the-box and `eval` runs automatically enable native JSON telemetry (`--json` for Codex,
 * `--output-format json` for Claude Code & Gemini CLI) whenever supported.
 */
import { spawnSync } from "node:child_process";
import { DEFAULT_AGENT_FLAGS } from "./catalog.mjs";

const helpCache = new Map();

export function probeCliHelp(cmd, helpArgs = ["--help"]) {
  const key = `${cmd}:${helpArgs.join(" ")}`;
  if (helpCache.has(key)) return helpCache.get(key);
  try {
    const res = spawnSync(cmd, helpArgs, {
      encoding: "utf-8",
      shell: process.platform === "win32",
      timeout: 5000,
    });
    const text = `${res.stdout || ""}\n${res.stderr || ""}`;
    helpCache.set(key, text);
    return text;
  } catch {
    helpCache.set(key, "");
    return "";
  }
}

export function splitShellTokens(str) {
  const tokens = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(str || ""))) !== null) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  return tokens;
}

export function resolveCodexWriteFlags(helpText, { ephemeral = false, jsonOutput = false } = {}) {
  let flags;
  if (helpText.includes("--approve-for-me")) {
    flags = ["exec", "--approve-for-me"];
  } else if (helpText.includes("--full-auto")) {
    flags = ["exec", "--full-auto"];
  } else if (helpText.includes("--sandbox")) {
    flags = ["exec", "--sandbox", "workspace-write"];
  } else {
    flags = [...DEFAULT_AGENT_FLAGS.ralph.codex];
  }
  if (ephemeral && helpText.includes("--ephemeral") && !flags.includes("--ephemeral")) {
    flags.push("--ephemeral");
  }
  if (jsonOutput && helpText.includes("--json") && !flags.includes("--json")) {
    flags.push("--json");
  }
  return flags;
}

export function buildAgentInvocation(agent, intent, promptText, cfg = {}, opts = {}) {
  const isReview = intent === "review";
  const isEval = intent === "eval";
  const wantJsonTelemetry = isEval && opts.jsonOutput !== false;
  const configBucket = isReview ? "review" : "ralph";
  const supported = ["claude", "codex", "gemini"];
  if (!supported.includes(agent)) {
    throw new Error(`不支持的智能体驱动: ${agent}（支持: ${supported.join(", ")}）`);
  }

  let baseFlags;
  if (opts.agentFlags) {
    baseFlags = Array.isArray(opts.agentFlags) ? [...opts.agentFlags] : splitShellTokens(opts.agentFlags);
  } else if (Array.isArray(cfg?.agentFlags?.[configBucket]?.[agent])) {
    baseFlags = [...cfg.agentFlags[configBucket][agent]];
    if (agent === "codex" && !isReview) {
      const help = opts.helpText ?? probeCliHelp("codex", ["exec", "--help"]);
      if (baseFlags.includes("--full-auto") && help && !help.includes("--full-auto") && help.includes("--approve-for-me")) {
        baseFlags = baseFlags.map((f) => (f === "--full-auto" ? "--approve-for-me" : f));
      }
      if (isEval && help.includes("--ephemeral") && !baseFlags.includes("--ephemeral")) {
        baseFlags.push("--ephemeral");
      }
      if (wantJsonTelemetry && help.includes("--json") && !baseFlags.includes("--json")) {
        baseFlags.push("--json");
      }
    }
  } else if (agent === "codex" && !isReview) {
    const help = opts.helpText ?? probeCliHelp("codex", ["exec", "--help"]);
    baseFlags = resolveCodexWriteFlags(help, { ephemeral: isEval, jsonOutput: wantJsonTelemetry });
  } else {
    baseFlags = [...DEFAULT_AGENT_FLAGS[configBucket][agent]];
  }

  // Auto-enable native `--output-format json` for Claude Code & Gemini CLI during `eval` runs
  if (wantJsonTelemetry && (agent === "claude" || agent === "gemini") && !opts.agentFlags) {
    if (!baseFlags.includes("--output-format")) {
      const help = opts.helpText ?? probeCliHelp(agent, ["--help"]);
      if (help.includes("--output-format")) {
        baseFlags.push("--output-format", "json");
      }
    }
  }

  // Optional --model override
  if (opts.model) {
    const modelFlag = agent === "claude" ? "--model" : "-m";
    if (!baseFlags.includes("-m") && !baseFlags.includes("--model")) {
      baseFlags.push(modelFlag, String(opts.model));
    }
  }

  return {
    cmd: agent,
    args: [...baseFlags, promptText],
    displayArgs: [...baseFlags, "<PROMPT>"],
  };
}
