/**
 * AgentLock Harness v3.5.0 — Zero-Dependency Local Web Console Frontend
 *
 * Pure ES Module, zero external packages, zero untrusted innerHTML sinks.
 * Token is extracted once from URL query into closure memory and scrubbed via history.replaceState.
 */

// 1. Extract & scrub one-time session token immediately
const SESSION_TOKEN = (() => {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get("token");
  if (fromUrl) {
    try {
      sessionStorage.setItem("alh-session-token", fromUrl);
    } catch (_) {}
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    return fromUrl;
  }
  try {
    return sessionStorage.getItem("alh-session-token") || "";
  } catch (_) {
    return "";
  }
})();

// 2. Bilingual I18N dictionary
const I18N = {
  "zh-CN": {
    "nav.health": "健康度与护栏",
    "nav.onboarding": "向导接入与体检",
    "nav.changes": "Spec 变更与 DAG",
    "nav.eval": "消融评测实验室",
    "theme.system": "自动",
    "theme.light": "浅色",
    "theme.dark": "深色",
    "action.quickVerify": "快速校验",
    "common.cancel": "取消",
    "common.switch": "切换目录",
    "common.create": "创建变更包",
    "common.confirm": "确认执行",
    "common.copy": "复制",
    "common.copied": "已复制",
    "common.cliEquiv": "查看等效 CLI 命令",
    "dialog.workspaceTitle": "切换本地工作区目录",
    "dialog.workspaceDesc": "仅切换当前控制台查看的目标项目路径，绝不会向该目录写入任何 UI 文件。",
    "dialog.workspacePath": "绝对路径",
    "dialog.newChangeTitle": "新建轻量 Spec 变更包",
    "dialog.newChangeDesc": "仅生成 delta.md 与 acceptance.md 两份轻量文件，归档后自动沉淀至 SPEC.md。",
    "dialog.changeTitleLabel": "变更标题",
    "view.health.title": "健康度与护栏仪表盘",
    "view.health.sub": "实时监控入口预算、规则零漂移、通用 Git 护栏与背压校验",
    "view.onboarding.title": "向导式接入与环境体检",
    "view.onboarding.sub": "自动区分存量仓与空目录，先预览变更文件树再安全落盘，一键补齐 CLI 工具链",
    "view.changes.title": "Spec 变更看板与 DAG 任务账本",
    "view.changes.sub": "可视化编辑 delta.md、勾选 acceptance.md 验收项并一键归档沉淀 SPEC.md",
    "view.eval.title": "行为与 Token 消融评测实验室",
    "view.eval.sub": "实时运行 core / hard / frontier 套件，原生 SVG 图表对比通过率、有效计费 Token 与缓存命中率",
  },
  "en-US": {
    "nav.health": "Health & Guardrails",
    "nav.onboarding": "Onboarding & Doctor",
    "nav.changes": "Spec & DAG Board",
    "nav.eval": "Eval Lab",
    "theme.system": "Auto",
    "theme.light": "Light",
    "theme.dark": "Dark",
    "action.quickVerify": "Quick Verify",
    "common.cancel": "Cancel",
    "common.switch": "Switch",
    "common.create": "Create Change",
    "common.confirm": "Confirm",
    "common.copy": "Copy",
    "common.copied": "Copied",
    "common.cliEquiv": "View equivalent CLI command",
    "dialog.workspaceTitle": "Switch Local Workspace",
    "dialog.workspaceDesc": "Changes only the inspected directory in memory. Zero UI files are ever written to your repository.",
    "dialog.workspacePath": "Absolute path",
    "dialog.newChangeTitle": "New Lightweight Spec Change",
    "dialog.newChangeDesc": "Creates only delta.md + acceptance.md; archiving crystallizes verified contracts into SPEC.md.",
    "dialog.changeTitleLabel": "Change Title",
    "view.health.title": "Health & Guardrails",
    "view.health.sub": "Live doc entry budgets, 6-host rule zero-drift, universal Git hooks, and streaming verification",
    "view.onboarding.title": "Onboarding & Toolchain Doctor",
    "view.onboarding.sub": "Auto-detects brownfield vs empty repos, previews file changes before writing, and audits local CLIs",
    "view.changes.title": "Spec Change Board & DAG Ledger",
    "view.changes.sub": "Edit delta.md, check off acceptance.md interactively, and crystallize into SPEC.md on archive",
    "view.eval.title": "Behavioral & Token Eval Lab",
    "view.eval.sub": "Stream core / hard / frontier ablation suites with native SVG token, cache, and pass-rate charts",
  },
};

const state = {
  lang: (() => {
    try {
      return localStorage.getItem("alh-ui-lang") === "en-US" ? "en-US" : "zh-CN";
    } catch (_) {
      return "zh-CN";
    }
  })(),
  theme: (() => {
    try {
      const v = localStorage.getItem("alh-color-scheme");
      return v === "light" || v === "dark" ? v : "system";
    } catch (_) {
      return "system";
    }
  })(),
  view: "health",
  meta: null,
  health: null,
  doctor: null,
  adoptPreview: null,
  changes: { active: [], archived: [] },
  selectedSlug: null,
  changeDetail: null,
  tasksData: { tasks: [], readyCount: 0, hasCycle: false },
  evalCatalog: null,
  evalReports: [],
  activeReport: null,
  evalRunning: false,
  evalProgress: { done: 0, total: 0, runs: [] },
  verifyLogs: [],
  verifyRunning: false,
  verifyStrict: false,
  verifyRunChecks: false,
  onboardingForm: {
    mode: "dual-core",
    profile: "minimal",
    stack: "node-ts",
    locale: "zh-CN",
    hosts: ["codex"],
    lean: true,
    installGitHooks: true,
    docsStrategy: "thin-route",
  },
};

const t = (key) => I18N[state.lang]?.[key] || I18N["zh-CN"][key] || key;
const zh = (zhText, enText) => (state.lang === "en-US" ? enText : zhText);

// 3. Safe DOM helper (never uses untrusted innerHTML)
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = String(v);
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === "checked" || k === "disabled" || k === "selected" || k === "open") node[k] = Boolean(v);
      else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
      else if (k === "style" && typeof v === "string") {
        for (const decl of v.split(";")) {
          const idx = decl.indexOf(":");
          if (idx > 0) {
            const prop = decl.slice(0, idx).trim();
            const val = decl.slice(idx + 1).trim();
            if (prop && val) node.style.setProperty(prop, val);
          }
        }
      }
      else if (k === "value") node.value = String(v);
      else node.setAttribute(k, v === true ? "" : String(v));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
  return node;
}

function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
  return node;
}

// 4. Toast notifications
function toast(message, kind = "info") {
  const region = document.getElementById("toast-region");
  const item = el(
    "div",
    { class: `toast toast-${kind}` },
    el("span", { text: message }),
    el("button", {
      type: "button",
      class: "btn btn-ghost btn-xs",
      text: "×",
      "aria-label": "Dismiss",
      onclick: () => item.remove(),
    })
  );
  region.append(item);
  setTimeout(() => item.remove(), 4200);
}

// 5. Equivalent CLI collapsible block
function cliDisclosure(command) {
  const copyBtn = el("button", {
    type: "button",
    class: "btn btn-ghost btn-xs",
    text: t("common.copy"),
    onclick: async () => {
      try {
        await navigator.clipboard.writeText(command);
        copyBtn.textContent = t("common.copied");
        setTimeout(() => {
          copyBtn.textContent = t("common.copy");
        }, 1500);
      } catch {
        toast(zh("复制失败，请手动选中命令复制", "Copy failed; select manually"), "err");
      }
    },
  });
  return el(
    "details",
    { class: "cli-details" },
    el("summary", { text: t("common.cliEquiv") }),
    el("div", { class: "cli-box" }, el("code", { text: command }), copyBtn)
  );
}

// 6. Native confirm dialog helper
function confirmAction({ title, desc, cliCommand = "" }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById("dialog-confirm");
    document.getElementById("dialog-confirm-title").textContent = title;
    document.getElementById("dialog-confirm-desc").textContent = desc;
    const cliPre = document.getElementById("dialog-confirm-cli");
    if (cliCommand) {
      cliPre.textContent = cliCommand;
      cliPre.hidden = false;
    } else {
      cliPre.hidden = true;
    }
    const onClose = () => {
      const ok = dlg.returnValue === "confirm";
      dlg.returnValue = "";
      dlg.removeEventListener("close", onClose);
      resolve(ok);
    };
    dlg.addEventListener("close", onClose);
    dlg.showModal();
  });
}

// 7. Authenticated Fetch & Fetch-SSE Helpers
async function api(url, { method = "GET", body = null } = {}) {
  const headers = { "X-ALH-Token": SESSION_TOKEN };
  if (body !== null) headers["Content-Type"] = "application/json";
  const res = await fetch(url, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

async function apiStream(url, body, onEvent) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-ALH-Token": SESSION_TOKEN,
    },
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const frame = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let eventName = "message";
      let dataStr = "";
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
      }
      if (dataStr) {
        try {
          onEvent(eventName, JSON.parse(dataStr));
        } catch (_) {}
      }
    }
  }
}

// 8. Theme & Language Management (Modern Web Guidance compliant)
function applyTheme(mode) {
  state.theme = mode;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (mode === "system") {
    meta.content = "light dark";
    try {
      localStorage.removeItem("alh-color-scheme");
    } catch (_) {}
  } else {
    meta.content = mode;
    try {
      localStorage.setItem("alh-color-scheme", mode);
    } catch (_) {}
  }
  document.querySelectorAll(".seg-btn[data-theme]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.theme === mode);
  });
}

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  updateTopbarHeader();
}

function updateTopbarHeader() {
  document.getElementById("view-title").textContent = t(`view.${state.view}.title`);
  document.getElementById("view-subtitle").textContent = t(`view.${state.view}.sub`);
}

