#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { normalize, localPath, readConfig, documents, parseDocument, withoutCode, markdownLinks, codeReferences, globMatcher, relative, isMain } from './doc-tools.mjs';

const states = new Set(['Current', 'Draft', 'Unverified', 'Superseded', 'Archived']);

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export function validate(root, options = {}) {
  root = path.resolve(root);
  const errors = [], warnings = [];
  const config = readConfig(root);
  const mode = options.mode ?? config.mode;
  if (!['template', 'project'].includes(mode)) throw new Error('mode must be template or project');
  if (!fs.existsSync(root)) throw new Error('Project directory does not exist: ' + root);
  for (const name of config.requiredFiles) {
    const file = localPath(root, name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) errors.push('Missing required entry: ' + name);
  }
  const files = documents(root, config), loaded = new Map(), edges = new Map();
  for (const file of files) {
    const name = relative(root, file);
    const text = normalize(fs.readFileSync(file, 'utf8'));
    const parsed = parseDocument(text);
    loaded.set(name, parsed);
    errors.push(...parsed.errors.map(error => name + ': ' + error));
    const { meta, body } = parsed;
    if (!meta) {
      if (config.requiredFiles.includes(name)) errors.push(name + ': Missing front-matter');
      else if (mode === 'project') warnings.push(name + ': No document status yet');
    } else {
      if (!states.has(meta.status)) errors.push(name + ': Invalid status');
      if (typeof meta.owner !== 'string' || !meta.owner.trim()) errors.push(name + ': Missing owner');
      if (meta.status === 'Current') {
        if (!validDate(meta.last_verified)) errors.push(name + ': Current needs valid last_verified');
        if (mode === 'project' && /待填写|YYYY-MM-DD|F-xxx|\bTODO\b|\bTBD\b|\bto be filled\b/i.test(withoutCode(body))) {
          errors.push(name + ': Current still contains placeholders');
        }
      } else if (mode === 'project' && ['Draft', 'Unverified'].includes(meta.status)) {
        warnings.push(name + ': ' + meta.status + ': content needs verification; this is not implementation evidence');
      }
      if (meta.status === 'Superseded' && !meta.superseded_by) errors.push(name + ': Missing superseded_by');
      if (meta.superseded_by) {
        if (typeof meta.superseded_by !== 'string') errors.push(name + ': superseded_by must be a path');
        else if (!fs.existsSync(localPath(root, meta.superseded_by))) errors.push(name + ': Replacement document does not exist');
      }
      if (meta.kind === 'process' && (typeof meta.trigger !== 'string' || !meta.trigger)) {
        errors.push(name + ': Process document missing trigger');
      }
      if (meta.kind === 'task') {
        const text = withoutCode(body);
        for (const [zh, en] of [['目标', 'Goal'], ['范围', 'Allowed Changes'], ['验收与验证', 'Required Validation']]) {
          if (!new RegExp('^##\\s+(?:' + zh + '|' + en + ')\\s*$', 'm').test(text)) {
            errors.push(name + ': Task missing heading ' + zh);
          }
        }
      }
      const deps = meta.must_read_with ?? [];
      if (!Array.isArray(deps) || deps.some(dep => typeof dep !== 'string' || !dep)) {
        errors.push(name + ': must_read_with must be a path list');
      } else {
        try { edges.set(name, deps.map(dep => relative(root, localPath(root, dep)))); }
        catch (error) { errors.push(name + ': ' + error.message); }
      }
      try {
        for (const ref of codeReferences(meta)) {
          globMatcher(ref);
          if (mode !== 'project') continue;
          const prefix = ref.split(/[*?]/)[0];
          const probe = /[*?]/.test(ref) ? prefix.slice(0, prefix.lastIndexOf('/') + 1) : ref;
          if (probe && !fs.existsSync(localPath(root, probe))) warnings.push(name + ': Code reference not found: ' + ref);
        }
      } catch (error) { errors.push(name + ': ' + error.message); }
    }
    for (const target of markdownLinks(body)) {
      if (/^(?:[A-Za-z][A-Za-z0-9+.-]*:|#|\/\/)/.test(target)) continue;
      try {
        const clean = decodeURIComponent(target.split(/[?#]/)[0]);
        if (clean && !fs.existsSync(localPath(root, clean, path.dirname(file)))) {
          errors.push(name + ': Broken link -> ' + target);
        }
      } catch (error) { errors.push(name + ': ' + error.message); }
    }
    const budget = config.entryBudgets[name];
    if (budget) {
      const characters = Array.from(text).length;
      const lines = text.trimEnd().split('\n').length;
      if (budget.characters && characters > budget.characters) warnings.push(name + ': Character budget exceeded ' + characters + '/' + budget.characters);
      if (budget.lines && lines > budget.lines) warnings.push(name + ': Line budget exceeded ' + lines + '/' + budget.lines);
    }
  }
  for (const name of config.requiredFiles) {
    if (!loaded.has(name) && fs.existsSync(localPath(root, name))) errors.push('Required entry not included in documentRoots: ' + name);
  }
  const visited = new Set(), active = [];
  function visit(name) {
    if (active.includes(name)) { errors.push('Required-reading dependency cycle: ' + [...active, name].join(' -> ')); return; }
    if (visited.has(name)) return;
    active.push(name);
    for (const dep of edges.get(name) ?? []) {
      if (!loaded.has(dep)) errors.push(name + ': Required-reading dependency unavailable: ' + dep);
      else visit(dep);
    }
    active.pop();
    visited.add(name);
  }
  for (const name of edges.keys()) visit(name);
  return { mode, files: files.length, errors, warnings };
}

function main() {
  const args = process.argv.slice(2);
  let root = '.', mode, json = false, strict = false;
  let hasRoot = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help') {
      console.log('node scripts/validate-docs.mjs [root] [--mode template|project] [--strict] [--json]');
      return;
    }
    if (args[i] === '--mode') mode = args[++i] ?? '';
    else if (args[i] === '--json') json = true;
    else if (args[i] === '--strict') strict = true;
    else if (!args[i].startsWith('-') && !hasRoot) { root = args[i]; hasRoot = true; }
    else throw new Error('Unknown argument: ' + args[i]);
  }
  const result = validate(root, { mode });
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const warning of result.warnings) console.log('Warning: ' + warning);
    for (const error of result.errors) console.error('Error: ' + error);
    console.log('Documentation structure check ' + (result.errors.length || (strict && result.warnings.length) ? 'failed' : 'passed') + ' (' + result.files + ' files). This does not prove implementation or acceptance.');
  }
  if (result.errors.length || (strict && result.warnings.length)) process.exitCode = 1;
}
if (isMain(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
