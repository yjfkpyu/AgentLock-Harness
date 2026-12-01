import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const locale of ['zh-CN', 'en-US']) {
const template = path.join(repository, 'templates', locale);
const { initialize } = await import(path.join(template, 'scripts/init-docs.mjs'));
const { validate } = await import(path.join(template, 'scripts/validate-docs.mjs'));
const { documentMap } = await import(path.join(template, 'scripts/doc-map.mjs'));
const { parseDocument, inside, localPath } = await import(path.join(template, 'scripts/doc-tools.mjs'));
describe(locale, () => {
const current = '---\nstatus: Current\nowner: test\nlast_verified: 2026-09-29\n---\n\n';
function write(root, name, content) {
  const target = localPath(root, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}
function fixture(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, 'docs-tools-'));
  t.after(() => {
    const resolved = fs.realpathSync(root);
    assert.ok(inside(parent, resolved) && resolved !== parent && path.basename(resolved).startsWith('docs-tools-'));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return root;
}
function isolated(root, extra = {}) {
  write(root, 'docs.config.json', JSON.stringify({
    version: 1, mode: 'project', documentRoots: ['docs'],
    requiredFiles: [], exclude: ['archive'], entryBudgets: {}, ...extra,
  }));
}
function cli(script, args, cwd) {
  return spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
}

test('模板自身的结构、入口预算与依赖检查通过', () => {
  const result = validate(template, { mode: 'template' });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test('所有类型可独立初始化，生成项目脱离模板仍可校验', async t => {
  const root = fixture(t);
  const catalog = JSON.parse(fs.readFileSync(path.join(template, 'profiles/profiles.json'), 'utf8'));
  for (const profile of Object.keys(catalog)) {
    await t.test(profile, () => {
      const target = path.join(root, '中文 项目 ' + profile);
      const preview = initialize(target, { profile });
      assert.equal(preview.written, false);
      assert.equal(fs.existsSync(target), false);
      const result = initialize(target, { profile, write: true });
      assert.equal(result.written, true);
      assert.deepEqual(validate(target).errors, []);
      const execution = cli(path.join(target, 'scripts/validate-docs.mjs'), ['.', '--mode', 'project', '--json'], target);
      assert.equal(execution.status, 0, execution.stderr);
      assert.deepEqual(JSON.parse(execution.stdout).errors, []);
      assert.ok(JSON.parse(execution.stdout).warnings.length > 0, '未填写样板必须显示核验提示');
      assert.equal(fs.existsSync(path.join(target, 'scripts/init-docs.mjs')), false);
      assert.equal(fs.existsSync(path.join(target, 'profiles')), false);
    });
  }
});

test('最小配置仅附带路由必需的接入指南，不复制完整过程库', t => {
  const target = path.join(fixture(t), 'minimal');
  initialize(target, { write: true });
  assert.equal(fs.existsSync(path.join(target, 'docs/05-project')), false);
  assert.deepEqual(fs.readdirSync(path.join(target, 'docs/08-process')).sort(), ['conventions.md', 'project-intake.md']);
  assert.equal(fs.existsSync(path.join(target, 'docs/04-design')), false);
});

test('覆盖保护在任何写入前检查所有目标，保留已有内容', t => {
  const root = fixture(t);
  write(root, 'scripts/doc-map.mjs', 'existing user work');
  write(root, 'unrelated.txt', 'keep');
  assert.throws(() => initialize(root, { write: true }), /Refusing to overwrite/);
  assert.equal(fs.existsSync(path.join(root, 'AGENTS.md')), false);
  assert.equal(fs.readFileSync(path.join(root, 'scripts/doc-map.mjs'), 'utf8'), 'existing user work');
  assert.equal(fs.readFileSync(path.join(root, 'unrelated.txt'), 'utf8'), 'keep');
});

test('未知类型与父路径文件冲突均不留下初始化文件', t => {
  const root = fixture(t);
  assert.throws(() => initialize(path.join(root, 'unknown'), { profile: 'invalid', write: true }), /Unknown profile/);
  assert.equal(fs.existsSync(path.join(root, 'unknown')), false);
  write(root, 'docs', 'not a directory');
  assert.throws(() => initialize(root, { write: true }), /parent is not a directory/);
  assert.equal(fs.existsSync(path.join(root, 'AGENTS.md')), false);
});

test('解析 UTF-8 BOM、CRLF、注释及两类字符串列表', () => {
  const result = parseDocument('\uFEFF---\r\nstatus: Current # note\r\nowner: "team # one"\r\ncode_refs:\r\n  - src/**/*.js\r\nmust_read_with: ["docs/a.md"]\r\n---\r\ntext\r\n');
  assert.deepEqual(result.errors, []);
  assert.equal(result.meta.owner, 'team # one');
  assert.deepEqual(result.meta.code_refs, ['src/**/*.js']);
  assert.deepEqual(result.meta.must_read_with, ['docs/a.md']);
  assert.equal(result.body, 'text\n');
});

test('普通路径中的撇号不吞掉行尾注释', () => {
  const result = parseDocument("---\nstatus: Draft\nowner: O'Reilly # team\ncode_refs:\n  - src/O'Reilly/** # note\nlabels: [\"one # two\", \"three\"] # end\n---\n");
  assert.deepEqual(result.errors, []);
  assert.equal(result.meta.owner, "O'Reilly");
  assert.deepEqual(result.meta.code_refs, ["src/O'Reilly/**"]);
  assert.deepEqual(result.meta.labels, ['one # two', 'three']);
});

test('拒绝重复字段与不支持的嵌套，避免静默误读元数据', () => {
  assert.ok(parseDocument('---\nstatus: Current\nstatus: Draft\n---\n').errors.some(e => e.includes('Duplicate field')));
  assert.ok(parseDocument('---\nobject:\n  nested: value\n---\n').errors.some(e => e.includes('Nested or multiline')));
  assert.ok(parseDocument('---\nstatus: Current\n').errors.some(e => e.includes('Unclosed')));
});

test('项目 Current 占位内容被拒绝，模板允许；代码示例不误报', t => {
  const root = fixture(t);
  isolated(root);
  write(root, 'docs/a.md', current + '# 内容\n待填写\n');
  assert.ok(validate(root).errors.some(e => e.includes('placeholders')));
  assert.deepEqual(validate(root, { mode: 'template' }).errors, []);
  write(root, 'docs/a.md', current + '# 内容\n已核验。\n~~~md\n待填写\n[示例](missing.md)\n~~~\n');
  assert.deepEqual(validate(root).errors, []);
});

test('日期、状态与 Draft 提示有明确区别', t => {
  const root = fixture(t);
  isolated(root);
  write(root, 'docs/a.md', current.replace('2026-09-29', '2026-02-30') + '# 内容\n');
  assert.ok(validate(root).errors.some(e => e.includes('valid last_verified')));
  write(root, 'docs/a.md', '---\nstatus: Draft\nowner: test\n---\n待填写\n');
  assert.deepEqual(validate(root).errors, []);
  assert.ok(validate(root).warnings.some(e => e.includes('Draft')));
  write(root, 'docs/a.md', current.replace('Current', 'Approved') + '# 内容\n');
  assert.ok(validate(root).errors.some(e => e.includes('Invalid status')));
});

test('校验真实相对链接与引用链接，忽略代码围栏和行内代码示例', t => {
  const root = fixture(t);
  isolated(root);
  write(root, 'docs/space name.md', current + '# 目标\n');
  write(root, 'docs/a.md', current + '[目标](space%20name.md#section)\n[引用][id]\n[id]: <space name.md>\n' +
    String.fromCharCode(96) + '[示例](missing.md)' + String.fromCharCode(96) + '\n~~~\n[x](missing.md)\n~~~\n');
  assert.deepEqual(validate(root).errors, []);
  write(root, 'docs/a.md', current + '[坏链接](missing.md)\n[x][broken]\n[broken]: also-missing.md\n');
  assert.equal(validate(root).errors.filter(e => e.includes('Broken link')).length, 2);
});

test('链接支持平衡括号、转义括号、查询参数及标题', t => {
  const root = fixture(t);
  isolated(root);
  write(root, 'docs/guide(v2).md', current);
  write(root, 'docs/a.md', current + '[one](guide(v2).md "title")\n[two](guide\\(v2\\).md)\n[three](guide%28v2%29.md?plain=1#part)\n');
  assert.deepEqual(validate(root).errors, []);
});

test('拒绝根目录同名前缀兄弟路径与链接逃逸', t => {
  const parent = fixture(t);
  const root = path.join(parent, 'repo');
  fs.mkdirSync(root);
  isolated(root);
  write(parent, 'repo-other/secret.md', 'outside');
  write(root, 'docs/a.md', current + '[outside](../../repo-other/secret.md)\n');
  assert.ok(validate(root).errors.some(e => e.includes('escapes project')));
  assert.throws(() => localPath(root, '../repo-other/secret.md'), /escapes project/);
});

test('符号链接不能让初始化器写入目标外部', t => {
  const parent = fixture(t);
  const root = path.join(parent, 'repo'), outside = path.join(parent, 'outside');
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(root, 'docs'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => initialize(root, { write: true }), /escapes project/);
  assert.deepEqual(fs.readdirSync(outside), []);
  assert.equal(fs.existsSync(path.join(root, 'AGENTS.md')), false);
});

test('必读循环和缺失依赖被发现，普通参考链接不产生依赖', t => {
  const root = fixture(t);
  isolated(root);
  const a = current.replace('owner: test', 'owner: test\nmust_read_with: ["docs/b.md"]');
  const b = current.replace('owner: test', 'owner: test\nmust_read_with: ["docs/a.md"]');
  write(root, 'docs/a.md', a);
  write(root, 'docs/b.md', b);
  assert.ok(validate(root).errors.some(e => e.includes('dependency cycle')));
  write(root, 'docs/b.md', current + '[参考](a.md)\n');
  assert.deepEqual(validate(root).errors, []);
  fs.unlinkSync(path.join(root, 'docs/b.md'));
  assert.ok(validate(root).errors.some(e => e.includes('Required-reading dependency unavailable')));
});

test('配置可裁剪扫描范围，必需入口不能被悄悄排除', t => {
  const root = fixture(t);
  isolated(root);
  write(root, 'docs/a.md', current);
  write(root, 'docs/archive/old.md', '---\nbroken');
  write(root, 'vendor/ignored.md', '---\nbroken');
  assert.deepEqual(validate(root).errors, []);
  isolated(root, { requiredFiles: ['AGENTS.md'] });
  assert.ok(validate(root).errors.some(e => e.includes('Missing required entry')));
  write(root, 'AGENTS.md', current);
  assert.ok(validate(root).errors.some(e => e.includes('not included in documentRoots')));
});

test('字符预算能发现只有一行但过长的入口', t => {
  const root = fixture(t);
  isolated(root, { entryBudgets: { 'docs/a.md': { characters: 100, lines: 20 } } });
  write(root, 'docs/a.md', current + '长'.repeat(150));
  assert.ok(validate(root).warnings.some(e => e.includes('Character budget exceeded')));
  assert.equal(validate(root).warnings.some(e => e.includes('Line budget exceeded')), false);
});

test('任务标题检查仅对显式 kind: task 生效', t => {
  const root = fixture(t);
  isolated(root);
  write(root, 'docs/task.md', current.replace('owner: test', 'owner: test\nkind: task') + '## 目标\n');
  assert.equal(validate(root).errors.filter(e => e.includes('Task missing heading')).length, 2);
  write(root, 'docs/task.md', current + '# 原有 OpenSpec 或 Issue 格式\n');
  assert.deepEqual(validate(root).errors, []);
});

test('映射支持零层或多层 glob、多主题及旧字段，排除历史', t => {
  const root = fixture(t);
  isolated(root);
  write(root, 'docs/api.md', current.replace('owner: test', 'owner: test\ncode_refs: ["src/**/api?.js"]'));
  write(root, 'docs/security.md', current.replace('owner: test', 'owner: test\ncode_owns:\n  - src/**'));
  write(root, 'docs/old.md', current.replace('Current', 'Archived').replace('owner: test', 'owner: test\ncode_refs: ["src/**"]'));
  assert.equal(documentMap(root, ['src/api1.js']).length, 2);
  assert.equal(documentMap(root, ['src/nested/api2.js']).length, 2);
  assert.deepEqual(documentMap(root, ['tests/api1.js']), []);
  assert.equal(documentMap(root).length, 2);
  assert.throws(() => documentMap(root, ['../outside']), /escapes project/);
});

test('复杂通配符不会让实际反查命令陷入正则回溯', t => {
  const root = fixture(t);
  isolated(root);
  const pattern = 'src/' + '*a'.repeat(30) + 'b.js';
  write(root, 'docs/a.md', current.replace('owner: test', 'owner: test\ncode_refs: ' + JSON.stringify([pattern])));
  const result = spawnSync(process.execPath, [path.join(template, 'scripts/doc-map.mjs'), root,
    '--changed', 'src/' + 'a'.repeat(40) + '.js', '--json'], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, String(result.error ?? result.stderr));
  assert.deepEqual(JSON.parse(result.stdout), []);
});

test('不把 YAML 列表中的嵌套对象误读为路径字符串', () => {
  for (const items of ['  - path: src/**', '  - - src/**\n    - tests/**', '  - src/**\n    - tests/**']) {
    const result = parseDocument('---\nstatus: Draft\nowner: test\ncode_refs:\n' + items + '\n---\n');
    assert.ok(result.errors.length > 0, items);
  }
});

test('错误命令参数返回失败，JSON 输出可机器读取', t => {
  const root = fixture(t);
  isolated(root);
  const script = path.join(template, 'scripts/validate-docs.mjs');
  assert.equal(cli(script, [root, '--mode', 'invalid'], root).status, 1);
  assert.equal(cli(script, [root, '--unknown'], root).status, 1);
  const result = cli(script, [root, '--json'], root);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).errors, []);
});

test('拼错配置字段应报错，不能静默回退默认值', t => {
  const root = fixture(t);
  isolated(root, { documentRoot: ['ignored'] });
  assert.throws(() => validate(root), /documentRoot/);
});

test('显式扫描入口仍遵守目录名与根相对排除规则', t => {
  const root = fixture(t);
  isolated(root, { documentRoots: ['docs/archive', 'docs/internal', 'docs/public'], exclude: ['archive', 'docs/internal'] });
  write(root, 'docs/archive/a.md', '---\nbroken');
  write(root, 'docs/internal/a.md', '---\nbroken');
  write(root, 'docs/public/a.md', current);
  assert.equal(validate(root).files, 1);
  assert.deepEqual(validate(root).errors, []);
});

test('悬空链接在预检查中阻止整次初始化', t => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.symlinkSync('missing.mjs', path.join(root, 'scripts/doc-map.mjs'));
  assert.throws(() => initialize(root, { write: true }));
  assert.equal(fs.existsSync(path.join(root, 'AGENTS.md')), false);
  assert.equal(fs.lstatSync(path.join(root, 'scripts/doc-map.mjs')).isSymbolicLink(), true);
});

test('映射字段不接受隐藏目录逃逸或空路径', t => {
  const root = fixture(t);
  isolated(root);
  for (const ref of ['//outside/file', './src/**', 'src//file.js', 'src/./file.js', 'src/../secret', '']) {
    write(root, 'docs/a.md', current.replace('owner: test', 'owner: test\ncode_refs: ' + JSON.stringify([ref])));
    assert.ok(validate(root).errors.length > 0, ref);
  }
});

test('入口预算默认提示，不能诱导删除必要契约', t => {
  const root = fixture(t);
  isolated(root, { entryBudgets: { 'docs/a.md': { characters: 100 } } });
  write(root, 'docs/a.md', current + 'x'.repeat(150));
  assert.deepEqual(validate(root).errors, []);
  assert.equal(validate(root).warnings.length, 1);
  const script = path.join(template, 'scripts/validate-docs.mjs');
  assert.equal(cli(script, [root, '--json'], root).status, 0);
  const strict = cli(script, [root, '--strict', '--json'], root);
  assert.equal(strict.status, 1);
  assert.equal(JSON.parse(strict.stdout).warnings.length, 1);
});

test('预算键不能用非规范路径静默绕过限制', t => {
  const root = fixture(t);
  for (const name of ['./docs/a.md', 'docs/../a.md', path.join(root, 'docs/a.md')]) {
    isolated(root, { entryBudgets: { [name]: { characters: 10 } } });
    assert.throws(() => validate(root));
  }
});

test('拒绝可能改变对象原型的元数据字段', () => {
  const parsed = parseDocument('---\nstatus: Current\nowner: test\n__proto__: hidden\n---\n');
  assert.ok(parsed.errors.length > 0);
});

test('生成内容确定且保留选定语言；校验只读', t => {
  const root = fixture(t);
  const one = path.join(root, 'one'), two = path.join(root, 'two');
  initialize(one, { write: true });
  const output = initialize(two, { write: true });
  for (const name of output.files) {
    assert.equal(fs.readFileSync(path.join(one, name), 'utf8'), fs.readFileSync(path.join(two, name), 'utf8'), name);
  }
  const before = fs.statSync(path.join(one, 'AGENTS.md')).mtimeMs;
  const index = fs.readFileSync(path.join(one, 'docs/README.md'), 'utf8');
  assert.match(index, locale === 'zh-CN' ? /已启用文档/ : /Enabled Documents/);
  assert.deepEqual(validate(one).errors, []);
  assert.equal(fs.statSync(path.join(one, 'AGENTS.md')).mtimeMs, before);
});

test('SESSION 超过默认六十行时提示整理并保留快照及稳定入口', t => {
  const root = path.join(fixture(t), 'project');
  initialize(root, { write: true });
  const stable = ['AGENTS.md', 'docs/00-context.md', 'DOCS_MAINTENANCE.md'];
  const before = stable.map(name => ({ name, content: fs.readFileSync(path.join(root, name), 'utf8'),
    mtime: fs.statSync(path.join(root, name)).mtimeMs }));
  const session = '---\nstatus: Draft\nowner: test\n---\n\n# Snapshot\n' +
    '- Current task detail\n'.repeat(53) + '- Blocker: environment missing\n- Next: verify original behavior\n';
  assert.equal(session.trimEnd().split('\n').length, 61);
  write(root, 'SESSION.md', session);
  const mtime = fs.statSync(path.join(root, 'SESSION.md')).mtimeMs;
  const result = validate(root);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some(message => message.startsWith('SESSION.md: Line budget exceeded 61/60')));
  assert.equal(fs.readFileSync(path.join(root, 'SESSION.md'), 'utf8'), session);
  assert.equal(fs.statSync(path.join(root, 'SESSION.md')).mtimeMs, mtime);
  for (const file of before) {
    assert.equal(fs.readFileSync(path.join(root, file.name), 'utf8'), file.content, file.name);
    assert.equal(fs.statSync(path.join(root, file.name)).mtimeMs, file.mtime, file.name);
  }
  const execution = cli(path.join(root, 'scripts/validate-docs.mjs'), ['.', '--json'], root);
  assert.equal(execution.status, 0, execution.stderr);
  assert.ok(JSON.parse(execution.stdout).warnings.some(message => message.startsWith('SESSION.md: Line budget exceeded 61/60')));
});

});
}