// 9. Data Loaders
async function loadAllData() {
  const warnEl = document.getElementById("auth-warning");
  if (!SESSION_TOKEN) {
    warnEl.hidden = false;
    warnEl.textContent = zh(
      "缺少会话安全令牌（Token）。请通过终端运行 `alh ui` 打印的完整 URL（含 ?token=...）打开本页面。",
      "Missing session token. Open this console using the full URL printed by `alh ui` (including ?token=...)."
    );
    return;
  }
  warnEl.hidden = true;
  try {
    const [meta, health, changes, tasksData] = await Promise.all([
      api("/api/meta"),
      api("/api/health"),
      api("/api/changes"),
      api("/api/tasks"),
    ]);
    state.meta = meta;
    state.health = health;
    state.changes = { active: changes.active || [], archived: changes.archived || [] };
    state.tasksData = tasksData;

    // Seed onboarding defaults from scan once per workspace
    if (meta.scan) {
      state.onboardingForm.profile = meta.harnessConfig?.profile || meta.scan.suggestedProfile || "minimal";
      state.onboardingForm.mode = meta.harnessConfig?.mode || "dual-core";
      state.onboardingForm.locale = meta.harnessConfig?.locale || state.lang;
      state.onboardingForm.docsStrategy = "thin-route";
      if (Array.isArray(meta.harnessConfig?.hosts) && meta.harnessConfig.hosts.length > 0) {
        state.onboardingForm.hosts = [...meta.harnessConfig.hosts];
      } else if (Array.isArray(meta.scan.suggestedHosts) && meta.scan.suggestedHosts.length > 0) {
        state.onboardingForm.hosts = [meta.scan.suggestedHosts[0]];
      }
    }

    if (state.changes.active.length > 0) {
      const stillExists = state.changes.active.some((c) => c.slug === state.selectedSlug);
      if (!stillExists) state.selectedSlug = state.changes.active[0].slug;
      await loadChangeDetail(state.selectedSlug);
    } else {
      state.selectedSlug = null;
      state.changeDetail = null;
    }

    renderChrome();
    renderActivePanel();
  } catch (err) {
    warnEl.hidden = false;
    warnEl.textContent = `${zh("加载失败", "Failed to load")}: ${err.message}`;
  }
}

async function loadChangeDetail(slug) {
  if (!slug) {
    state.changeDetail = null;
    return;
  }
  const res = await api(`/api/changes/${encodeURIComponent(slug)}`);
  state.changeDetail = res.change;
}

async function loadDoctorIfNeeded(force = false) {
  if (state.doctor && !force) return;
  state.doctor = await api("/api/doctor");
}

async function loadEvalIfNeeded(force = false) {
  if (!state.evalCatalog || force) {
    state.evalCatalog = await api("/api/eval/cases");
  }
  const rep = await api("/api/eval/reports");
  state.evalReports = rep.reports || [];
  if (!state.activeReport && state.evalReports.length > 0) {
    state.activeReport = state.evalReports[0].report;
  }
}

// 10. Sidebar & Topbar Chrome
function renderChrome() {
  if (!state.meta || !state.health) return;
  document.getElementById("version-badge").textContent = `v${state.meta.version}`;
  document.getElementById("workspace-name").textContent = state.meta.workspaceName;
  document.getElementById("workspace-path").textContent = state.meta.workspace;
  document.getElementById("host-indicator").textContent = `${window.location.host} · Local`;

  const kindPill = document.getElementById("workspace-kind-pill");
  const kind = state.meta.dirInfo.kind;
  kindPill.className = `pill ${kind === "adopted" ? "pill-ok" : kind === "empty" ? "pill-accent" : "pill-warn"}`;
  kindPill.textContent =
    kind === "adopted"
      ? zh("已接入", "Adopted")
      : kind === "empty"
        ? zh("空目录", "Empty")
        : zh("存量仓", "Brownfield");

  const dot = document.getElementById("nav-health-dot");
  const lvl = state.health.summaryStatus.level;
  dot.className = `status-dot ${lvl === "healthy" ? "dot-ok" : lvl === "warn" ? "dot-warn" : lvl === "unadopted" ? "dot-muted" : "dot-err"}`;

  const badge = document.getElementById("nav-changes-badge");
  const activeCount = state.changes.active.length;
  badge.hidden = activeCount === 0;
  badge.textContent = String(activeCount);

  const chip = document.getElementById("topbar-mode-chip");
  if (state.meta.harnessConfig) {
    chip.hidden = false;
    chip.textContent = `${state.meta.harnessConfig.mode || "dual-core"} · ${(state.meta.harnessConfig.hosts || []).join(",")}`;
  } else {
    chip.hidden = true;
  }
}

