#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { defaults, localPath, normalize, readConfig, isMain } from './doc-tools.mjs';

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const core = ['AGENTS.md', 'SESSION.md', 'docs/00-context.md', 'docs/README.md', 'DOCS_MAINTENANCE.md', 'docs/08-process/conventions.md'];
// Ship conditional route targets without making them mandatory reading.
const onDemand = ['docs/08-process/project-intake.md'];
const tooling = ['scripts/doc-tools.mjs', 'scripts/validate-docs.mjs', 'scripts/doc-map.mjs', 'scripts/doc-find.mjs', 'scripts/README.md'];
const manifestName = '.agentlock.json';
const digest = content => createHash('sha256').update(content).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Reject lexical symlinks even when they resolve inside the project.
function destination(root, name) {
  const file = localPath(root, name);
  let current = file;
  while (current !== path.dirname(root)) {
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) throw new Error('Refusing symlink destination: ' + name);
    if (current !== file && stat && !stat.isDirectory()) throw new Error('Target parent is not a directory: ' + name);
    if (current === root) break;
    current = path.dirname(current);
  }
  return file;
}

function readOwned(root, name, limit = 2 * 1024 * 1024) {
  const file = destination(root, name);
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile() || stat.size > limit) throw new Error('Not a bounded regular file: ' + name);
  return fs.readFileSync(file);
}

function readManifest(root, locale, catalog, allowed) {
  const content = readOwned(root, manifestName, 128 * 1024);
  if (!content) throw new Error('Update requires an AgentLock manifest; migrate untracked projects manually');
  const data = JSON.parse(content.toString('utf8'));
  if (!object(data) || data.version !== 1 || data.locale !== locale || !object(data.files) ||
      !/^[a-f0-9]{64}$/.test(data.sourceFingerprint ?? '') || !Array.isArray(data.profiles) || !data.profiles.length ||
      data.profiles.some(name => typeof name !== 'string' || !Object.hasOwn(catalog, name)) ||
      Object.keys(data).some(key => !['version', 'locale', 'profiles', 'sourceFingerprint', 'files'].includes(key))) {
    throw new Error('Invalid manifest schema or locale');
  }
  for (const [name, entry] of Object.entries(data.files)) {
    const kind = tooling.includes(name) ? 'managed' : 'seed';
    if (!allowed.has(name) || !object(entry) || entry.kind !== kind || !/^[a-f0-9]{64}$/.test(entry.sha256 ?? '') ||
        Object.keys(entry).some(key => !['kind', 'sha256'].includes(key))) throw new Error('Invalid manifest ownership/path: ' + name);
    destination(root, name);
  }
  return { data, content };
}

