import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readInputs, safePath } from '../action/index.mjs';
import { REDRAW, readRepository } from '../src/local.js';
import { cityURL, installURL, markdown, workflow } from '../src/readme.js';
import { themeList } from '../src/themes.js';

const env = extra => ({ GITHUB_REPOSITORY: 'ada/engine', ...Object.fromEntries(Object.entries(extra).map(([k, v]) => ['INPUT_' + k.toUpperCase(), v])) });

test('inputs have working defaults and strict checks', () => {
  const o = readInputs(env({}));
  assert.deepEqual([o.target.owner, o.theme, o.output, o.width, o.height, o.commit, o.caption, o.transparent], ['ada', 'twilight', 'git-after-dark.svg', 600, 224, true, true, false]);
  assert.equal(readInputs(env({ target: 'ada', theme: 'Midnight Tokyo', commit: 'false' })).theme, 'midnight-tokyo');
  for (const bad of [{ target: 'a/b; rm -rf /' }, { theme: 'beige' }, { output: 'x.html' }, { width: '9999' }, { width: '1e3x' }, { transparent: 'yes' }, { by: 'files' }, { hour: '24' }]) assert.throws(() => readInputs(env(bad)), undefined, JSON.stringify(bad));
});
test('the output cannot leave the repository', t => {
  const dir = mkdtempSync(join(tmpdir(), 'gad-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'repo', 'docs'), { recursive: true }); mkdirSync(join(dir, 'outside')); symlinkSync(join(dir, 'outside'), join(dir, 'repo', 'link'));
  const root = join(dir, 'repo');
  assert.match(safePath(root, 'docs/new/city.svg'), /docs[\\/]new[\\/]city\.svg$/);
  for (const bad of ['../x.svg', '/tmp/x.svg', 'docs/../../x.svg', 'link/x.svg', '.git/x.svg', '.GIT/hooks/x.svg', '.']) assert.throws(() => safePath(root, bad), /inside the repository/, bad);
});
test('nightly redraws are not counted as activity', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'gad-')); t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=A', '-c', 'user.email=a@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd, stdio: 'pipe' });
  git('init', '-q');
  for (const [file, message] of [['a.js', 'work'], ['git-after-dark.svg', REDRAW], ['b.js', 'Mention: ' + REDRAW]]) { writeFileSync(join(cwd, file), message); git('add', '.'); git('commit', '-qm', message); }
  assert.equal(readRepository(cwd).rows.reduce((n, r) => n + r[1], 0), 2);
});
test('the generated workflow only uses inputs the action has', () => {
  const action = readFileSync(new URL('../action.yml', import.meta.url), 'utf8'), known = [...action.split('outputs:')[0].matchAll(/^ {2}(\w+):$/gm)].map(m => m[1]);
  const yaml = workflow({ target: 'ada/engine', theme: 'aurora', width: 800, height: 240, transparent: true, labels: true, by: 'contributors' });
  const used = [...yaml.split('with:')[1].matchAll(/^ {10}(\w+): \S/gm)].map(m => m[1]);
  assert.deepEqual(used, ['target', 'theme', 'output', 'width', 'height', 'transparent', 'labels', 'by']);
  assert.ok(used.every(u => known.includes(u)));
  assert.match(yaml, /permissions:\n {2}contents: write/);
  assert.doesNotMatch(yaml, /secrets\.|\t/);
  for (const t of themeList) assert.ok(action.includes(t.id), t.id);
});
test('links are encoded', () => {
  assert.equal(cityURL('ada/engine', { theme: 'aurora' }), 'https://rajithdev.github.io/git-after-dark/?c=ada/engine&theme=aurora');
  assert.match(markdown('ada'), /^\[!\[ada as a pixel-art city\]\(git-after-dark\.svg\)\]\(https:/);
  assert.equal(new URL(installURL('ada/ada', 'a: b\n#&?')).searchParams.get('value'), 'a: b\n#&?');
});