// 11. Panel 1 — Health & Guardrails
function renderHealthPanel() {
  const root = document.getElementById("panel-health");
  root.replaceChildren();
  const h = state.health;
  if (!h) return;

  // KPI Row
  const lvl = h.summaryStatus.level;
  const statusLabel =
    lvl === "unadopted"
      ? zh("待接入", "Not Adopted")
      : lvl === "healthy"
        ? zh("全部绿灯", "Healthy")
        : lvl === "warn"
          ? zh("存在提示", "Advisory")
          : zh("需要处理", "Action Needed");
  const statusPillClass =
    lvl === "unadopted" ? "pill-accent" : lvl === "healthy" ? "pill-ok" : lvl === "warn" ? "pill-warn" : "pill-err";

  if (lvl === "unadopted") {
    root.append(
      el(
        "div",
        { class: "banner banner-info" },
        el("span", {
          text: zh(
            "当前工作区尚未接入 AgentLock Harness（已跳过 v1 强规则校验以避免误报）。点击右侧按钮可预览无损接入方案。",
            "This workspace has not adopted AgentLock Harness yet (strict v1 checks skipped to avoid false alarms). Preview non-destructive onboarding anytime."
          ),
        }),
        el("button", {
          type: "button",
          class: "btn btn-primary btn-sm",
          text: zh("前往向导接入", "Open Onboarding"),
          onclick: () => switchView("onboarding"),
        })
      )
    );
  }

  const hooksActive = Boolean(h.hooks?.active);
  const hooksSwitch = el("button", {
    type: "button",
    role: "switch",
    class: "switch-btn",
    "aria-checked": String(hooksActive),
    "aria-label": zh("切换通用 Git Hooks", "Toggle universal Git hooks"),
    disabled: !h.dirInfo.hasGit || !h.harnessConfig,
    onclick: async () => {
      try {
        const res = await api("/api/hooks/toggle", { method: "POST", body: { enable: !hooksActive } });
        if (!res.ok) {
          toast(zh(`操作未执行: ${res.reason || "请检查自定义 hooksPath"}`, `Skipped: ${res.reason || "custom hooksPath"}`), "err");
        } else {
          toast(
            !hooksActive ? zh("已启用跨工具通用 Git Hooks 护栏", "Universal Git Hooks enabled") : zh("已停用 AgentLock Git Hooks", "AgentLock Git Hooks disabled"),
            "ok"
          );
        }
        await loadAllData();
      } catch (err) {
        toast(err.message, "err");
      }
    },
  });

  const existingBudgets = h.budgets.filter((b) => b.exists);
  const okBudgets = existingBudgets.filter((b) => b.status === "ok").length;

  root.append(
    el(
      "div",
      { class: "kpi-grid" },
      el(
        "div",
        { class: "card kpi-card" },
        el("div", { class: "kpi-head" }, zh("综合健康状态", "Overall Health"), el("span", { class: `pill ${statusPillClass}`, text: statusLabel })),
        el("div", { class: "kpi-value", text: `${h.summaryStatus.criticalIssues} / ${h.summaryStatus.advisoryIssues}` }),
        el("div", { class: "kpi-sub", text: zh("阻断项 / 提示项", "Critical / Advisories") })
      ),
      el(
        "div",
        { class: "card kpi-card" },
        el("div", { class: "kpi-head" }, zh("入口文档预算", "Entry Budgets"), el("span", { class: "pill pill-accent", text: `${okBudgets}/${existingBudgets.length || 3}` })),
        el("div", { class: "kpi-value", text: h.v1Docs.checked ? `${h.v1Docs.files}` : "—" }),
        el("div", { class: "kpi-sub", text: zh("v1 扫描文档总数", "v1 Scanned Markdown Files") })
      ),
      el(
        "div",
        { class: "card kpi-card" },
        el(
          "div",
          { class: "kpi-head" },
          zh("规则零漂移", "Rules Drift"),
          el("span", {
            class: `pill ${h.rules.ok ? "pill-ok" : "pill-err"}`,
            text: h.rules.ok ? zh("零漂移", "Synced") : `${h.rules.driftCount} ${zh("漂移", "drifted")}`,
          })
        ),
        el("div", { class: "kpi-value", text: String(h.rules.sourceCount) }),
        el("div", { class: "kpi-sub", text: zh("单源路径级规则文件", "Single-Source Rule Files") })
      ),
      el(
        "div",
        { class: "card kpi-card" },
        el("div", { class: "kpi-head" }, zh("通用 Git Hooks", "Universal Git Hooks"), hooksSwitch),
        el("div", { class: "kpi-value", text: hooksActive ? "ON" : "OFF" }),
        el("div", {
          class: "kpi-sub",
          text: !h.dirInfo.hasGit
            ? zh("非 Git 仓库", "Not a Git repo")
            : hooksActive
              ? "pre-commit + pre-push"
              : zh("未接管 core.hooksPath", "Not active"),
        })
      )
    )
  );

  // Diagnostics Details Card (transparent breakdown of every critical & advisory item)
  const diag = h.diagnostics || { critical: [], advisory: [] };
  if (diag.critical.length > 0 || diag.advisory.length > 0) {
    const diagBlocks = [];
    if (diag.critical.length > 0) {
      diagBlocks.push(
        el(
          "div",
          { class: "item-list" },
          diag.critical.map((item) =>
            el(
              "div",
              { class: "list-row" },
              el(
                "div",
                { style: "display:flex;align-items:center;gap:8px;flex-wrap:wrap" },
                el("span", { class: "pill pill-err", text: item.category }),
                el("span", { class: "mono-xs", text: item.message })
              )
            )
          )
        )
      );
    }
    if (diag.advisory.length > 0) {
      diagBlocks.push(
        el(
          "details",
          { class: "cli-details", open: diag.critical.length === 0 && diag.advisory.length <= 5 },
          el("summary", { text: `${zh("展开提示项明细", "Show advisory details")} (${diag.advisory.length})` }),
          el(
            "div",
            { class: "item-list", style: "margin-top:8px" },
            diag.advisory.map((item) =>
              el(
                "div",
                { class: "list-row" },
                el(
                  "div",
                  { style: "display:flex;align-items:center;gap:8px;flex-wrap:wrap" },
                  el("span", { class: "pill pill-warn", text: item.category }),
                  el("span", { class: "mono-xs", text: item.message })
                )
              )
            )
          )
        )
      );
    }
    root.append(
      el(
        "div",
        { class: "card" },
        el(
          "div",
          { class: "card-header" },
          el(
            "div",
            {},
            el("h2", { class: "card-title", text: zh("诊断明细（阻断项与提示项）", "Diagnostics Breakdown") }),
            el("p", {
              class: "card-desc",
              text: `${zh("阻断项", "Critical")}: ${diag.critical.length} · ${zh("提示项", "Advisories")}: ${diag.advisory.length}`,
            })
          )
        ),
        diagBlocks
      )
    );
  }

  // Row 2: Entry Budget Meters + Spec & Rules Card
  const budgetRows = h.budgets.map((b) => {
    const pct = Math.min(100, Math.round(Math.max(b.lineRatio, b.charRatio) * 100));
    const fillCls = b.status === "over" ? "fill-err" : b.status === "warn" ? "fill-warn" : b.exists ? "fill-ok" : "fill-muted";
    const pillCls = b.status === "over" ? "pill-err" : b.status === "warn" ? "pill-warn" : b.exists ? "pill-ok" : "pill-muted";
    const statusText = !b.exists ? zh("未创建", "Missing") : b.status === "over" ? zh("超预算", "Over") : b.status === "warn" ? zh("接近上限", "Near Cap") : zh("健康", "OK");
    return el(
      "div",
      { class: "meter-row" },
      el(
        "div",
        { class: "meter-meta" },
        el(
          "div",
          { class: "card-actions" },
          el("span", { class: "mono", text: b.path }),
          b.exists && b.detectedLocale ? el("span", { class: "pill pill-muted", text: b.detectedLocale === "en-US" ? "EN" : "ZH" }) : null
        ),
        el(
          "div",
          { class: "card-actions" },
          el("span", { class: "mono-xs num", text: `${b.lines}/${b.maxLines}L · ${b.chars}/${b.maxChars}C` }),
          el("span", { class: `pill ${pillCls}`, text: statusText })
        )
      ),
      el("div", { class: "meter-track" }, el("div", { class: `meter-fill ${fillCls}`, style: `width:${b.exists ? Math.max(4, pct) : 0}%` }))
    );
  });

  const budgetCard = el(
    "div",
    { class: "card" },
    el(
      "div",
      { class: "card-header" },
      el(
        "div",
        {},
        el("h2", { class: "card-title", text: zh("入口上下文预算（哑铃零税红绿灯）", "Entry Context Budgets (Zero-Tax Meters)") }),
        el("p", { class: "card-desc", text: zh("严控高频常读入口体积，避免拖慢强模型并保护 KV Cache 前缀", "Keep high-frequency entrypoints lean to preserve speed and KV-cache hit rate") })
      )
    ),
    el("div", { class: "meter-list" }, budgetRows),
    h.v1Docs.errors.length > 0
      ? el(
          "div",
          { class: "banner banner-error", style: "margin-top:14px" },
          el("span", { text: `v1 Docs: ${h.v1Docs.errors[0]}${h.v1Docs.errors.length > 1 ? ` (+${h.v1Docs.errors.length - 1})` : ""}` })
        )
      : null,
    cliDisclosure(`alh verify "${h.workspace}"`)
  );

  const compileBtn = el("button", {
    type: "button",
    class: "btn btn-sm",
    text: zh("一键重编译规则", "Compile Rules"),
    disabled: h.rules.sourceCount === 0,
    onclick: async () => {
      try {
        const res = await api("/api/rules/compile", { method: "POST", body: {} });
        toast(zh(`编译完成：写入 ${res.written.length} 份，未变 ${res.unchanged.length} 份`, `Compiled: ${res.written.length} written, ${res.unchanged.length} unchanged`), "ok");
        await loadAllData();
      } catch (err) {
        toast(err.message, "err");
      }
    },
  });

  const specSummary = h.specDiscovery?.hasExistingSpecs
    ? `${zh("已发现规范", "Discovered")}: ${h.specDiscovery.specFiles.join(", ")}`
    : zh("未发现既有 SPEC：自动使用内置 alh change 懒沉淀", "No existing SPEC: built-in alh change flow active");

  const rulesCard = el(
    "div",
    { class: "card" },
    el(
      "div",
      { class: "card-header" },
      el(
        "div",
        {},
        el("h2", { class: "card-title", text: zh("规范发现 & 6 宿主路径级规则", "Spec Discovery & 6-Host Scoped Rules") }),
        el("p", { class: "card-desc", text: specSummary })
      ),
      compileBtn
    ),
    h.rules.sources.length === 0
      ? el("div", { class: "empty-state", text: zh("尚无 .agentlock-harness/rules/*.md 规则源，请先接入项目。", "No .agentlock-harness/rules/*.md source rules yet.") })
      : el(
          "div",
          { class: "item-list" },
          h.rules.sources.map((r) =>
            el(
              "div",
              { class: "list-row" },
              el("span", { class: "mono-xs", text: r.relPath }),
              el("span", {
                class: `pill ${r.alwaysApply ? "pill-accent" : "pill-muted"}`,
                text: r.alwaysApply ? "alwaysApply" : (r.globs || []).join(", ") || "scoped",
              })
            )
          )
        ),
    cliDisclosure(`alh rules compile "${h.workspace}"`)
  );

  root.append(el("div", { class: "grid-2" }, budgetCard, rulesCard));

  // Row 3: Live Verify/Review Stream + Stats Telemetry Chart
  const verifyTerminal = el(
    "pre",
    { class: "terminal" },
    state.verifyLogs.length === 0
      ? zh("点击上方按钮即可流式运行 alh verify 或异构只读 alh review...", "Click a button above to stream alh verify or cross-model alh review...")
      : state.verifyLogs.map((l) =>
          el("div", {
            class: l.stream === "stderr" ? "terminal-line-err" : l.line.includes("✓") || l.line.includes("通过") ? "terminal-line-ok" : "",
            text: l.line,
          })
        )
  );

  const verifyCard = el(
    "div",
    { class: "card" },
    el(
      "div",
      { class: "card-header" },
      el(
        "div",
        {},
        el("h2", { class: "card-title", text: zh("实时确定性校验 & 异构审校", "Live Verify & Cross-Model Review") }),
        el("p", { class: "card-desc", text: zh("通过 SSE 实时输出校验与代码背压日志", "Streams deterministic checks and read-only diff review via SSE") })
      ),
      el(
        "div",
        { class: "card-actions" },
        el(
          "label",
          { class: "check-pill" },
          el("input", {
            type: "checkbox",
            checked: state.verifyStrict,
            onchange: (e) => {
              state.verifyStrict = e.target.checked;
              renderHealthPanel();
            },
          }),
          "--strict"
        ),
        el(
          "label",
          { class: "check-pill" },
          el("input", {
            type: "checkbox",
            checked: state.verifyRunChecks,
            onchange: (e) => {
              state.verifyRunChecks = e.target.checked;
              renderHealthPanel();
            },
          }),
          "--run-checks"
        ),
        el("button", {
          type: "button",
          class: "btn btn-primary btn-sm",
          disabled: state.verifyRunning,
          text: state.verifyRunning ? zh("执行中...", "Running...") : zh("运行 Verify", "Run Verify"),
          onclick: () => runStreamAction("/api/verify", { strict: state.verifyStrict, runChecks: state.verifyRunChecks }),
        }),
        el("button", {
          type: "button",
          class: "btn btn-sm",
          disabled: state.verifyRunning || !h.dirInfo.hasGit,
          text: zh("异构审校", "Cross Review"),
          onclick: () => runStreamAction("/api/review", {}),
        })
      )
    ),
    verifyTerminal,
    cliDisclosure(`alh verify "${h.workspace}"${state.verifyStrict ? " --strict" : ""}${state.verifyRunChecks ? " --run-checks" : ""}`)
  );

  const stats = h.stats || { totalEvents: 0, totalBlocks: 0, totalPasses: 0, totalFails: 0, topBlockedRules: [] };
  const statsCard = el(
    "div",
    { class: "card" },
    el(
      "div",
      { class: "card-header" },
      el(
        "div",
        {},
        el("h2", { class: "card-title", text: zh("护栏拦截可观测性 (alh stats)", "Guardrail Telemetry (alh stats)") }),
        el("p", { class: "card-desc", text: zh("零 PII 本地事件日志聚合", "Zero-PII local event telemetry") })
      )
    ),
    el(
      "div",
      { class: "kpi-grid", style: "grid-template-columns:repeat(3,1fr);margin-bottom:14px" },
      el("div", { class: "list-row" }, el("span", { text: zh("事件", "Events") }), el("strong", { class: "num", text: String(stats.totalEvents || 0) })),
      el("div", { class: "list-row" }, el("span", { text: zh("拦截", "Blocks") }), el("strong", { class: "num", style: "color:var(--err)", text: String(stats.totalBlocks || 0) })),
      el("div", { class: "list-row" }, el("span", { text: zh("放行", "Passes") }), el("strong", { class: "num", style: "color:var(--ok)", text: String(stats.totalPasses || 0) }))
    ),
    renderTopBlockedSvg(stats.topBlockedRules || []),
    cliDisclosure(`alh stats "${h.workspace}"`)
  );

  root.append(el("div", { class: "grid-2" }, verifyCard, statsCard));
}

