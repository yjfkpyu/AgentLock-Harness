import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { validate } from '../templates/zh-CN/scripts/validate-docs.mjs';
import { markdownLinks, localPath, parseDocument } from '../templates/zh-CN/scripts/doc-tools.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function list(directory, base = directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === '.DS_Store' || entry.isSymbolicLink()) return [];
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? list(file, base) : [path.relative(base, file).split(path.sep).join('/')];
  }).sort();
}

// 1. Validate v1 documentation templates bilingual parity & structure
const zh = path.join(root, 'templates/zh-CN'), en = path.join(root, 'templates/en-US');
assert.deepEqual(list(zh), list(en), 'Template file sets differ');
for (const name of [...list(zh).filter(name => name.endsWith('.mjs')), 'profiles/profiles.json']) {
  assert.equal(fs.readFileSync(path.join(zh, name), 'utf8'), fs.readFileSync(path.join(en, name), 'utf8'), 'Distribution drift: ' + name);
}
for (const locale of ['zh-CN', 'en-US']) {
  const result = validate(path.join(root, 'templates', locale), { mode: 'template' });
  assert.deepEqual(result.errors, [], locale + ' errors');
  assert.deepEqual(result.warnings, [], locale + ' warnings');
  console.log(locale + ': ' + result.files + ' Markdown documents; structure passed without warnings.');
}

// 2. Validate v2.1 harness-templates bilingual parity & shared executable/config alignment
const hZh = path.join(root, 'harness-templates/zh-CN'), hEn = path.join(root, 'harness-templates/en-US');
assert.deepEqual(list(hZh), list(hEn), 'Harness template file sets differ between zh-CN and en-US');
const sharedMatcher = (name) =>
  /\.(?:mjs|sh|json|yml)$/.test(name) ||
  name.endsWith('Dockerfile.sandbox') ||
  name.endsWith('.json.tmpl') ||
  name.endsWith('.toml.tmpl') ||
  name.startsWith('common/git-hooks/') ||
  name === 'common/harness-gitignore';

for (const name of list(hZh).filter(sharedMatcher)) {
  assert.equal(
    fs.readFileSync(path.join(hZh, name), 'utf8'),
    fs.readFileSync(path.join(hEn, name), 'utf8'),
    'Harness distribution drift: ' + name
  );
}
console.log('harness-templates: ' + list(hZh).length + ' files aligned across zh-CN and en-US.');

// 3. Validate root, docs/, .github/ Markdown relative links
const markdown = [
  ...fs.readdirSync(root).filter(name => name.endsWith('.md')),
  ...list(path.join(root, 'docs')).filter(name => name.endsWith('.md')).map(name => 'docs/' + name),
  ...list(path.join(root, '.github')).filter(name => name.endsWith('.md')).map(name => '.github/' + name),
];
for (const name of markdown) {
  const file = path.join(root, name);
  for (const target of markdownLinks(parseDocument(fs.readFileSync(file, 'utf8')).body)) {
    if (/^(?:[A-Za-z][A-Za-z0-9+.-]*:|#|\/\/)/.test(target)) continue;
    const clean = decodeURIComponent(target.split(/[?#]/)[0]);
    if (clean) assert.ok(fs.existsSync(localPath(root, clean, path.dirname(file))), name + ': broken link -> ' + target);
  }
}
console.log('Repository links and bilingual distribution parity (v1 + v2.1) passed. Semantic and agent evaluation remain separate.');
