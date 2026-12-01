import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function isMain(url) {
  if (!process.argv[1]) return false;
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(url)); }
  catch { return false; }
}

export const defaults = {
  version: 1,
  locale: 'en-US',
  mode: 'project',
  documentRoots: ['AGENTS.md', 'SESSION.md', 'DOCS_MAINTENANCE.md', 'docs'],
  requiredFiles: ['AGENTS.md', 'SESSION.md', 'docs/00-context.md'],
  exclude: ['.git', 'node_modules', '.cache', 'vendor', 'build', 'dist', '.worktrees', 'tmp', '99-source-archive'],
  entryBudgets: {
    'AGENTS.md': { characters: 1400, lines: 50 },
    'SESSION.md': { characters: 1800, lines: 60 },
    'docs/00-context.md': { characters: 2200, lines: 80 },
  },
};

export function normalize(text) {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

export function inside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
}

export function localPath(root, target, base = root) {
  const resolved = path.resolve(base, target);
  if (!inside(path.resolve(root), resolved)) throw new Error('Path escapes project: ' + target);
  if (fs.existsSync(root)) {
    let ancestor = resolved;
    while (ancestor !== path.dirname(ancestor)) {
      try {
        if (fs.lstatSync(ancestor, { throwIfNoEntry: false })) break;
      } catch (error) {
        if (error.code === 'ENOTDIR') throw new Error('Target parent is not a directory: ' + target);
        throw error;
      }
      ancestor = path.dirname(ancestor);
    }
    if (!inside(fs.realpathSync(root), fs.realpathSync(ancestor))) {
      throw new Error('Symlink escapes project: ' + target);
    }
  }
  return resolved;
}

export function readConfig(root) {
  const file = path.join(root, 'docs.config.json');
  const supplied = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) : {};
  if (!supplied || typeof supplied !== 'object' || Array.isArray(supplied)) throw new Error('Configuration must be an object');
  for (const key of Object.keys(supplied)) {
    if (!Object.hasOwn(defaults, key)) throw new Error('Unknown configuration field: ' + key);
  }
  const config = { ...defaults, ...supplied };
  if (config.version !== 1) throw new Error('Unsupported configuration version');
  if (!['template', 'project'].includes(config.mode)) throw new Error('mode must be template or project');
  if (!['zh-CN', 'en-US'].includes(config.locale)) throw new Error('locale must be zh-CN or en-US');
  for (const key of ['documentRoots', 'requiredFiles', 'exclude']) {
    if (!Array.isArray(config[key]) || config[key].some(value => typeof value !== 'string' || !value)) {
      throw new Error(key + ' must be an array of non-empty strings');
    }
    for (const name of config[key]) {
      if (name !== '.' && (name.includes('\\') || path.isAbsolute(name) || /^[A-Za-z]:/.test(name) || name.split('/').some(part => !part || part === '.' || part === '..'))) {
        throw new Error(key + ': Use normalized repository-relative paths: ' + name);
      }
      if (key !== 'exclude') localPath(root, name);
    }
  }
  if (!config.entryBudgets || typeof config.entryBudgets !== 'object' || Array.isArray(config.entryBudgets)) {
    throw new Error('entryBudgets must be an object');
  }
  for (const [name, budget] of Object.entries(config.entryBudgets)) {
    if (!name || name.includes('\\') || path.isAbsolute(name) || /^[A-Za-z]:/.test(name) ||
        name.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('Budget keys require normalized repository-relative paths: ' + name);
    }
    localPath(root, name);
    if (!budget || typeof budget !== 'object' || Array.isArray(budget)) throw new Error('Invalid budget: ' + name);
    for (const [unit, value] of Object.entries(budget)) {
      if (!['characters', 'lines'].includes(unit) || !Number.isInteger(value) || value < 1) {
        throw new Error('Invalid budget: ' + name + '.' + unit);
      }
    }
  }
  return config;
}