function renderTopBlockedSvg(rows) {
  if (!rows || rows.length === 0) {
    return el("div", { class: "empty-state", text: zh("暂无护栏拦截记录（工作区洁净或尚未触发拦截）", "No guardrail blocks recorded yet.") });
  }
  const top = rows.slice(0, 6);
  const maxVal = Math.max(1, ...top.map((r) => r.count || 0));
  const rowH = 30;
  const h = top.length * rowH + 12;
  const svg = svgEl("svg", { class: "svg-chart", viewBox: `0 0 440 ${h}`, role: "img", "aria-label": "Top blocked guardrail rules" });
  top.forEach((r, i) => {
    const y = i * rowH + 6;
    const barW = Math.max(8, Math.round(((r.count || 0) / maxVal) * 200));
    svg.append(
      svgEl("text", { x: 4, y: y + 16, fill: "currentColor", "font-size": 11.5, opacity: 0.85 }, String(r.rule || "unknown").slice(0, 26)),
      svgEl("rect", { x: 195, y: y + 5, width: 200, height: 14, rx: 4, fill: "currentColor", opacity: 0.08 }),
      svgEl("rect", { x: 195, y: y + 5, width: barW, height: 14, rx: 4, fill: "#f43f5e" }),
      svgEl("text", { x: 405, y: y + 16, fill: "currentColor", "font-size": 11.5, "font-weight": 600 }, String(r.count || 0))
    );
  });
  return svg;
}

async function runStreamAction(endpoint, payload) {
  state.verifyRunning = true;
  state.verifyLogs = [];
  renderHealthPanel();
  try {
    await apiStream(endpoint, payload, (evName, data) => {
      if (evName === "start") {
        state.verifyLogs.push({ stream: "stdout", line: `$ ${data.command}` });
      } else if (evName === "log") {
        state.verifyLogs.push({ stream: data.stream, line: data.line });
      } else if (evName === "done") {
        toast(data.ok ? zh("校验通过", "Verification passed") : zh("校验发现问题，请查看日志", "Verification reported issues"), data.ok ? "ok" : "err");
      } else if (evName === "error") {
        state.verifyLogs.push({ stream: "stderr", line: `Error: ${data.message}` });
      }
      renderHealthPanel();
    });
  } catch (err) {
    toast(err.message, "err");
  } finally {
    state.verifyRunning = false;
    await loadAllData();
  }
}