export function initialize(target, options = {}) {
  const sourceConfig = readConfig(sourceRoot);
  const zh = sourceConfig.locale === 'zh-CN';
  const profile = options.profile ?? 'minimal';
  const catalog = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'profiles/profiles.json'), 'utf8'));
  if (!Object.hasOwn(catalog, profile) || !Array.isArray(catalog[profile])) throw new Error('Unknown profile: ' + profile);
  const root = path.resolve(target);
  if (fs.existsSync(root) && !fs.statSync(root).isDirectory()) throw new Error('Target is not a directory: ' + root);
  const allowed = new Set([...core, ...onDemand, ...tooling, ...Object.values(catalog).flat(), 'docs.config.json']);
  const previous = options.update ? readManifest(root, sourceConfig.locale, catalog, allowed) : null;
  const profiles = [...new Set([...(previous?.data.profiles ?? []), profile])].sort();
  const files = [...new Set([...core, ...onDemand, ...tooling, ...profiles.flatMap(name => catalog[name])])];
  const outputs = new Map();
  for (const name of files) {
    const source = localPath(sourceRoot, name);
    localPath(root, name);
    outputs.set(name, normalize(fs.readFileSync(source, 'utf8')));
  }
  const index = [
    '---', 'status: Draft', 'owner: project-owner', '---', '',
    zh ? '# 已启用文档' : '# Enabled Documents', '',
    zh ? '本页由初始化器按所选配置建立。样板内容尚需核验，文档存在不代表功能存在。' : 'Selected templates still need verification. A document does not prove implementation.', '',
    zh ? '默认入口：[协作规则](../AGENTS.md)、[当前快照](../SESSION.md)、[任务路由](00-context.md)。' : 'Start with [collaboration rules](../AGENTS.md), [current snapshot](../SESSION.md), and [engineering routes](00-context.md).', '',
    zh ? '项目实际使用的需求、任务、接口与决策来源：待填写。' : 'Actual requirements, tasks, contracts, and decisions: TBD.', '',
    zh ? '## 按需查阅' : '## On Demand', '',
    zh ? '- [维护规则](../DOCS_MAINTENANCE.md)' : '- [Maintenance rules](../DOCS_MAINTENANCE.md)',
    zh ? '- [按主题或代码路径检索文档](../scripts/README.md)' : '- [Find documents by topic or code path](../scripts/README.md)',
  ];
  for (const name of files.filter(name => name.startsWith('docs/') && name.endsWith('.md') && name !== 'docs/README.md')) {
    const title = outputs.get(name).match(/^#\s+(.+)$/m)?.[1] ?? name;
    index.push('- [' + title + '](' + name.slice(5) + ')');
  }
  outputs.set('docs/README.md', index.join('\n') + '\n');
  outputs.set('docs.config.json', JSON.stringify({
    ...defaults,
    locale: sourceConfig.locale,
    mode: 'project',
    entryBudgets: sourceConfig.entryBudgets,
    documentRoots: [...defaults.documentRoots, 'scripts/README.md'],
  }, null, 2) + '\n');

  const changes = [], observed = new Map(), nextFiles = { ...(previous?.data.files ?? {}) };
  for (const [name, content] of outputs) {
    const file = destination(root, name);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!options.update && stat) throw new Error('Refusing to overwrite existing file: ' + name);
    const entry = previous?.data.files[name];
    const kind = tooling.includes(name) ? 'managed' : 'seed';
    let action, reason;
    if (options.update && kind === 'seed' && (entry || stat)) {
      action = 'preserve'; reason = entry ? 'Project-owned seed' : 'Untracked project document';
    } else if (!stat) action = 'add';
    else if (!entry) { action = 'conflict'; reason = 'Unknown tool ownership'; }
    else {
      let current;
      try { current = readOwned(root, name); }
      catch (error) { action = 'conflict'; reason = error.message; }
      if (current) {
        observed.set(name, current);
        const hash = digest(current);
        if (hash !== entry.sha256) { action = 'conflict'; reason = 'Managed file modified locally'; }
        else action = hash === digest(content) ? 'unchanged' : 'update';
      }
    }
    changes.push({ path: name, action, ...(reason ? { reason } : {}) });
    if (['add', 'update', 'unchanged'].includes(action)) nextFiles[name] = { kind, sha256: digest(content) };
  }
  const next = {
    version: 1, locale: sourceConfig.locale, profiles,
    sourceFingerprint: digest(JSON.stringify([...outputs])),
    files: Object.fromEntries(Object.entries(nextFiles).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)),
  };
  const manifestText = JSON.stringify(next, null, 2) + '\n';
  const manifestFile = destination(root, manifestName);
  if (!previous && fs.lstatSync(manifestFile, { throwIfNoEntry: false })) throw new Error('Refusing to overwrite existing manifest');
  if (previous) observed.set(manifestName, previous.content);
  outputs.set(manifestName, manifestText);
  changes.push({ path: manifestName, action: !previous ? 'add' : previous.content.equals(Buffer.from(manifestText)) ? 'unchanged' : 'update' });
  const pending = changes.filter(row => ['add', 'update'].includes(row.action));
  const writtenFiles = [], attemptedFiles = [];
  let failedFile;
  function recheck(row) {
    const file = destination(root, row.path);
    if (row.action === 'add') {
      if (fs.lstatSync(file, { throwIfNoEntry: false })) throw new Error('Destination changed after preview: ' + row.path);
    } else {
      const now = readOwned(root, row.path);
      if (!now || !now.equals(observed.get(row.path))) throw new Error('Destination changed after preview: ' + row.path);
    }
    return file;
  }
  if (options.write) {
    if (changes.some(row => row.action === 'conflict')) {
      throw Object.assign(new Error('Update conflicts; no files written'), { changes, writtenFiles });
    }
    // Validate the complete plan again; per-file rechecks reduce, but do not eliminate, external-editor races.
    for (const row of pending) recheck(row);
    try {
      for (const row of pending) {
        failedFile = row.path;
        const file = recheck(row);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        attemptedFiles.push(row.path);
        if (row.action === 'add') {
          destination(root, row.path);
          fs.writeFileSync(file, outputs.get(row.path), { encoding: 'utf8', flag: 'wx' });
        } else {
          const temporary = file + '.agentlock-' + randomUUID();
          try {
            fs.writeFileSync(temporary, outputs.get(row.path), { encoding: 'utf8', flag: 'wx', mode: fs.statSync(file).mode });
            recheck(row);
            fs.renameSync(temporary, file);
          } finally {
            if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
          }
        }
        writtenFiles.push(row.path);
      }
    } catch (error) { throw Object.assign(error, { writtenFiles, attemptedFiles, failedFile, changes }); }
  }
  return { target: root, profile, profiles, written: writtenFiles.length > 0, writtenFiles, files: [...outputs.keys()], changes };
}

function main() {
  const args = process.argv.slice(2);
  let target, profile = 'minimal', write = false, update = false, json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help') {
      console.log('node scripts/init-docs.mjs <target> [--profile name] [--update] [--write] [--json]');
      return;
    }
    if (args[i] === '--profile') profile = args[++i] ?? '';
    else if (args[i] === '--write') write = true;
    else if (args[i] === '--update') update = true;
    else if (args[i] === '--json') json = true;
    else if (!args[i].startsWith('-') && !target) target = args[i];
    else throw new Error('Unknown argument: ' + args[i]);
  }
  if (!target) throw new Error('Target directory required; preview is default, use --write to create files');
  const result = initialize(target, { profile, write, update });
  if (json) { console.log(JSON.stringify(result)); return; }
  console.log((result.written ? 'Written' : write ? 'No changes' : 'Preview only') + ': ' + result.target + ' (' + result.profiles.join(', ') + ')');
  for (const row of result.changes) console.log('- ' + row.action + ': ' + row.path + (row.reason ? ' (' + row.reason + ')' : ''));
  console.log('Project facts still need verification. Structure checks do not prove implementation or acceptance.');
}
if (isMain(import.meta.url)) {
  try { main(); } catch (error) {
    if (process.argv.includes('--json')) console.log(JSON.stringify({ error: error.message, writtenFiles: error.writtenFiles ?? [],
      attemptedFiles: error.attemptedFiles ?? [], ...(error.failedFile ? { failedFile: error.failedFile } : {}), ...(error.changes ? { changes: error.changes } : {}) }));
    else {
      console.error(error.message);
      if (error.writtenFiles?.length) console.error('Written before failure: ' + error.writtenFiles.join(', '));
      if (error.failedFile) console.error('Inspect attempted file (may be partial): ' + error.failedFile);
    }
    process.exitCode = 1;
  }
}