export function documents(root, config) {
  const found = new Set();
  function visit(file) {
    const name = relative(root, file);
    if (config.exclude.some(entry => entry.includes('/')
      ? name === entry || name.startsWith(entry + '/')
      : name.split('/').includes(entry))) return;
    if (!fs.existsSync(file)) return;
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      for (const item of fs.readdirSync(file).sort()) {
        if (!config.exclude.includes(item)) visit(path.join(file, item));
      }
    } else if (stat.isFile() && file.endsWith('.md')) {
      found.add(file);
    }
  }
  for (const entry of config.documentRoots) {
    const file = localPath(root, entry);
    let current = file, symlink = false;
    while (current !== root && inside(root, current)) {
      if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) { symlink = true; break; }
      current = path.dirname(current);
    }
    if (!symlink) visit(file);
  }
  return [...found].sort();
}

function withoutComment(value) {
  let quote = '';
  const array = value.trimStart().startsWith('[');
  let mayQuote = true;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (quote) {
      if (c === '\\' && quote === '"') { i++; continue; }
      if (c === quote) {
        if (quote === "'" && value[i + 1] === "'") { i++; continue; }
        quote = '';
        mayQuote = false;
      }
    } else if ((c === '"' || c === "'") && mayQuote) quote = c;
    else {
      if (c === '#' && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i).trim();
      if (!/\s/.test(c)) mayQuote = array && (c === '[' || c === ',');
    }
  }
  return value.trim();
}

function scalar(value) {
  value = withoutComment(value);
  if (value.startsWith('"')) {
    const parsed = JSON.parse(value);
    if (typeof parsed !== 'string') throw new Error('Metadata scalars must be strings');
    return parsed;
  }
  if (value.startsWith("'")) {
    if (!/^'(?:[^']|'')*'$/.test(value)) throw new Error('Incomplete single-quoted string');
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (/^[{[>|&*!]/.test(value)) throw new Error('Use plain scalars or string lists');
  if (/^(?:-|\?)\s/.test(value)) throw new Error('Nested sequences or mappings are unsupported');
  if (/:\s|:$/.test(value)) throw new Error('Nested mappings are unsupported; quote a literal string');
  return value;
}

// Deliberately supports a documented flat subset, not arbitrary YAML.
export function parseDocument(input) {
  const text = normalize(input);
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) return { meta: null, body: text, errors: text.startsWith('---\n') ? ['Unclosed front-matter'] : [] };
  const meta = {};
  const errors = [];
  let listKey = null;
  let listIndent = null;
  for (const [index, raw] of match[1].split('\n').entries()) {
    if (!raw.trim() || raw.trimStart().startsWith('#')) continue;
    try {
      const item = raw.match(/^( +)-\s+(.+)$/);
      if (item) {
        if (!listKey) throw new Error('List has no field');
        if (listIndent !== null && item[1].length !== listIndent) throw new Error('Nested or inconsistent list indentation');
        listIndent = item[1].length;
        meta[listKey].push(scalar(item[2]));
        continue;
      }
      const field = raw.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
      if (!field) throw new Error('Nested or multiline metadata is unsupported; link separate evidence');
      const [, key, rawValue] = field;
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('Unsupported metadata field: ' + key);
      if (Object.hasOwn(meta, key)) throw new Error('Duplicate field: ' + key);
      const value = withoutComment(rawValue);
      listKey = null;
      listIndent = null;
      if (!value) { meta[key] = []; listKey = key; }
      else if (value.startsWith('[')) {
        const list = JSON.parse(value);
        if (!Array.isArray(list) || list.some(v => typeof v !== 'string')) throw new Error('Lists must use JSON string arrays');
        meta[key] = list;
      } else meta[key] = scalar(value);
    } catch (error) { errors.push('Metadata line ' + (index + 2) + ': ' + error.message); }
  }
  return { meta, body: text.slice(match[0].length), errors };
}

export function withoutCode(input) {
  let fence = null;
  return normalize(input).split('\n').map(line => {
    const marker = line.match(/^ {0,3}([\x60~])\1{2,}/);
    if (marker) {
      if (!fence) fence = { char: marker[1], length: marker[0].trim().length };
      else if (marker[1] === fence.char && marker[0].trim().length >= fence.length &&
               line.slice(marker[0].length).trim() === '') fence = null;
      return '';
    }
    return fence ? '' : line;
  }).join('\n');
}

export function markdownLinks(body) {
  const text = withoutCode(body).replace(/(\x60+)[^\n]*?\1/g, '');
  const results = [];
  const pattern = /!?\[[^\]\n]*\]\(\s*/g;
  const unescape = value => value.replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~])/g, '$1');
  for (const match of text.matchAll(pattern)) {
    let start = match.index + match[0].length, end = start, suffix;
    if (text[start] === '<') {
      start++;
      end = text.indexOf('>', start);
      if (end < 0 || text.slice(start, end).includes('\n')) continue;
      suffix = end + 1;
    } else {
      let depth = 0;
      for (; end < text.length; end++) {
        const char = text[end];
        if (char === '\\') { end++; continue; }
        if (char === '(') depth++;
        else if (char === ')') {
          if (depth === 0) break;
          depth--;
        } else if (/\s/.test(char)) break;
      }
      if (depth !== 0) continue;
      suffix = end;
    }
    if (/^\s*(?:(?:"[^"\n]*"|'[^'\n]*'|\([^\n)]*\))\s*)?\)/.test(text.slice(suffix))) {
      results.push(unescape(text.slice(start, end)));
    }
  }
  for (const match of text.matchAll(/^\s{0,3}\[[^\]\n]+\]:\s*(<[^>\n]+>|\S+)/gm)) {
    results.push(unescape(match[1].replace(/^<|>$/g, '')));
  }
  return results;
}