// 12. Panel 2 — Onboarding & Doctor
async function renderOnboardingPanel() {
  const root = document.getElementById("panel-onboarding");
  root.replaceChildren();
  if (!state.meta) return;
  if (!state.doctor) {
    root.append(el("div", { class: "card", text: zh("正在体检本机工具链...", "Scanning local toolchain...") }));
    await loadDoctorIfNeeded();
  }
  root.replaceChildren();

  const { dirInfo, catalog, scan, workspace } = state.meta;
  const f = state.onboardingForm;
  const isInitFlow = dirInfo.isEmpty;

  const bannerMsg =
    dirInfo.kind === "empty"
      ? zh("当前为空目录：将采用「绿地新项目初始化 (alh init)」流程。", "Empty directory detected: Greenfield `alh init` flow.")
      : dirInfo.kind === "adopted"
        ? zh("当前仓库已接入 AgentLock Harness：你可以预览增量更新或重新配置目标宿主。", "Repository already adopted: preview incremental updates or reconfigure hosts.")
        : zh("检测到存量业务仓库：将采用「零填表无损接入 (alh adopt --lean)」，绝不覆盖既有文档。", "Brownfield repository detected: zero-tax non-destructive `alh adopt --lean` flow.");

  root.append(el("div", { class: `banner ${dirInfo.kind === "adopted" ? "banner-ok" : "banner-info"}` }, el("span", { text: bannerMsg })));

  // Wizard Card
  const modeSelect = el(
    "select",
    {
      class: "select",
      onchange: (e) => {
        f.mode = e.target.value;
        state.adoptPreview = null;
        renderOnboardingPanel();
      },
    },
    catalog.modes.map((m) => el("option", { value: m.id, selected: f.mode === m.id, text: `${m.id} — ${state.lang === "en-US" ? m.enName : m.name}` }))
  );

  const profileSelect = el(
    "select",
    {
      class: "select",
      onchange: (e) => {
        f.profile = e.target.value;
        state.adoptPreview = null;
        renderOnboardingPanel();
      },
    },
    catalog.profiles.map((p) => el("option", { value: p.value, selected: f.profile === p.value, text: `${p.value} (${p.label})` }))
  );

  const stackSelect = el(
    "select",
    {
      class: "select",
      onchange: (e) => {
        f.stack = e.target.value;
        state.adoptPreview = null;
        renderOnboardingPanel();
      },
    },
    catalog.stacks.map((s) => el("option", { value: s.value, selected: f.stack === s.value, text: s.label }))
  );

  const hostPills = el(
    "div",
    { class: "host-pills" },
    catalog.hosts.map((host) =>
      el(
        "label",
        { class: "check-pill" },
        el("input", {
          type: "checkbox",
          checked: f.hosts.includes(host),
          onchange: (e) => {
            if (e.target.checked) f.hosts = [...new Set([...f.hosts, host])];
            else f.hosts = f.hosts.filter((x) => x !== host);
            if (f.hosts.length === 0) f.hosts = ["codex"];
            state.adoptPreview = null;
            renderOnboardingPanel();
          },
        }),
        host
      )
    )
  );

  const optRow = el(
    "div",
    { class: "host-pills", style: "margin-top:12px" },
    el(
      "label",
      { class: "check-pill" },
      el("input", {
        type: "checkbox",
        checked: f.lean,
        onchange: (e) => {
          f.lean = e.target.checked;
          state.adoptPreview = null;
          renderOnboardingPanel();
        },
      }),
      zh("哑铃零税 (--lean，跳过常驻 Skills 税)", "Dumbbell Zero-Tax (--lean)")
    ),
    el(
      "label",
      { class: "check-pill" },
      el("input", {
        type: "checkbox",
        checked: f.installGitHooks,
        onchange: (e) => {
          f.installGitHooks = e.target.checked;
          state.adoptPreview = null;
          renderOnboardingPanel();
        },
      }),
      zh("自动挂载通用 Git Hooks", "Auto-install Git Hooks")
    ),
    el(
      "label",
      { class: "check-pill" },
      el("input", {
        type: "checkbox",
        checked: f.locale === "en-US",
        onchange: (e) => {
          f.locale = e.target.checked ? "en-US" : "zh-CN";
          state.adoptPreview = null;
          renderOnboardingPanel();
        },
      }),
      "en-US Templates"
    )
  );

  const previewBtn = el("button", {
    type: "button",
    class: "btn",
    text: zh("1. 预览变更文件树 (Dry-Run)", "1. Preview Changes (Dry-Run)"),
    onclick: async () => {
      try {
        const endpoint = isInitFlow ? "/api/init/preview" : "/api/adopt/preview";
        const body = {
          mode: f.mode,
          profile: f.profile,
          stack: f.stack,
          hosts: f.hosts,
          lean: f.lean,
          locale: f.locale,
          docsStrategy: f.docsStrategy,
          noGitHooks: !f.installGitHooks,
          installGitHooks: f.installGitHooks,
          skipEnvCheck: true,
        };
        state.adoptPreview = await api(endpoint, { method: "POST", body });
        if (state.adoptPreview.ok === false) {
          toast(state.adoptPreview.error || zh("预览失败", "Preview failed"), "err");
        } else {
          toast(zh("只读预览完成，尚未写入或移动任何文件", "Dry-run preview ready (0 files mutated)"), "info");
        }
        renderOnboardingPanel();
      } catch (err) {
        toast(err.message, "err");
      }
    },
  });

  const isArchiveSwitch = !isInitFlow && f.docsStrategy === "archive-switch";
  const applyBtn = el("button", {
    type: "button",
    class: "btn btn-primary",
    text: isInitFlow
      ? zh("2. 确认初始化写入", "2. Apply Init")
      : isArchiveSwitch
        ? zh("2. 确认归档并切换全套体系", "2. Archive & Switch")
        : zh("2. 确认无损接入写入", "2. Apply Adopt"),
    onclick: async () => {
      const cliCmd =
        state.adoptPreview?.cliCommand ||
        (isInitFlow
          ? `alh init "${workspace}" --mode ${f.mode} --profile ${f.profile} --stack ${f.stack} --hosts ${f.hosts.join(",")}${f.lean ? " --lean" : ""} -y`
          : `alh adopt "${workspace}" --hosts ${f.hosts.join(",")}${f.lean ? " --lean" : ""}${isArchiveSwitch ? ` --profile ${f.profile} --docs-strategy archive-switch --confirm-archive` : ""}`);
      const archivedCount = state.adoptPreview?.archivePlan?.moves?.length ?? scan?.existingDocs?.length ?? 0;
      const ok = await confirmAction({
        title: isInitFlow
          ? zh("确认初始化项目脚手架？", "Confirm Project Initialization?")
          : isArchiveSwitch
            ? zh("二次确认：归档旧文档并切换全套 AgentLock 体系？", "Double-Confirm: Archive Legacy Docs & Switch?")
            : zh("确认写入 AgentLock Harness 接入文件？", "Confirm Repository Adoption?"),
        desc: isArchiveSwitch
          ? zh(
              `将把既有文档（约 ${archivedCount} 项）非破坏性移入 docs/legacy-archive/（自动排除检索，不删除任何文件），生成 Profile=${f.profile} 纯净骨架与「旧文档 × 源码」双向蒸馏 DAG 任务。建议先在独立 Git 分支操作！`,
              `Safely moves ~${archivedCount} legacy doc item(s) to docs/legacy-archive/ (auto-excluded from validation/search, 0 files deleted), scaffolds Profile=${f.profile}, and seeds dual-source (archive x live code) DAG distillation tasks. Use a dedicated Git branch!`
            )
          : zh("将依据所选配置写入受控文件（已存在的用户手写文档不会被覆盖）。", "Writes managed harness files only; existing hand-authored docs are preserved."),
        cliCommand: cliCmd,
      });
      if (!ok) return;
      try {
        const endpoint = isInitFlow ? "/api/init/apply" : "/api/adopt/apply";
        const res = await api(endpoint, {
          method: "POST",
          body: {
            confirmed: true,
            confirmArchive: isArchiveSwitch,
            docsStrategy: f.docsStrategy,
            mode: f.mode,
            profile: f.profile,
            stack: f.stack,
            hosts: f.hosts,
            lean: f.lean,
            locale: f.locale,
            noGitHooks: !f.installGitHooks,
            installGitHooks: f.installGitHooks,
            skipEnvCheck: true,
          },
        });
        state.adoptPreview = res;
        toast(
          isArchiveSwitch
            ? zh("归档切换完成！已生成 MIGRATION_PLAN.md 与双向蒸馏 DAG 任务。", "Archive-switch complete! MIGRATION_PLAN.md & DAG tasks created.")
            : zh("写入完成！已刷新项目健康度。", "Applied successfully! Health refreshed."),
          "ok"
        );
        await loadAllData();
      } catch (err) {
        toast(err.message, "err");
      }
    },
  });

  const previewSection = (() => {
    if (!state.adoptPreview) return null;
    if (state.adoptPreview.ok === false) {
      return el("div", { class: "banner banner-error", style: "margin-top:14px" }, el("span", { text: state.adoptPreview.error || "Preview blocked" }));
    }
    const isDry = Boolean(state.adoptPreview.dryRun);
    const files = isDry
      ? state.adoptPreview.harnessPlanned ||
        (state.adoptPreview.harnessResult?.actions || [])
          .filter((a) => a.action === "create" || a.action === "update")
          .map((a) => a.path)
      : state.adoptPreview.harnessWritten || state.adoptPreview.harnessResult?.writtenFiles || [];
    const ruleFiles = state.adoptPreview.rulesResult?.written || state.adoptPreview.rulesResult?.plannedStarterRules || [];
    const ap = state.adoptPreview.archivePlan;
    const blocks = [];

    if (ap && ap.ok) {
      blocks.push(
        el(
          "div",
          { style: "display:flex;flex-direction:column;gap:6px" },
          el(
            "div",
            { class: "meter-meta" },
            el("strong", { text: zh(`归档移动计划 → ${ap.archiveDir}/（自动加入 docs.config.json exclude）`, `Archive Move Plan → ${ap.archiveDir}/ (auto-excluded)`) }),
            el("span", { class: "pill pill-warn", text: `${ap.moves.length} ${zh("项移动", "moves")}` })
          ),
          el(
            "div",
            { class: "file-tree" },
            ap.moves.length === 0
              ? el("span", { text: zh("（无需要移动的既有旧文档）", "(No legacy docs to move)") })
              : ap.moves.map((m) => el("div", { text: `→ ${m.from}  ⇒  ${m.to}` }))
          )
        )
      );
      if (ap.plannedTasks?.length > 0) {
        blocks.push(
          el(
            "div",
            { style: "display:flex;flex-direction:column;gap:6px" },
            el(
              "div",
              { class: "meter-meta" },
              el("strong", { text: zh("将自动创建的「旧文档 × 源码」双向蒸馏 DAG 任务", "Planned Dual-Source Distillation DAG Tasks") }),
              el("span", { class: "pill pill-accent", text: `${ap.plannedTasks.length} tasks` })
            ),
            el(
              "div",
              { class: "file-tree" },
              ap.plannedTasks.map((tk) => el("div", { text: `[${tk.priority}] ${tk.title}` }))
            )
          )
        );
      }
    }

    blocks.push(
      el(
        "div",
        { style: "display:flex;flex-direction:column;gap:6px" },
        el(
          "div",
          { class: "meter-meta" },
          el("strong", { text: isDry ? zh("预览计划写入受控文件", "Planned Managed Files (Dry-Run)") : zh("实际已写入受控文件", "Written Managed Files") }),
          el("span", { class: "pill pill-accent", text: `${files.length + ruleFiles.length} ${zh("份", "files")}` })
        ),
        el(
          "div",
          { class: "file-tree" },
          files.length + ruleFiles.length === 0
            ? el("span", { text: zh("（所有受控文件均为最新，无需变更）", "(All managed files up to date)") })
            : [...files, ...ruleFiles].map((p) => el("div", { text: `+ ${p}` }))
        )
      )
    );

    return el("div", { style: "margin-top:14px;display:flex;flex-direction:column;gap:12px" }, blocks);
  })();

  const selectedModeObj = catalog.modes.find((m) => m.id === f.mode);
  const selectedProfileObj = catalog.profiles.find((p) => p.value === f.profile);
  const profileDocsHint =
    selectedProfileObj?.docs?.length > 0
      ? `${zh("额外注入专题模板", "Adds topic templates")}: ${selectedProfileObj.docs.join(", ")}`
      : zh("0 份额外空壳专题（仅核心入口与只读工具，存量仓防冗余首选）", "0 extra topic templates (lean core entries only; best for brownfield)");

  const strategyPicker =
    !isInitFlow && scan?.hasLegacyDocs
      ? el(
          "div",
          { style: "margin-top:14px" },
          el("div", {
            class: "field-label",
            text: zh(
              `检测到存量旧文档（docs/ 下 ${scan.existingDocs?.length || 0} 份${scan.hasUntrackedCoreDocs ? " + 根入口文档" : ""}）— 请选择接入策略`,
              `Existing legacy docs detected (${scan.existingDocs?.length || 0} in docs/${scan.hasUntrackedCoreDocs ? " + root entries" : ""}) — Choose Strategy`
            ),
          }),
          el(
            "div",
            { class: "strategy-grid" },
            el(
              "button",
              {
                type: "button",
                class: `strategy-card ${f.docsStrategy === "thin-route" ? "active" : ""}`,
                onclick: () => {
                  f.docsStrategy = "thin-route";
                  f.profile = "minimal";
                  state.adoptPreview = null;
                  renderOnboardingPanel();
                },
              },
              el(
                "div",
                { class: "strategy-title" },
                el("span", { text: zh("策略 1：薄路由保留旧文档", "Strategy 1: Thin-Route (Preserve)") }),
                el("span", { class: "pill pill-ok", text: zh("推荐默认", "Recommended") })
              ),
              el("div", {
                class: "strategy-desc",
                text: zh(
                  "绝不移动或覆盖原有文档，自动降级为 minimal 避免生成平行空壳模板；在 00-context.md 建立旧文档索引，立即启用全部 0 Token 护栏。",
                  "Leaves existing docs untouched, locks minimal to avoid duplicate Drafts, indexes existing docs in 00-context.md, and enables all zero-token guardrails."
                ),
              })
            ),
            el(
              "button",
              {
                type: "button",
                class: `strategy-card ${f.docsStrategy === "archive-switch" ? "active-warn" : ""}`,
                onclick: () => {
                  f.docsStrategy = "archive-switch";
                  if (f.profile === "minimal" && scan.stackSuggestedProfile) {
                    f.profile = scan.stackSuggestedProfile;
                  }
                  state.adoptPreview = null;
                  renderOnboardingPanel();
                },
              },
              el(
                "div",
                { class: "strategy-title" },
                el("span", { text: zh("策略 2：归档隔离 + 双向蒸馏切换", "Strategy 2: Archive & Cross-Distill") }),
                el("span", { class: "pill pill-warn", text: zh("需二次确认", "Confirm Required") })
              ),
              el("div", {
                class: "strategy-desc",
                text: zh(
                  "将旧文档非破坏性移入 docs/legacy-archive/（自动排除检索防错乱），按所选领域模板建新骨架，并生成「旧文档 × 源码」双向蒸馏 DAG 任务（绝不盲信代码把 Bug 洗白成规范）。",
                  "Safely moves old docs to docs/legacy-archive/ (auto-excluded), scaffolds chosen Domain Profile, and seeds Archive x Live-Code DAG distillation tasks."
                ),
              })
            )
          ),
          f.docsStrategy === "archive-switch"
            ? el(
                "div",
                { class: "banner banner-warn", style: "margin-top:10px" },
                el("span", {
                  text: zh(
                    "提醒：归档移动会改变原 docs/ 路径，可能影响外部链接或静态站构建。强烈建议先切独立 Git 分支，并先点「1. 预览变更文件树」核对移动清单。",
                    "Notice: Moving docs/ may affect external links or static-site builds. Switch to a dedicated Git branch and click Preview first."
                  ),
                })
              )
            : null
        )
      : null;

  const defaultCli = isInitFlow
    ? `alh init "${workspace}" --mode ${f.mode} --profile ${f.profile} --stack ${f.stack} --hosts ${f.hosts.join(",")}${f.lean ? " --lean" : ""}${f.installGitHooks ? " --install-git-hooks" : ""} -y`
    : `alh adopt "${workspace}"${f.lean ? " --lean" : ""} --hosts ${f.hosts.join(",")}${f.mode !== "dual-core" ? ` --mode ${f.mode}` : ""}${isArchiveSwitch ? ` --profile ${f.profile} --docs-strategy archive-switch --confirm-archive` : ""}${!f.installGitHooks ? " --no-git-hooks" : ""}`;

  root.append(
    el(
      "div",
      { class: "card" },
      el(
        "div",
        { class: "card-header" },
        el(
          "div",
          {},
          el("h2", { class: "card-title", text: isInitFlow ? zh("绿地项目初始化向导", "Greenfield Init Wizard") : zh("存量仓库零税接入向导", "Brownfield Adoption Wizard") }),
          el("p", {
            class: "card-desc",
            text: `${zh("探测技术栈", "Detected stack")}: ${(scan?.detectedStacks || []).map((s) => s.label).join(" + ") || "Custom"} | test: ${scan?.commands?.test || "—"}`,
          })
        ),
        el("div", { class: "card-actions" }, previewBtn, applyBtn)
      ),
      strategyPicker,
      el(
        "div",
        { class: "form-grid", style: "margin-top:14px" },
        el(
          "label",
          { class: "field" },
          el("span", { class: "field-label", text: zh("工程模式 (Mode)", "Harness Mode") }),
          modeSelect,
          selectedModeObj ? el("span", { class: "field-hint", text: selectedModeObj.description }) : null
        ),
        el(
          "label",
          { class: "field" },
          el("span", { class: "field-label", text: zh("领域模板 (Profile)", "Domain Profile") }),
          profileSelect,
          el("span", { class: "field-hint", text: profileDocsHint })
        ),
        isInitFlow ? el("label", { class: "field" }, el("span", { class: "field-label", text: zh("技术栈 (Stack)", "Tech Stack") }), stackSelect) : el("div", {})
      ),
      el("div", { style: "margin-top:12px" }, el("div", { class: "field-label", style: "margin-bottom:6px", text: zh("目标 AI 宿主（建议 --lean 仅选主力宿主）", "Target AI Hosts (keep lean)") }), hostPills),
      optRow,
      previewSection,
      cliDisclosure(state.adoptPreview?.cliCommand || defaultCli)
    )
  );

  // Doctor Card
  const doc = state.doctor;
  const activePkgManagers = Array.isArray(doc.pkgManagers)
    ? doc.pkgManagers
    : Object.entries(doc.pkgManagers || {})
        .filter(([, ok]) => Boolean(ok))
        .map(([name]) => name);
  root.append(
    el(
      "div",
      { class: "card" },
      el(
        "div",
        { class: "card-header" },
        el(
          "div",
          {},
          el("h2", { class: "card-title", text: zh("本机工具链与 AI CLI 体检 (alh doctor)", "Local Toolchain & CLI Doctor") }),
          el("p", { class: "card-desc", text: `${doc.platform} (${doc.arch}) · Package Managers: ${activePkgManagers.join(", ") || "none"}` })
        ),
        el("button", {
          type: "button",
          class: "btn btn-sm",
          text: zh("重新体检", "Re-scan"),
          onclick: async () => {
            await loadDoctorIfNeeded(true);
            renderOnboardingPanel();
          },
        })
      ),
      el(
        "div",
        { class: "doctor-grid" },
        (doc.tools || []).map((tool) =>
          el(
            "div",
            { class: "doctor-card" },
            el(
              "div",
              { class: "kpi-head" },
              el("strong", { text: tool.name }),
              el("span", { class: `pill ${tool.installed ? "pill-ok" : "pill-warn"}`, text: tool.installed ? zh("已就绪", "Ready") : zh("缺失", "Missing") })
            ),
            el("div", { class: "mono-xs", style: "color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap", text: tool.installed ? tool.version || tool.cmd : tool.resolvedInstallCmd || "Manual install" }),
            !tool.installed && tool.resolvedInstallCmd
              ? el("button", {
                  type: "button",
                  class: "btn btn-xs",
                  style: "margin-top:4px;align-self:flex-start",
                  text: zh("一键安装", "Install"),
                  onclick: async () => {
                    const ok = await confirmAction({
                      title: `${zh("安装工具", "Install")} ${tool.name}?`,
                      desc: zh("将在本机执行以下安装命令，请确认安全后再继续。", "Executes the install command below on this machine."),
                      cliCommand: tool.resolvedInstallCmd,
                    });
                    if (!ok) return;
                    try {
                      toast(`${zh("正在安装", "Installing")} ${tool.id}...`, "info");
                      const res = await api("/api/doctor/install", { method: "POST", body: { toolId: tool.id } });
                      toast(res.ok ? `${tool.id} ${zh("安装成功", "installed")}` : `${tool.id} ${zh("安装失败", "failed")}: ${res.stderr || ""}`, res.ok ? "ok" : "err");
                      await loadDoctorIfNeeded(true);
                      renderOnboardingPanel();
                    } catch (err) {
                      toast(err.message, "err");
                    }
                  },
                })
              : null
          )
        )
      ),
      cliDisclosure("alh doctor --fix")
    )
  );
}

