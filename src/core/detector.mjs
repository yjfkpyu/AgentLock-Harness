import os from "node:os";
import { spawnSync } from "node:child_process";

export const TOOL_CATALOG = [
  {
    id: "git",
    name: "Git",
    cmd: "git",
    versionArgs: ["--version"],
    install: {
      darwin: "brew install git",
      linux: "sudo apt-get update && sudo apt-get install -y git",
      win32: "winget install --id Git.Git -e --source winget",
    },
  },
  {
    id: "node",
    name: "Node.js (>=18)",
    cmd: "node",
    versionArgs: ["-v"],
    install: {
      darwin: "brew install node",
      linux: "curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs",
      win32: "winget install --id OpenJS.NodeJS.LTS -e --source winget",
    },
  },
  {
    id: "pnpm",
    name: "pnpm",
    cmd: "pnpm",
    versionArgs: ["-v"],
    install: {
      darwin: "corepack enable && corepack prepare pnpm@latest --activate",
      linux: "corepack enable && corepack prepare pnpm@latest --activate",
      win32: "corepack enable && corepack prepare pnpm@latest --activate",
    },
  },
  {
    id: "docker",
    name: "Docker CLI",
    cmd: "docker",
    versionArgs: ["--version"],
    install: {
      darwin: "brew install --cask docker",
      linux: "curl -fsSL https://get.docker.com | sh",
      win32: "winget install --id Docker.DockerDesktop -e --source winget",
    },
  },
  {
    id: "gh",
    name: "GitHub CLI (gh)",
    cmd: "gh",
    versionArgs: ["--version"],
    install: {
      darwin: "brew install gh",
      linux: "sudo apt-get update && sudo apt-get install -y gh",
      win32: "winget install --id GitHub.cli -e --source winget",
    },
  },
  {
    id: "claude",
    name: "Claude Code CLI",
    cmd: "claude",
    versionArgs: ["--version"],
    install: {
      darwin: "pnpm add -g @anthropic-ai/claude-code",
      linux: "pnpm add -g @anthropic-ai/claude-code",
      win32: "pnpm add -g @anthropic-ai/claude-code",
    },
  },
  {
    id: "codex",
    name: "OpenAI Codex CLI",
    cmd: "codex",
    versionArgs: ["--version"],
    install: {
      darwin: "pnpm add -g @openai/codex",
      linux: "pnpm add -g @openai/codex",
      win32: "pnpm add -g @openai/codex",
    },
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    cmd: "gemini",
    versionArgs: ["--version"],
    install: {
      darwin: "pnpm add -g @google/gemini-cli",
      linux: "pnpm add -g @google/gemini-cli",
      win32: "pnpm add -g @google/gemini-cli",
    },
  },
  {
    id: "openspec",
    name: "OpenSpec CLI",
    cmd: "openspec",
    versionArgs: ["--version"],
    install: {
      darwin: "pnpm add -g @fission-ai/openspec",
      linux: "pnpm add -g @fission-ai/openspec",
      win32: "pnpm add -g @fission-ai/openspec",
    },
  },
];

export function checkCommand(cmd, args = ["--version"]) {
  const res = spawnSync(cmd, args, {
    encoding: "utf-8",
    shell: process.platform === "win32",
    timeout: 5000,
  });
  if (res.error || res.status !== 0) {
    return { installed: false, version: null };
  }
  const firstLine = (res.stdout || res.stderr || "").trim().split(/\r?\n/)[0] || "detected";
  return { installed: true, version: firstLine };
}

export function detectEnvironment(filterIds = null) {
  const platform = os.platform();
  const arch = os.arch();
  const tools = TOOL_CATALOG.filter((t) => !filterIds || filterIds.includes(t.id)).map((tool) => {
    const probe = checkCommand(tool.cmd, tool.versionArgs);
    return {
      ...tool,
      installed: probe.installed,
      version: probe.version,
      installCmd: tool.install[platform] || tool.install.linux,
    };
  });

  const pkgManagers = {
    pnpm: checkCommand("pnpm", ["-v"]).installed,
    npm: checkCommand("npm", ["-v"]).installed,
    brew: platform === "darwin" ? checkCommand("brew", ["--version"]).installed : false,
    winget: platform === "win32" ? checkCommand("winget", ["--version"]).installed : false,
    apt: platform === "linux" ? checkCommand("apt-get", ["--version"]).installed : false,
  };

  return { platform, arch, nodeVersion: process.version, pkgManagers, tools };
}
