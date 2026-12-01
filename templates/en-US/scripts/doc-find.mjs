#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { readConfig, documents, parseDocument, withoutCode, codeReferences, globMatcher, relative, localPath, normalize, isMain } from './doc-tools.mjs';

const MAX_BYTES = 16384, MAX_FILES = 1000, MAX_MAPPING_WORK = 5_000_000;
const notice = 'Discovery hints only; no match does not prove that constraints are absent. Check sources and active code.';
const shorten = (text, length) => Array.from(text).slice(0, length).join('');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const fold = text => text.normalize('NFKC').toLowerCase();

function integer(value, fallback, min, max, name) {
  const result = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(result) || result < min || result > max) throw new Error(name + ' must be an integer from ' + min + ' to ' + max);
  return result;
}

function prefix(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) throw new Error('Not a regular document');
    const buffer = Buffer.alloc(Math.min(stat.size, MAX_BYTES));
    const bytes = fs.readSync(fd, buffer, 0, buffer.length, 0);
    return { text: normalize(buffer.subarray(0, bytes).toString('utf8')), bytes, truncated: stat.size > bytes };
  } finally { fs.closeSync(fd); }
}

export function findDocuments(root, options = {}) {
  root = path.resolve(root);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new Error('Project directory does not exist');
  const topic = options.topic ?? '', changed = options.changed ?? [];
  if (typeof topic !== 'string' || topic.length > 256) throw new Error('Topic must be at most 256 characters');
  if (!Array.isArray(changed) || changed.length > 16 || changed.some(value => typeof value !== 'string' || !value || value.length > 512)) {
    throw new Error('Use at most 16 changed paths, each at most 512 characters');
  }
  if (!topic.trim() && !changed.length) throw new Error('Provide --topic or --changed; there is no load-all mode');
  const terms = [...new Set(fold(topic).trim().split(/\s+/).filter(Boolean))];
  if (terms.length > 16) throw new Error('Use at most 16 topic terms');
  const paths = [...new Set(changed.map(name => relative(root, localPath(root, name))))];
  const limit = integer(options.limit, 5, 1, 20, 'limit');
  const files = documents(root, readConfig(root));
  const scan = { candidates: files.length, read: 0, bytes: 0, truncated: 0, invalid: 0, mappingLimited: false, partial: files.length > MAX_FILES };
  const rows = [];
  let mappingWork = 0;
  for (const file of files.slice(0, MAX_FILES)) {
    const name = relative(root, file);
    let sample, parsed, headings, patterns;
    try {
      sample = prefix(localPath(root, name));
      scan.read++; scan.bytes += sample.bytes;
      if (sample.truncated) scan.truncated++;
      parsed = parseDocument(sample.text);
      if (parsed.errors.length) throw new Error('Unsupported metadata');
      if (['Archived', 'Superseded'].includes(parsed.meta?.status)) continue;
      patterns = codeReferences(parsed.meta);
      const offset = sample.text.slice(0, sample.text.length - parsed.body.length).split('\n').length - 1;
      headings = [];
      for (const [index, line] of withoutCode(parsed.body).split('\n').entries()) {
        const match = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
        if (match) headings.push({ title: match[2], line: offset + index + 1, level: match[1].length });
      }
    } catch { scan.invalid++; continue; }
    const title = headings.find(row => row.level === 1)?.title ?? name;
    const meta = parsed.meta ?? {};
    const values = [title, name, typeof meta.trigger === 'string' ? meta.trigger : '',
      typeof meta.scope === 'string' ? meta.scope : Array.isArray(meta.scope) ? meta.scope.join(' ') : ''].map(fold);
    const headingText = headings.map(row => fold(row.title));
    let score = 0;
    const reasons = [];
    const hits = terms.filter(term => values.some(value => value.includes(term)) || headingText.some(value => value.includes(term)));
    if (hits.length) {
      score += hits.length * 4;
      if (hits.some(term => values[0].includes(term))) score += 3;
      reasons.push('topic: ' + shorten(hits.join(', '), 64));
    }
    if (paths.includes(name)) { score += 20; reasons.push('document path'); }
    for (const pattern of patterns) {
      if (!paths.length) break;
      // Bound the existing DP glob matcher's total work even for adversarial metadata.
      const work = (pattern.length + 1) * paths.reduce((sum, value) => sum + value.length + 1, 0);
      if (mappingWork + work > MAX_MAPPING_WORK) { scan.mappingLimited = true; continue; }
      mappingWork += work;
      try {
        const matcher = globMatcher(pattern);
        if (paths.some(value => matcher.test(value))) { score += 20; reasons.push('code_refs/code_owns'); break; }
      } catch { scan.invalid++; break; }
    }
    if (!score) continue;
    const section = headings.find((row, index) => row.level > 1 && terms.some(term => headingText[index].includes(term))) ??
      headings.find(row => row.level === 1);
    rows.push({ document: name, title: shorten(title, 100), status: ['Current', 'Draft', 'Unverified'].includes(meta.status) ? meta.status : 'Unverified',
      reason: reasons.join('; '), ...(section ? { section: { title: shorten(section.title, 100), line: section.line } } : {}), score });
  }
  scan.partial ||= scan.truncated > 0 || scan.invalid > 0 || scan.mappingLimited;
  rows.sort((a, b) => b.score - a.score || order(a.document, b.document));
  return { matches: rows.slice(0, limit).map(({ score, ...row }) => row), omitted: Math.max(0, rows.length - limit), scan, notice };
}