// 13. Panel 3 — Spec Change Board & DAG Ledger
function renderChangesPanel() {
  const root = document.getElementById("panel-changes");
  root.replaceChildren();

  const { active, archived } = state.changes;
  const detail = state.changeDetail;

  // Left List
  const listCard = el(
    "div",
    { class: "card" },
    el(
      "div",
      { class: "card-header" },
      el("h2", { class: "card-title", text: zh("变更包列表", "Changes") }),
      el("button", {
        type: "button",
        class: "btn btn-primary btn-xs",
        text: zh("+ 新建", "+ New"),
        onclick: () => {
          document.getElementById("new-change-error").hidden = true;
          document.getElementById("input-change-slug").value = "";
          document.getElementById("input-change-title").value = "";
          document.getElementById("dialog-new-change").showModal();
        },
      })
    ),
    active.length === 0
      ? el("div", { class: "empty-state", text: zh("暂无活跃变更包。点击「+ 新建」开启轻量 Spec 变更流。", "No active changes. Click '+ New' to start a lightweight change flow.") })
      : el(
          "div",
          { class: "item-list" },
          active.map((ch) =>
            el(
              "button",
              {
                type: "button",
                class: `change-nav-btn ${ch.slug === state.selectedSlug ? "active" : ""}`,
                onclick: async () => {
                  state.selectedSlug = ch.slug;
                  await loadChangeDetail(ch.slug);
                  renderChangesPanel();
                },
              },
              el(
                "div",
                { class: "kpi-head" },
                el("strong", { class: "mono-xs", text: ch.slug }),
                el("span", {
                  class: `pill ${ch.readyToArchive ? "pill-ok" : "pill-warn"}`,
                  text: `${ch.acceptance.checked}/${ch.acceptance.total}`,
                })
              ),
              el("span", { style: "font-size:12px;color:var(--text-muted)", text: ch.readyToArchive ? zh("可归档沉淀 SPEC", "Ready to archive") : zh("待完成验收项", "Pending acceptance") })
            )
          )
        ),
    archived.length > 0
      ? el(
          "div",
          { style: "margin-top:14px" },
          el("div", { class: "field-label", style: "margin-bottom:6px", text: `${zh("已归档", "Archived")} (${archived.length})` }),
          el(
            "div",
            { class: "item-list" },
            archived.slice(0, 6).map((name) => el("div", { class: "list-row mono-xs", text: name }))
          )
        )
      : null
  );

  // Right Editor
  let editorCard;
  if (!detail) {
    editorCard = el(
      "div",
      { class: "card" },
      el("div", { class: "empty-state", text: zh("请在左侧选择或创建一个活跃变更包，以编辑 delta.md 并勾选 acceptance.md。", "Select or create an active change on the left to edit delta.md and check off acceptance.md.") })
    );
  } else {
    const deltaArea = el("textarea", { class: "textarea", value: detail.delta });
    const allChecked = detail.readyToArchive;
    const saveDeltaBtn = el("button", {
      type: "button",
      class: "btn btn-sm",
      text: zh("保存 delta.md", "Save delta.md"),
      onclick: async () => {
        try {
          const res = await api(`/api/changes/${encodeURIComponent(detail.slug)}`, {
            method: "PUT",
            body: { delta: deltaArea.value },
          });
          state.changeDetail = res.change;
          toast(zh("已保存 delta.md", "Saved delta.md"), "ok");
        } catch (err) {
          toast(err.message, "err");
        }
      },
    });

    const archiveBtn = el("button", {
      type: "button",
      class: `btn btn-sm ${allChecked ? "btn-success" : ""}`,
      disabled: !allChecked,
      text: zh("归档并沉淀至 SPEC.md", "Archive & Crystallize SPEC.md"),
      onclick: async () => {
        const ok = await confirmAction({
          title: `${zh("归档变更包", "Archive Change")} "${detail.slug}"?`,
          desc: zh("将归档至 changes/archive/ 并自动把验证通过的契约沉淀至 docs/06-dev-guide/SPEC.md。", "Moves change to archive/ and crystallizes verified contracts into docs/06-dev-guide/SPEC.md."),
          cliCommand: `alh change archive ${detail.slug}`,
        });
        if (!ok) return;
        try {
          const res = await api(`/api/changes/${encodeURIComponent(detail.slug)}/archive`, {
            method: "POST",
            body: { syncSpec: true },
          });
          toast(zh(`归档成功！已同步 ${res.specSync?.path || "SPEC.md"}`, `Archived & synced ${res.specSync?.path || "SPEC.md"}`), "ok");
          state.selectedSlug = null;
          await loadAllData();
        } catch (err) {
          toast(err.message, "err");
        }
      },
    });

    const checklistEl =
      detail.checklist.length === 0
        ? el("div", { class: "empty-state", text: zh("acceptance.md 中尚未定义 - [ ] 复选框条目。", "No - [ ] checklist items found in acceptance.md.") })
        : el(
            "div",
            { class: "ac-list" },
            detail.checklist.map((item) =>
              el(
                "label",
                { class: `ac-item ${item.checked ? "checked" : ""}` },
                el("input", {
                  type: "checkbox",
                  checked: item.checked,
                  onchange: async (e) => {
                    try {
                      const res = await api(`/api/changes/${encodeURIComponent(detail.slug)}`, {
                        method: "PUT",
                        body: { toggleLineIndex: item.lineIndex, checked: e.target.checked },
                      });
                      state.changeDetail = res.change;
                      const listRes = await api("/api/changes");
                      state.changes = { active: listRes.active || [], archived: listRes.archived || [] };
                      renderChangesPanel();
                    } catch (err) {
                      toast(err.message, "err");
                    }
                  },
                }),
                el("span", { class: "ac-text", text: item.text })
              )
            )
          );

    editorCard = el(
      "div",
      { class: "card" },
      el(
        "div",
        { class: "card-header" },
        el(
          "div",
          {},
          el("h2", { class: "card-title mono", text: detail.slug }),
          el("p", {
            class: "card-desc",
            text: `${zh("验收进度", "Acceptance")}: ${detail.acceptance.checked}/${detail.acceptance.total}${allChecked ? zh(" · 已全部勾选，可归档！", " · All checked, ready to archive!") : ""}`,
          })
        ),
        el("div", { class: "card-actions" }, saveDeltaBtn, archiveBtn)
      ),
      el(
        "div",
        { class: "grid-2" },
        el("div", { class: "field" }, el("span", { class: "field-label", text: "delta.md" }), deltaArea),
        el("div", { class: "field" }, el("span", { class: "field-label", text: "acceptance.md" }), checklistEl)
      ),
      cliDisclosure(`alh change status ${detail.slug} && alh change archive ${detail.slug}`)
    );
  }

  root.append(el("div", { class: "grid-split" }, listCard, editorCard));

  // DAG Task Ledger Card
  const td = state.tasksData;
  const titleInput = el("input", { class: "input", placeholder: zh("新任务标题...", "New task title...") });
  const prioSelect = el(
    "select",
    { class: "select", style: "width:90px" },
    ["P0", "P1", "P2"].map((p) => el("option", { value: p, selected: p === "P1", text: p }))
  );
  const depsInput = el("input", { class: "input mono", style: "width:160px", placeholder: zh("依赖 ID (如 T-001)", "Depends (e.g. T-001)") });
  const addTaskBtn = el("button", {
    type: "button",
    class: "btn btn-primary btn-sm",
    text: zh("添加任务", "Add Task"),
    onclick: async () => {
      const title = titleInput.value.trim();
      if (!title) return;
      try {
        await api("/api/tasks", {
          method: "POST",
          body: { title, priority: prioSelect.value, dependsOn: depsInput.value, change: state.selectedSlug },
        });
        toast(zh("已添加 DAG 任务", "DAG task added"), "ok");
        await loadAllData();
      } catch (err) {
        toast(err.message, "err");
      }
    },
  });

  const taskRows =
    td.tasks.length === 0
      ? el("div", { class: "empty-state", text: zh("DAG 任务账本为空。适合多步骤依赖任务调度与 Ralph 循环。", "DAG task ledger is empty.") })
      : el(
          "div",
          { class: "item-list" },
          td.tasks.map((task) => {
            const stClass = task.status === "done" ? "pill-ok" : task.status === "blocked" ? "pill-err" : task.isReady ? "pill-accent" : "pill-muted";
            const acts = [];
            if (task.status === "todo" && task.isReady) {
              acts.push(
                el("button", {
                  type: "button",
                  class: "btn btn-xs",
                  text: "Claim",
                  onclick: () => doTaskAction(task.id, "claim"),
                })
              );
            }
            if (task.status === "in_progress" || task.status === "todo") {
              acts.push(
                el("button", {
                  type: "button",
                  class: "btn btn-success btn-xs",
                  text: "Done",
                  onclick: () => doTaskAction(task.id, "done"),
                })
              );
            }
            if (task.status === "in_progress" || task.status === "blocked") {
              acts.push(
                el("button", {
                  type: "button",
                  class: "btn btn-ghost btn-xs",
                  text: "Release",
                  onclick: () => doTaskAction(task.id, "release"),
                })
              );
            }
            return el(
              "div",
              { class: "list-row" },
              el(
                "div",
                { style: "display:flex;align-items:center;gap:8px;flex-wrap:wrap" },
                el("span", { class: "mono-xs", style: "font-weight:700", text: task.id }),
                el("span", { class: "pill pill-muted", text: task.priority }),
                el("span", { class: `pill ${stClass}`, text: task.isReady && task.status === "todo" ? "ready" : task.status }),
                el("span", { text: task.title }),
                task.dependsOn?.length ? el("span", { class: "mono-xs", style: "color:var(--text-muted)", text: `← ${task.dependsOn.join(", ")}` }) : null
              ),
              el("div", { class: "card-actions" }, acts)
            );
          })
        );

  root.append(
    el(
      "div",
      { class: "card" },
      el(
        "div",
        { class: "card-header" },
        el(
          "div",
          {},
          el("h2", { class: "card-title", text: zh("零依赖 DAG 任务账本 (alh task)", "Zero-DB DAG Task Ledger (alh task)") }),
          el("p", {
            class: "card-desc",
            text: `${zh("总计", "Total")}: ${td.tasks.length} · ${zh("就绪可执行", "Ready")}: ${td.readyCount}${td.hasCycle ? " · ⚠ CYCLE DETECTED" : ""}`,
          })
        )
      ),
      el("div", { style: "display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap" }, titleInput, prioSelect, depsInput, addTaskBtn),
      taskRows,
      cliDisclosure(`alh task graph "${state.meta?.workspace || "."}"`)
    )
  );
}

