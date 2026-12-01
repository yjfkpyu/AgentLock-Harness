#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { readConfig, documents, parseDocument, codeReferences, globMatcher, relative, localPath, isMain } from './doc-tools.mjs';

export function documentMap(root, changed = []) {
  root = path.resolve(root);
  if (!fs.existsSync(root)) throw new Error('Project directory does not exist: ' + root);
  const normalized = changed.map(file => relative(root, localPath(root, file)));
  const rows = [];
  for (const file of documents(root, readConfig(root))) {
    const parsed = parseDocument(fs.readFileSync(file, 'utf8'));
    if (parsed.errors.length) throw new Error(relative(root, file) + ': ' + parsed.errors.join('; '));
    if (!parsed.meta || ['Superseded', 'Archived'].includes(parsed.meta.status)) continue;
    for (const pattern of codeReferences(parsed.meta)) {
      const matcher = globMatcher(pattern);
      const matches = normalized.filter(file => matcher.test(file));
      if (!changed.length || matches.length) {
        rows.push({ document: relative(root, file), status: parsed.meta.status, pattern, matches });
      }
    }
  }
  return rows;
}

function main() {
  const args = process.argv.slice(2);
  let root = '.', json = false, hasRoot = false;
  const changed = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help') {
      console.log('node scripts/doc-map.mjs [root] [--changed path]... [--json]');
      return;
    }
    if (args[i] === '--changed') {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error('--changed requires a path');
      changed.push(value);
    } else if (args[i] === '--json') json = true;
    else if (!args[i].startsWith('-') && !hasRoot) { root = args[i]; hasRoot = true; }
    else throw new Error('Unknown argument: ' + args[i]);
  }
  const rows = documentMap(root, changed);
  if (json) console.log(JSON.stringify(rows, null, 2));
  else if (!rows.length) console.log('No mapping hints; this does not prove documentation is unaffected.');
  else for (const row of rows) console.log(row.document + ' [' + row.status + '] <- ' + row.pattern);
}
if (isMain(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