export function codeReferences(meta) {
  const values = [];
  for (const key of ['code_refs', 'code_owns']) {
    if (meta?.[key] === undefined) continue;
    if (!Array.isArray(meta[key]) || meta[key].some(v => typeof v !== 'string' || !v)) {
      throw new Error(key + ' must be a list of path strings');
    }
    values.push(...meta[key]);
  }
  return [...new Set(values)];
}

export function globMatcher(pattern) {
  if (!pattern || pattern.includes('\\') || pattern.startsWith('/') || /^[A-Za-z]:/.test(pattern) ||
      pattern.split('/').some(part => !part || part === '.' || part === '..') || /[\[\]{}]/.test(pattern)) {
    throw new Error('Code mappings require normalized root-relative paths with *, **, ?: ' + pattern);
  }
  const chars = Array.from(pattern), tokens = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c === '*' && chars[i + 1] === '*') {
      i++;
      if (chars[i + 1] === '/') { i++; tokens.push({ kind: 'directories' }); }
      else tokens.push({ kind: 'all' });
    } else if (c === '*') tokens.push({ kind: 'segment' });
    else if (c === '?') tokens.push({ kind: 'one' });
    else tokens.push({ kind: 'literal', value: c });
  }
  // Dynamic programming bounds work by pattern length * path length;
  // repeated wildcards must not cause exponential regex backtracking.
  return { test(value) {
    const input = Array.from(value);
    let previous = new Uint8Array(input.length + 1);
    previous[0] = 1;
    for (const token of tokens) {
      const next = new Uint8Array(input.length + 1);
      if (['all', 'segment', 'directories'].includes(token.kind)) next[0] = previous[0];
      let reachable = previous[0];
      for (let j = 1; j <= input.length; j++) {
        const char = input[j - 1];
        if (token.kind === 'all' || token.kind === 'segment') {
          next[j] = previous[j] || (next[j - 1] && (token.kind === 'all' || char !== '/'));
        } else if (token.kind === 'directories') {
          next[j] = previous[j] || (reachable && char === '/');
          reachable ||= previous[j];
        } else {
          next[j] = previous[j - 1] && (token.kind === 'one' ? char !== '/' : char === token.value);
        }
      }
      previous = next;
    }
    return Boolean(previous[input.length]);
  } };
}

export function relative(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}