async function doTaskAction(id, action) {
  try {
    await api(`/api/tasks/${encodeURIComponent(id)}/action`, { method: "POST", body: { action } });
    toast(`${id} → ${action}`, "ok");
    await loadAllData();
  } catch (err) {
    toast(err.message, "err");
  }
}

// 14. Panel 4 — Eval Lab
const evalConfig = { suite: "core", agent: "mock-oracle", arms: ["baseline", "v1", "v3"] };

async function renderEvalPanel() {
  const root = document.getElementById("panel-eval");
  if (!state.evalCatalog) {
    root.replaceChildren(el("div", { class: "card", text: zh("正在加载评测套件目录...", "Loading eval suites...") }));
    await loadEvalIfNeeded();
  }
  root.replaceChildren();

  const cat = state.evalCatalog;
  const suiteSelect = el(
    "select",
    {
      class: "select",
      onchange: (e) => {
        evalConfig.suite = e.target.value;
        renderEvalPanel();
      },
    },
    Object.entries(cat.suites).map(([k, list]) => el("option", { value: k, selected: evalConfig.suite === k, text: `${k} (${list.length} cases: ${list.join(", ")})` }))
  );

  const driverSelect = el(
    "select",
    {
      class: "select",
      onchange: (e) => {
        evalConfig.agent = e.target.value;
        renderEvalPanel();
      },
    },
    cat.drivers.map((d) =>
      el("option", {
        value: d.id,
        selected: evalConfig.agent === d.id,
        text: `${d.id}${d.isSimulator ? " (Simulator)" : d.available ? " (CLI Ready)" : " (Not Installed)"}`,
      })
    )
  );

  const armPills = el(
    "div",
    { class: "host-pills" },
    cat.arms.map((arm) =>
      el(
        "label",
        { class: "check-pill" },
        el("input", {
          type: "checkbox",
          checked: evalConfig.arms.includes(arm),
          onchange: (e) => {
            if (e.target.checked) evalConfig.arms = [...new Set([...evalConfig.arms, arm])];
            else evalConfig.arms = evalConfig.arms.filter((a) => a !== arm);
            if (evalConfig.arms.length === 0) evalConfig.arms = ["baseline", "v3"];
            renderEvalPanel();
          },
        }),
        arm
      )
    )
  );

  const runBtn = el("button", {
    type: "button",
    class: "btn btn-primary btn-sm",
    disabled: state.evalRunning,
    text: state.evalRunning ? zh("消融运行中...", "Running Suite...") : zh("启动消融评测", "Run Eval Suite"),
    onclick: runEvalFromUi,
  });

  const historySelect =
    state.evalReports.length > 0
      ? el(
          "select",
          {
            class: "select",
            style: "max-width:260px",
            onchange: (e) => {
              const found = state.evalReports.find((r) => r.id === e.target.value);
              if (found) {
                state.activeReport = found.report;
                renderEvalPanel();
              }
            },
          },
          el("option", { value: "", text: zh("加载本地历史 report.json...", "Load local report.json...") }),
          state.evalReports.map((r) => el("option", { value: r.id, text: `${r.name} (${r.agent})` }))
        )
      : null;

  const cliCmd = `alh eval run --suite ${evalConfig.suite} --agent ${evalConfig.agent} --compare ${evalConfig.arms.join(",")}`;

  root.append(
    el(
      "div",
      { class: "card" },
      el(
        "div",
        { class: "card-header" },
        el(
          "div",
          {},
          el("h2", { class: "card-title", text: zh("消融评测配置", "Ablation Benchmark Runner") }),
          el("p", {
            class: "card-desc",
            text: evalConfig.agent.startsWith("mock-")
              ? zh("提示：mock-oracle / mock-naive 仅用于验证本地夹具与判分器，不代表真实 LLM 精度。", "Note: mock-oracle / mock-naive test graders only, not real LLM accuracy.")
              : zh("将通过真实 CLI 驱动隔离运行对照实验，并采集 Token 与 KV Cache 指标。", "Runs isolated Git fixtures against real CLI driver with Token & Cache telemetry."),
          })
        ),
        el("div", { class: "card-actions" }, historySelect, runBtn)
      ),
      el(
        "div",
        { class: "grid-2" },
        el("label", { class: "field" }, el("span", { class: "field-label", text: zh("评测套件 (Suite)", "Suite") }), suiteSelect),
        el("label", { class: "field" }, el("span", { class: "field-label", text: zh("驱动 (Driver)", "Driver") }), driverSelect)
      ),
      el("div", { style: "margin-top:12px" }, el("div", { class: "field-label", style: "margin-bottom:6px", text: zh("对照组 (Arms)", "Comparison Arms") }), armPills),
      state.evalRunning || state.evalProgress.total > 0
        ? el(
            "div",
            { style: "margin-top:14px" },
            el(
              "div",
              { class: "meter-meta" },
              el("span", { text: zh("执行进度", "Progress") }),
              el("span", { class: "mono-xs num", text: `${state.evalProgress.done} / ${state.evalProgress.total}` })
            ),
            el(
              "div",
              { class: "meter-track", style: "margin-top:6px" },
              el("div", {
                class: "meter-fill fill-accent",
                style: `width:${state.evalProgress.total ? Math.round((state.evalProgress.done / state.evalProgress.total) * 100) : 0}%`,
              })
            )
          )
        : null,
      cliDisclosure(cliCmd)
    )
  );

  // Results & Native SVG Comparison Charts
  const rep = state.activeReport;
  if (!rep || !rep.summaryByArm) {
    root.append(el("div", { class: "card" }, el("div", { class: "empty-state", text: zh("尚未加载评测结果。可先用 mock-oracle 体验完整流程，或加载已有 report.json。", "No benchmark report loaded yet. Run a quick mock-oracle suite or load a local report.json.") })));
    return;
  }

  const isSim = String(rep.agent || "").startsWith("mock-");
  root.append(
    el(
      "div",
      { class: `banner ${isSim ? "banner-warn" : "banner-ok"}` },
      el("span", {
        text: isSim
          ? zh(`当前展示为模拟器自检结果（${rep.agent}）— 仅证明判分器与护栏接线正常，不代表真实模型精度。`, `Simulator self-test (${rep.agent}) — verifies graders & guardrails only, not real LLM accuracy.`)
          : zh(`真实模型成对消融报告：${rep.agent} (${rep.driverVersion || "CLI"}) · ${rep.v3Profile || ""}`, `Real-model paired ablation report: ${rep.agent} (${rep.driverVersion || "CLI"})`),
      })
    )
  );

  const arms = rep.arms || Object.keys(rep.summaryByArm);
  const summaries = arms.map((arm) => ({ arm, ...(rep.summaryByArm[arm] || {}) }));

  root.append(
    el(
      "div",
      { class: "grid-2" },
      el(
        "div",
        { class: "card" },
        el("h2", { class: "card-title", style: "margin-bottom:12px", text: zh("通过率 & 缓存命中对比 (%)", "Pass Rate & Cache Hit (%)") }),
        renderGroupedBarSvg(summaries, [
          { key: "passRatePct", label: zh("通过率", "Pass %"), color: "#10b981", max: 100 },
          { key: "avgCacheHitPct", label: zh("缓存命中", "Cache %"), color: "#6366f1", max: 100 },
        ])
      ),
      el(
        "div",
        { class: "card" },
        el("h2", { class: "card-title", style: "margin-bottom:12px", text: zh("平均耗时 (ms) & 有效计费 Token", "Avg Duration (ms) & Billable Tokens") }),
        renderGroupedBarSvg(summaries, [
          { key: "avgDurationMs", label: zh("耗时 ms", "Duration ms"), color: "#f59e0b" },
          { key: "avgBillableTokens", label: zh("有效 Token", "Billable Tok"), color: "#0ea5e9" },
        ])
      )
    )
  );

  // Summary Table
  const fmt = (v, suffix = "") => (v === null || v === undefined ? "—" : `${v}${suffix}`);
  root.append(
    el(
      "div",
      { class: "card" },
      el("h2", { class: "card-title", style: "margin-bottom:12px", text: zh("严格成对统计汇总表", "Strict Paired Arm Summary") }),
      el(
        "table",
        { class: "data-table" },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            el("th", { text: "Arm" }),
            el("th", { class: "num", text: zh("通过率", "Pass Rate") }),
            el("th", { class: "num", text: zh("平均耗时", "Avg ms") }),
            el("th", { class: "num", text: zh("总 Token", "Total Tok") }),
            el("th", { class: "num", text: zh("有效计费", "Fresh+Out") }),
            el("th", { class: "num", text: zh("缓存命中", "Cache Hit") }),
            el("th", { class: "num", text: zh("工具调用", "Tool Calls") })
          )
        ),
        el(
          "tbody",
          {},
          summaries.map((s) =>
            el(
              "tr",
              {},
              el("td", { class: "mono", style: "font-weight:700", text: s.arm }),
              el("td", { class: "num", text: `${s.passRatePct ?? 0}% (${s.passed ?? 0}/${s.total ?? 0})` }),
              el("td", { class: "num", text: fmt(s.avgDurationMs, "ms") }),
              el("td", { class: "num", text: fmt(s.avgTotalTokens) }),
              el("td", { class: "num", text: fmt(s.avgBillableTokens) }),
              el("td", { class: "num", text: fmt(s.avgCacheHitPct, "%") }),
              el("td", { class: "num", text: fmt(s.avgToolCalls) })
            )
          )
        )
      )
    )
  );
}