export function formatFindResult(result, options = {}) {
  const maxChars = integer(options.maxChars, 2400, 512, 12000, 'max-chars');
  const bounded = { ...result, matches: [...result.matches] };
  function render() {
    if (options.json) return JSON.stringify(bounded) + '\n';
    return [
      ...bounded.matches.map(row => row.document + (row.section ? ':' + row.section.line : '') + ' [' + row.status + '] ' + row.title + '\n  ' + row.reason),
      'omitted: ' + bounded.omitted + '; scanned: ' + bounded.scan.read + '/' + bounded.scan.candidates + '; partial: ' + bounded.scan.partial,
      bounded.notice,
    ].join('\n') + '\n';
  }
  let output = render();
  while (Array.from(output).length > maxChars && bounded.matches.length) {
    bounded.matches.pop(); bounded.omitted++;
    output = render();
  }
  return output;
}

function main() {
  const args = process.argv.slice(2), options = { changed: [] };
  let root = '.', hasRoot = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help') {
      console.log('node scripts/doc-find.mjs [root] (--topic text | --changed path)... [--limit 1..20] [--max-chars 512..12000] [--json]');
      return;
    }
    if (arg === '--json') options.json = true;
    else if (['--topic', '--changed', '--limit', '--max-chars'].includes(arg)) {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error(arg + ' requires a value');
      if (arg === '--changed') options.changed.push(value);
      else options[{ '--topic': 'topic', '--limit': 'limit', '--max-chars': 'maxChars' }[arg]] = value;
    } else if (!arg.startsWith('-') && !hasRoot) { root = arg; hasRoot = true; }
    else throw new Error('Unknown argument: ' + shorten(arg, 100));
  }
  integer(options.maxChars, 2400, 512, 12000, 'max-chars');
  process.stdout.write(formatFindResult(findDocuments(root, options), options));
}
if (isMain(import.meta.url)) {
  try { main(); } catch (error) {
    const index = process.argv.lastIndexOf('--max-chars');
    const requested = index < 0 ? 2400 : Number(process.argv[index + 1]);
    const maxChars = Number.isInteger(requested) && requested >= 512 && requested <= 12000 ? requested : 2400;
    let message = shorten(error.message, 300);
    const json = process.argv.includes('--json');
    let output = json ? JSON.stringify({ error: message }) + '\n' : message + '\n';
    while (Array.from(output).length > maxChars) {
      message = shorten(message, Array.from(message).length - 1);
      output = json ? JSON.stringify({ error: message }) + '\n' : message + '\n';
    }
    if (json) process.stdout.write(output);
    else process.stderr.write(output);
    process.exitCode = 1;
  }
}
