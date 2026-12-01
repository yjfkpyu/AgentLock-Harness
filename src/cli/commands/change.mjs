import path from "node:path";
import { banner, ok, warn, fail, info, c } from "../colors.mjs";
import { createChange, inspectChange, listChanges, archiveChange } from "../../core/change-flow.mjs";

export function runChange(action = "list", flags = {}) {
  const targetDir = path.resolve(flags.target || process.cwd());
  const jsonMode = Boolean(flags.json);
  const locale = flags.locale === "en-US" ? "en-US" : "zh-CN";

  try {
    if (action === "new") {
      const slug = flags.changeSlug || flags.slug;
      if (!slug) throw new Error("请提供变更短名 slug，例如: alh change new oauth-login");
      const created = createChange(targetDir, slug, { title: flags.title || "", locale });
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, ...created }, null, 2));
      } else {
        ok(`已创建轻量变更包 ${c.bold(created.slug)}:`);
        for (const f of created.files) info(`  - ${f}`);
      }
      return { ok: true, ...created };
    }

    if (action === "list") {
      const res = listChanges(targetDir, { includeArchived: Boolean(flags.archived || flags.all) });
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, ...res }, null, 2));
        return { ok: true, ...res };
      }
      banner(`AgentLock Harness Changes (活跃: ${res.active.length})`, `工作区: ${targetDir}`);
      if (res.active.length === 0) {
        info("当前无活跃变更包。运行 alh change new <slug> 创建轻量变更。");
      } else {
        for (const ch of res.active) {
          const badge = ch.readyToArchive ? c.green("[可归档]") : c.yellow("[进行中]");
          ok(`${c.bold(ch.slug.padEnd(24))} ${badge} AC ${ch.acceptance.done}/${ch.acceptance.done + ch.acceptance.open} | 关联任务未完成 ${ch.linkedTasks.open}`);
        }
      }
      if (res.archived.length > 0) {
        console.log("");
        info(`已归档变更 (${res.archived.length}):`);
        for (const a of res.archived) console.log(`    - ${a.name}`);
      }
      console.log("");
      return { ok: true, ...res };
    }

    if (action === "status" || action === "verify") {
      const slug = flags.changeSlug || flags.slug;
      if (!slug) throw new Error(`请指定变更 slug，例如: alh change ${action} <slug>`);
      const st = inspectChange(targetDir, slug);
      const passed = action === "status" ? true : st.readyToArchive;
      if (jsonMode) {
        console.log(JSON.stringify({ ok: passed, ...st }, null, 2));
        return { ok: passed, ...st };
      }
      banner(`Change ${action}: ${st.slug}`, `目录: ${st.dir}`);
      info(`验收清单 (acceptance.md): 已勾选 ${st.acceptance.done} / 未勾选 ${st.acceptance.open}`);
      info(`关联 DAG 任务: 总计 ${st.linkedTasks.total} / 未完成 ${st.linkedTasks.open}`);
      if (st.readyToArchive) {
        ok(c.green(`变更 "${st.slug}" 满足归档条件！可执行: alh change archive ${st.slug}`));
      } else {
        for (const issue of st.issues) warn(issue);
      }
      console.log("");
      return { ok: passed, ...st };
    }

    if (action === "archive") {
      const slug = flags.changeSlug || flags.slug;
      if (!slug) throw new Error("请指定要归档的变更 slug，例如: alh change archive <slug>");
      const res = archiveChange(targetDir, slug, { force: Boolean(flags.force), syncSpec: !Boolean(flags.noSyncSpec) });
      if (jsonMode) {
        console.log(JSON.stringify({ ok: true, ...res }, null, 2));
      } else {
        ok(c.green(`变更 "${res.slug}" 已安全归档至: ${res.archivedTo}`));
        if (res.syncedSpec) ok(`已自动将已验证变更沉淀至正式规范: ${c.bold(res.syncedSpec)}`);
        info("请按需替换式更新 SESSION.md。");
      }
      return { ok: true, ...res };
    }

    throw new Error(`未知 change 子命令: ${action}（支持: new | list | status | verify | archive）`);
  } catch (err) {
    if (jsonMode) {
      console.log(JSON.stringify({ ok: false, error: err.message }, null, 2));
    } else {
      fail(err.message);
    }
    return { ok: false, error: err.message };
  }
}