function renderGroupedBarSvg(summaries, metrics) {
  const width = 460;
  const height = 216;
  const padLeft = 36;
  const padBottom = 32;
  const padTop = 46;
  const chartH = height - padTop - padBottom;
  const groupW = (width - padLeft - 16) / Math.max(1, summaries.length);
  const barW = Math.min(34, (groupW - 22) / metrics.length);

  const svg = svgEl("svg", { class: "svg-chart", viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": "Evaluation comparison chart" });

  // Legend
  metrics.forEach((m, idx) => {
    const lx = padLeft + idx * 145;
    svg.append(
      svgEl("rect", { x: lx, y: 6, width: 10, height: 10, rx: 2, fill: m.color }),
      svgEl("text", { x: lx + 15, y: 15, fill: "currentColor", "font-size": 11, opacity: 0.85 }, m.label)
    );
  });

  // Subtle horizontal guide lines + baseline axis
  svg.append(
    svgEl("line", { x1: padLeft, y1: padTop, x2: width - 10, y2: padTop, stroke: "currentColor", opacity: 0.08, "stroke-dasharray": "3 3" }),
    svgEl("line", { x1: padLeft, y1: padTop + chartH / 2, x2: width - 10, y2: padTop + chartH / 2, stroke: "currentColor", opacity: 0.08, "stroke-dasharray": "3 3" }),
    svgEl("line", { x1: padLeft, y1: height - padBottom, x2: width - 10, y2: height - padBottom, stroke: "currentColor", opacity: 0.2 })
  );

  metrics.forEach((m, mIdx) => {
    const computedMax = m.max || Math.max(1, ...summaries.map((s) => Number(s[m.key]) || 0));
    summaries.forEach((s, gIdx) => {
      const raw = s[m.key];
      const hasVal = raw !== null && raw !== undefined;
      const val = hasVal ? Number(raw) : 0;
      const h = hasVal && val > 0 ? Math.max(4, Math.round((val / computedMax) * chartH)) : 2;
      const gx = padLeft + gIdx * groupW + 14;
      const x = gx + mIdx * (barW + 6);
      const y = height - padBottom - h;
      svg.append(
        svgEl("rect", { x, y, width: barW, height: h, rx: 4, fill: m.color, opacity: hasVal && val > 0 ? 0.92 : 0.2 }),
        svgEl("text", { x: x + barW / 2, y: y - 5, "text-anchor": "middle", fill: "currentColor", "font-size": 10.5, opacity: 0.85 }, hasVal ? String(val) : "—")
      );
    });
  });

  summaries.forEach((s, gIdx) => {
    const cx = padLeft + gIdx * groupW + 14 + (metrics.length * (barW + 6)) / 2 - 3;
    svg.append(svgEl("text", { x: cx, y: height - 10, "text-anchor": "middle", fill: "currentColor", "font-size": 11.5, "font-weight": 600 }, s.arm));
  });

  return svg;
}

async function runEvalFromUi() {
  state.evalRunning = true;
  state.evalProgress = { done: 0, total: 0, runs: [] };
  renderEvalPanel();
  try {
    await apiStream(
      "/api/eval/run",
      { suite: evalConfig.suite, agent: evalConfig.agent, arms: evalConfig.arms, locale: state.lang },
      (evName, data) => {
        if (evName === "start") {
          state.evalProgress.total = data.totalRuns || 0;
        } else if (evName === "progress") {
          state.evalProgress.done = data.index || state.evalProgress.done + 1;
          state.evalProgress.total = data.total || state.evalProgress.total;
          if (data.run) state.evalProgress.runs.push(data.run);
        } else if (evName === "done") {
          state.activeReport = data.report;
          toast(zh("消融评测完成！", "Eval suite finished!"), "ok");
        } else if (evName === "error") {
          toast(data.message, "err");
        }
        renderEvalPanel();
      }
    );
  } catch (err) {
    toast(err.message, "err");
  } finally {
    state.evalRunning = false;
    renderEvalPanel();
  }
}

// 15. View Routing & Event Wiring
function switchView(view) {
  state.view = view;
  document.querySelectorAll(".nav-item").forEach((btn) => {
    const active = btn.dataset.view === view;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  ["health", "onboarding", "changes", "eval"].forEach((name) => {
    document.getElementById(`panel-${name}`).hidden = name !== view;
  });
  updateTopbarHeader();
  renderActivePanel();
}

function renderActivePanel() {
  if (state.view === "health") renderHealthPanel();
  else if (state.view === "onboarding") renderOnboardingPanel();
  else if (state.view === "changes") renderChangesPanel();
  else if (state.view === "eval") renderEvalPanel();
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.querySelectorAll(".seg-btn[data-theme]").forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.theme));
  });

  document.getElementById("lang-toggle").addEventListener("click", () => {
    state.lang = state.lang === "zh-CN" ? "en-US" : "zh-CN";
    try {
      localStorage.setItem("alh-ui-lang", state.lang);
    } catch (_) {}
    applyStaticI18n();
    renderChrome();
    renderActivePanel();
  });

  document.getElementById("btn-refresh").addEventListener("click", () => {
    state.doctor = null;
    loadAllData();
    toast(zh("已刷新工作区数据", "Workspace refreshed"), "info");
  });

  document.getElementById("btn-quick-verify").addEventListener("click", () => {
    switchView("health");
    runStreamAction("/api/verify", { strict: state.verifyStrict, runChecks: false });
  });

  // Workspace switcher dialog
  const wsDialog = document.getElementById("dialog-workspace");
  document.getElementById("workspace-trigger").addEventListener("click", () => {
    document.getElementById("workspace-error").hidden = true;
    document.getElementById("input-workspace-path").value = state.meta?.workspace || "";
    wsDialog.showModal();
  });
  document.getElementById("btn-workspace-cancel").addEventListener("click", () => wsDialog.close());
  document.getElementById("form-workspace").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("workspace-error");
    errBox.hidden = true;
    const p = document.getElementById("input-workspace-path").value.trim();
    try {
      await api("/api/workspace", { method: "POST", body: { path: p } });
      state.adoptPreview = null;
      state.selectedSlug = null;
      wsDialog.close();
      toast(zh("已切换本地工作区", "Workspace switched"), "ok");
      await loadAllData();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    }
  });

  // New Change dialog
  const chDialog = document.getElementById("dialog-new-change");
  document.getElementById("btn-change-cancel").addEventListener("click", () => chDialog.close());
  document.getElementById("form-new-change").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("new-change-error");
    errBox.hidden = true;
    try {
      const slug = document.getElementById("input-change-slug").value.trim();
      const title = document.getElementById("input-change-title").value.trim();
      const res = await api("/api/changes", {
        method: "POST",
        body: { slug, title, locale: state.lang },
      });
      state.selectedSlug = res.slug;
      chDialog.close();
      toast(zh(`已创建变更包 ${res.slug}`, `Created change ${res.slug}`), "ok");
      await loadAllData();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    }
  });

  // Cross-tab theme sync
  window.addEventListener("storage", (e) => {
    if (e.key === "alh-color-scheme") {
      applyTheme(e.newValue === "light" || e.newValue === "dark" ? e.newValue : "system");
    }
  });

  // Light-dismiss fallback for browsers without native closedby="any"
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e, dlg) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dlg of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dlg.addEventListener("pointerdown", (e) => {
        pressedOutside = outside(e, dlg);
      });
      dlg.addEventListener("pointerup", (e) => {
        if (pressedOutside && outside(e, dlg)) dlg.close();
      });
    }
  }
}

// 16. Boot
applyTheme(state.theme);
applyStaticI18n();
bindEvents();
loadAllData();
