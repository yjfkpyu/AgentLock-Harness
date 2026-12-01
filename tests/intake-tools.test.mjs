import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestName = '.agentlock.json';
function write(root, name, text) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'agentlock-intake-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
function snapshot(root) {
  const entries = [];
  function visit(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile()) entries.push([path.relative(root, file), fs.readFileSync(file, 'utf8'), fs.statSync(file).mtimeMs]);
    }
  }
  visit(root);
  return entries;
}
function run(script, args, extra = {}) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 5000, ...extra });
}
function manifest(root) { return JSON.parse(fs.readFileSync(path.join(root, manifestName), 'utf8')); }

for (const locale of ['zh-CN', 'en-US']) {
  const template = path.join(repository, 'templates', locale);
  const { initialize } = await import(pathToFileURL(path.join(template, 'scripts/init-docs.mjs')));
  describe(locale + ' incremental intake', () => {
    test('initial creation records stable ownership without machine paths or timestamps', t => {
      const root = path.join(fixture(t), 'project');
      initialize(root, { write: true });
      const data = manifest(root);
      assert.equal(data.version, 1);
      assert.equal(data.locale, locale);
      assert.deepEqual(data.profiles, ['minimal']);
      assert.equal(data.files['SESSION.md'].kind, 'seed');
      assert.equal(data.files['docs.config.json'].kind, 'seed');
      assert.equal(data.files['scripts/doc-tools.mjs'].kind, 'managed');
      assert.match(data.files['scripts/doc-tools.mjs'].sha256, /^[a-f0-9]{64}$/);
      assert.equal(JSON.stringify(data).includes(root), false);
      assert.equal(Object.hasOwn(data, 'updatedAt'), false);
    });

    test('profile expansion preserves edited and untouched seeds; preview and repeat are read-only', t => {
      const root = fixture(t);
      initialize(root, { write: true });
      write(root, 'SESSION.md', '# active user work\n');
      write(root, 'docs/README.md', '# existing task and contract sources\n');
      const before = snapshot(root);
      const preview = initialize(root, { update: true, profile: 'web-saas' });
      assert.equal(preview.written, false);
      assert.ok(preview.changes.some(row => row.path === 'docs/04-design/data-model.md' && row.action === 'add'));
      assert.deepEqual(snapshot(root), before);
      const result = initialize(root, { update: true, profile: 'web-saas', write: true });
      assert.equal(result.written, true);
      for (const row of before.filter(row => row[0] !== manifestName)) {
        assert.deepEqual(snapshot(root).find(now => now[0] === row[0]), row, row[0]);
      }
      assert.ok(fs.existsSync(path.join(root, 'docs/04-design/data-model.md')));
      assert.deepEqual(manifest(root).profiles, ['minimal', 'web-saas']);
      const expanded = snapshot(root);
      const repeated = initialize(root, { update: true, profile: 'minimal', write: true });
      assert.equal(repeated.written, false);
      assert.deepEqual(snapshot(root), expanded);
    });

    test('source upgrades refresh only unmodified managed assets and refuse conflicts before writes', async t => {
      const parent = fixture(t), source = path.join(parent, 'source'), root = path.join(parent, 'project');
      fs.cpSync(template, source, { recursive: true });
      const { initialize: fromCopy } = await import(pathToFileURL(path.join(source, 'scripts/init-docs.mjs')));
      fromCopy(root, { write: true });
      const session = fs.readFileSync(path.join(root, 'SESSION.md'), 'utf8');
      fs.appendFileSync(path.join(source, 'scripts/doc-tools.mjs'), '\n// upgraded tooling\n');
      fs.appendFileSync(path.join(source, 'SESSION.md'), '\nnew seed must not replace project state\n');
      const updated = fromCopy(root, { update: true, write: true });
      assert.ok(updated.changes.some(row => row.path === 'scripts/doc-tools.mjs' && row.action === 'update'));
      assert.ok(fs.readFileSync(path.join(root, 'scripts/doc-tools.mjs'), 'utf8').endsWith('// upgraded tooling\n'));
      assert.equal(fs.readFileSync(path.join(root, 'SESSION.md'), 'utf8'), session);
      fs.appendFileSync(path.join(root, 'scripts/doc-tools.mjs'), '// local customization\n');
      const before = snapshot(root);
      const preview = fromCopy(root, { update: true, profile: 'web-saas' });
      assert.ok(preview.changes.some(row => row.path === 'scripts/doc-tools.mjs' && row.action === 'conflict'));
      assert.throws(() => fromCopy(root, { update: true, profile: 'web-saas', write: true }), /conflict/i);
      assert.deepEqual(snapshot(root), before);
    });

    test('missing or forged ownership never adopts or changes existing files', t => {
      const root = fixture(t);
      write(root, 'AGENTS.md', '# owner instructions\n');
      assert.throws(() => initialize(root, { update: true, write: true }), /manifest/i);
      assert.equal(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), '# owner instructions\n');
      fs.unlinkSync(path.join(root, 'AGENTS.md'));
      initialize(root, { write: true });
      for (const alter of [
        data => { data.files['SESSION.md'].kind = 'managed'; },
        data => { data.files['../outside'] = data.files['SESSION.md']; },
        data => { data.files['src/user.js'] = data.files['scripts/doc-tools.mjs']; },
        data => { data.locale = locale === 'zh-CN' ? 'en-US' : 'zh-CN'; },
      ]) {
        const original = fs.readFileSync(path.join(root, manifestName), 'utf8');
        const data = JSON.parse(original); alter(data);
        write(root, manifestName, JSON.stringify(data));
        const before = snapshot(root);
        assert.throws(() => initialize(root, { update: true, write: true }), /manifest|locale|ownership|path/i);
        assert.deepEqual(snapshot(root), before);
        write(root, manifestName, original);
      }
    });

    test('symlinks inside the project cannot redirect managed updates', t => {
      const root = fixture(t);
      initialize(root, { write: true });
      const file = path.join(root, 'scripts/doc-tools.mjs');
      const text = fs.readFileSync(file, 'utf8');
      write(root, 'user-code.mjs', text);
      fs.unlinkSync(file);
      fs.symlinkSync('../user-code.mjs', file);
      assert.throws(() => initialize(root, { update: true, write: true }), /symlink/i);
      assert.equal(fs.readFileSync(path.join(root, 'user-code.mjs'), 'utf8'), text);
    });

    test('update JSON reports both preview and actionable errors', t => {
      const root = fixture(t), script = path.join(template, 'scripts/init-docs.mjs');
      let result = run(script, [root, '--write', '--json']);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(JSON.parse(result.stdout).written, true);
      result = run(script, [root, '--update', '--profile', 'cli-tool', '--json']);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(JSON.parse(result.stdout).written, false);
      assert.ok(JSON.parse(result.stdout).changes.length > 0);
      result = run(script, [root, '--update', '--profile', 'wrong', '--json']);
      assert.equal(result.status, 1);
      assert.match(JSON.parse(result.stdout).error, /Unknown profile/);
    });

    test('mid-update disk failure reports written assets and keeps the prior manifest', async t => {
      const parent = fixture(t), source = path.join(parent, 'source'), root = path.join(parent, 'project');
      fs.cpSync(template, source, { recursive: true });
      const { initialize: fromCopy } = await import(pathToFileURL(path.join(source, 'scripts/init-docs.mjs')));
      fromCopy(root, { write: true });
      const before = fs.readFileSync(path.join(root, manifestName), 'utf8');
      for (const name of ['doc-tools.mjs', 'validate-docs.mjs']) fs.appendFileSync(path.join(source, 'scripts', name), '\n// revision\n');
      const rename = fs.renameSync;
      try {
        fs.renameSync = (from, to) => {
          if (to === path.join(root, 'scripts/validate-docs.mjs')) throw new Error('simulated disk failure');
          return rename(from, to);
        };
        assert.throws(() => fromCopy(root, { update: true, write: true }), error => {
          assert.match(error.message, /disk failure/);
          assert.deepEqual(error.writtenFiles, ['scripts/doc-tools.mjs']);
          return true;
        });
      } finally { fs.renameSync = rename; }
      assert.equal(fs.readFileSync(path.join(root, manifestName), 'utf8'), before);
      assert.equal(fs.readdirSync(path.join(root, 'scripts')).some(name => name.includes('.agentlock-')), false);
    });

    test('a partial exclusive creation is identified in the failure receipt', t => {
      const root = fixture(t), original = fs.writeFileSync;
      try {
        fs.writeFileSync = (file, content, options) => {
          if (file === path.join(root, 'AGENTS.md')) {
            original(file, Buffer.from(content).subarray(0, 10), options);
            throw new Error('simulated ENOSPC after partial creation');
          }
          return original(file, content, options);
        };
        assert.throws(() => initialize(root, { write: true }), error => {
          assert.deepEqual(error.writtenFiles, []);
          assert.deepEqual(error.attemptedFiles, ['AGENTS.md']);
          assert.equal(error.failedFile, 'AGENTS.md');
          return true;
        });
      } finally { fs.writeFileSync = original; }
      assert.equal(fs.statSync(path.join(root, 'AGENTS.md')).size, 10);
    });

    test('failure before the next write identifies that path rather than the previous successful file', t => {
      const root = fixture(t), original = fs.mkdirSync;
      let calls = 0;
      try {
        fs.mkdirSync = (...args) => {
          if (++calls === 2) throw new Error('simulated parent-directory failure');
          return original(...args);
        };
        assert.throws(() => initialize(root, { write: true }), error => {
          assert.deepEqual(error.writtenFiles, ['AGENTS.md']);
          assert.equal(error.failedFile, 'SESSION.md');
          return true;
        });
      } finally { fs.mkdirSync = original; }
    });
  });

  describe(locale + ' bounded discovery', () => {
    const script = path.join(template, 'scripts/doc-find.mjs');
    function project(t) {
      const root = fixture(t);
      write(root, 'docs.config.json', JSON.stringify({ locale, documentRoots: ['docs'], requiredFiles: [], entryBudgets: {}, exclude: ['archive', 'tmp'] }));
      write(root, 'docs/cli.md', '---\nstatus: Current\nowner: test\nlast_verified: 2026-10-20\ntrigger: CLI 参数与命令契约\ncode_refs: ["src/cli/**"]\n---\n\n# CLI contracts\n\n## 参数校验\n\nSensitive full body should not be printed.\n');
      write(root, 'docs/frontend.md', '---\nstatus: Draft\nowner: test\ntrigger: 前端交互\ncode_refs: ["src/ui/**"]\n---\n\n# Frontend\n');
      write(root, 'docs/multi-agent.md', '# Parallel execution\n');
      return root;
    }
    function query(root, args = [], extra = {}) { return run(script, [root, ...args], extra); }
    function parsed(root, args = []) {
      const result = query(root, [...args, '--json']);
      assert.equal(result.status, 0, result.stderr + result.stdout);
      return JSON.parse(result.stdout);
    }

    test('explicit topic/path queries return relevant references and never document bodies', t => {
      const root = project(t), before = snapshot(root);
      const result = parsed(root, ['--topic', '参数', '--changed', 'src/cli/run.js']);
      assert.deepEqual(result.matches.map(row => row.document), ['docs/cli.md']);
      assert.equal(result.matches[0].status, 'Current');
      assert.equal(result.matches[0].section.line, 11);
      assert.match(result.matches[0].reason, /topic|code_refs/i);
      assert.equal(JSON.stringify(result).includes('Sensitive full body'), false);
      assert.deepEqual(snapshot(root), before);
      const switched = parsed(root, ['--changed', 'src/ui/view.js']);
      assert.deepEqual(switched.matches.map(row => row.document), ['docs/frontend.md']);
      assert.equal(switched.matches[0].status, 'Draft');
      const missing = parsed(root, ['--topic', 'nonexistent-behavior']);
      assert.deepEqual(missing.matches, []);
      assert.match(missing.notice, /hint|constraint/i);
    });

    test('queries are deterministic and capped in complete text and valid JSON output', t => {
      const root = project(t);
      for (let i = 0; i < 25; i++) write(root, `docs/cli-${String(i).padStart(2, '0')}.md`, '# CLI ' + '规则'.repeat(70) + '\n\n## 参数\n');
      for (const json of [false, true]) {
        const args = ['--topic', 'CLI', '--limit', '20', '--max-chars', '700', ...(json ? ['--json'] : [])];
        const first = query(root, args), second = query(root, args);
        assert.equal(first.status, 0, first.stderr);
        assert.equal(first.stdout, second.stdout);
        assert.ok(Array.from(first.stdout).length <= 700, Array.from(first.stdout).length);
        if (json) {
          const data = JSON.parse(first.stdout);
          assert.ok(data.omitted > 0);
          assert.ok(data.matches.length < 20);
        } else assert.match(first.stdout, /omitted/i);
      }
      assert.ok(parsed(root, ['--topic', 'CLI']).matches.length <= 5);
    });

    test('exclusions, archived sources and malformed metadata do not become current hints', t => {
      const root = project(t);
      write(root, 'docs/archive/a.md', '# CLI archived\n');
      write(root, 'docs/tmp/a.md', '# CLI temp\n');
      write(root, 'docs/old.md', '---\nstatus: Archived\nowner: test\n---\n# CLI old\n');
      write(root, 'docs/broken.md', '---\nstatus: Draft\n  bad: mapping\n---\n# CLI invalid\n');
      const result = parsed(root, ['--topic', 'CLI']);
      assert.deepEqual(result.matches.map(row => row.document), ['docs/cli.md']);
      assert.equal(result.scan.invalid, 1);
      assert.equal(result.scan.partial, true);
    });

    test('large files use bounded reads and expose partial coverage under limited Node memory', t => {
      const root = project(t), file = path.join(root, 'docs/huge.md');
      write(root, 'docs/huge.md', '# CLI large\n');
      fs.truncateSync(file, 96 * 1024 * 1024);
      const result = run(script, [root, '--topic', 'CLI', '--json'], { env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=32' } });
      assert.equal(result.status, 0, result.stderr);
      const data = JSON.parse(result.stdout);
      assert.equal(data.scan.partial, true);
      assert.ok(data.scan.bytes <= 4 * 16384);
      assert.ok(data.matches.some(row => row.document === 'docs/huge.md'));
    });

    test('search caps content candidates and discloses omitted coverage', t => {
      const root = project(t);
      for (let i = 0; i < 1002; i++) write(root, `docs/entry-${String(i).padStart(4, '0')}.md`, '# CLI ' + i + '\n');
      const result = parsed(root, ['--topic', 'CLI']);
      assert.equal(result.scan.read, 1000);
      assert.ok(result.scan.candidates > 1000);
      assert.equal(result.scan.partial, true);
    });

    test('unsafe paths, absent query and invalid bounds return bounded JSON errors', t => {
      const root = project(t);
      for (const args of [[], ['--changed', '../outside'], ['--limit', '0', '--topic', 'CLI'], ['--max-chars', '20', '--topic', 'CLI']]) {
        const result = query(root, [...args, '--json']);
        assert.equal(result.status, 1);
        assert.equal(typeof JSON.parse(result.stdout).error, 'string');
      }
      const long = query(root, ['--unknown-' + 'x'.repeat(8000), '--json']);
      assert.equal(long.status, 1);
      assert.ok(Array.from(long.stdout).length <= 2400);
      assert.equal(typeof JSON.parse(long.stdout).error, 'string');
    });

    test('serialized error output respects the requested budget including escaped controls', t => {
      const root = project(t);
      write(root, 'docs.config.json', JSON.stringify({ ['\u0001'.repeat(350)]: true }));
      const result = query(root, ['--topic', 'CLI', '--max-chars', '512', '--json']);
      assert.equal(result.status, 1);
      assert.equal(typeof JSON.parse(result.stdout).error, 'string');
      assert.ok(Array.from(result.stdout).length <= 512, Array.from(result.stdout).length);
    });

    test('an explicit scan root cannot traverse an internal symlink to excluded content', t => {
      const root = project(t);
      write(root, 'vendor/private/secret.md', '# CLI should remain excluded\n');
      fs.symlinkSync('../vendor', path.join(root, 'docs/alias'), process.platform === 'win32' ? 'junction' : 'dir');
      write(root, 'docs.config.json', JSON.stringify({ locale, documentRoots: ['docs/alias/private'], requiredFiles: [], entryBudgets: {}, exclude: ['vendor'] }));
      const result = parsed(root, ['--topic', 'CLI']);
      assert.deepEqual(result.matches, []);
      assert.equal(result.scan.read, 0);
    });

    test('long headings match their full read text while only output titles are shortened', t => {
      const root = project(t);
      write(root, 'docs/long.md', '# Overview\n\n## ' + 'a'.repeat(110) + ' UniqueNeedle\n');
      const result = parsed(root, ['--topic', 'UniqueNeedle']);
      assert.deepEqual(result.matches.map(row => row.document), ['docs/long.md']);
      assert.equal(result.matches[0].section.line, 3);
      assert.ok(Array.from(result.matches[0].section.title).length <= 100);
      assert.equal(result.scan.partial, false);
    });

    test('generated project discovery runs without the template repository', t => {
      const root = fixture(t);
      initialize(root, { profile: 'cli-tool', write: true });
      const result = run(path.join(root, 'scripts/doc-find.mjs'), ['.', '--topic', 'API', '--json'], { cwd: root });
      assert.equal(result.status, 0, result.stderr);
      assert.ok(JSON.parse(result.stdout).matches.length > 0);
    });

    test('all CLI entry points run through directory aliases rather than silently exiting', t => {
      const parent = fixture(t), alias = path.join(parent, 'template-alias'), root = path.join(parent, 'project');
      fs.symlinkSync(template, alias, process.platform === 'win32' ? 'junction' : 'dir');
      const created = run(path.join(alias, 'scripts/init-docs.mjs'), [root, '--profile', 'cli-tool', '--write', '--json']);
      assert.equal(created.status, 0, created.stderr);
      assert.ok(created.stdout.trim(), 'initializer must execute through a directory alias');
      assert.equal(JSON.parse(created.stdout).written, true);
      const projectAlias = path.join(parent, 'project-alias');
      fs.symlinkSync(root, projectAlias, process.platform === 'win32' ? 'junction' : 'dir');
      for (const [name, args] of [
        ['validate-docs.mjs', [root, '--json']],
        ['doc-map.mjs', [root, '--json']],
        ['doc-find.mjs', [root, '--topic', 'API', '--json']],
      ]) {
        const result = run(path.join(projectAlias, 'scripts', name), args);
        assert.equal(result.status, 0, name + ': ' + result.stderr);
        assert.ok(result.stdout.trim(), name + ' must execute through a directory alias');
        JSON.parse(result.stdout);
      }
    });
  });
}
