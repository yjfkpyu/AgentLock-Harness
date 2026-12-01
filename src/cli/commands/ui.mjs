import path from "node:path";
import { spawn } from "node:child_process";
import { banner, ok, info, warn, fail, c } from "../colors.mjs";
import { PKG_VERSION } from "../../core/version.mjs";
import { createUiServer } from "../../ui/server.mjs";

function openInBrowser(url) {
  let cmd;
  let args;
  if (process.platform === "darwin") {
    cmd = "open";
    args = [url];
  } else if (process.platform === "win32") {
    cmd = "cmd";
    args = ["/c", "start", "", url];
  } else {
    cmd = "xdg-open";
    args = [url];
  }
  try {
    const child = spawn(cmd, args, {
      stdio: "ignore",
      detached: true,
    });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

export async function runUi(flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const rawPort = flags.port !== undefined ? Number.parseInt(String(flags.port), 10) : 4318;
  const port = Number.isInteger(rawPort) && rawPort >= 0 && rawPort <= 65535 ? rawPort : 4318;
  const noOpen = Boolean(flags.noOpen);

  let ui;
  try {
    ui = createUiServer({ workspaceDir: targetDir, port });
  } catch (err) {
    fail(`无法启动本地 Web 控制台: ${err.message}`);
    return { ok: false, error: err.message };
  }

  let infoObj;
  try {
    infoObj = await ui.start();
  } catch (err) {
    fail(`监听 127.0.0.1:${port} 失败: ${err.message}`);
    info(`可尝试更换端口: ${c.bold(`alh ui "${targetDir}" --port ${port === 4318 ? 4319 : port + 1}`)}`);
    return { ok: false, error: err.message };
  }

  banner(
    `AgentLock Harness v${PKG_VERSION} Web Console (alh ui)`,
    `工作区: ${infoObj.workspace} | 零第三方依赖 · 仅绑定 127.0.0.1`
  );
  ok(`本地控制台已启动: ${c.bold(c.cyan(infoObj.authUrl))}`);
  info("安全保护已激活: 仅 127.0.0.1 环回监听 + 一次性防 CSRF Token + Host/Origin 白名单 + 目标仓零污染");
  info("按 Ctrl+C 即可安全退出。");
  console.log("");

  if (!noOpen) {
    const opened = openInBrowser(infoObj.authUrl);
    if (!opened) {
      warn("未能自动打开系统浏览器，请手动复制上方完整链接到浏览器访问。");
    }
  }

  await new Promise((resolve) => {
    const shutdown = async () => {
      console.log("");
      info("正在关闭 AgentLock Harness 本地控制台...");
      await ui.close();
      ok("已安全停止。");
      resolve();
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  });

  return { ok: true, ...infoObj };
}
