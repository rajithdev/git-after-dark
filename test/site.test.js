import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { build } from '../src/build.mjs';
import { demo } from '../src/history.js';

const root = new URL('..', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8'), html = read('web/index.html'), js = readdirSync(new URL('web/js/', root)).map(f => read('web/js/' + f)).join('\n');
const ids = [...html.matchAll(/\sid="([\w-]+)"/g)].map(m => m[1]);

test('ids are unique, and scripts, labels and links only use ids that exist', () => {
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of js.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(ids.includes(id), id);
  for (const [, id] of html.matchAll(/(?:href="#|for="|aria-labelledby="|aria-describedby="|data-copy=")([\w-]+)"/g)) assert.ok(ids.includes(id), id);
});
test('every local file the page asks for exists', () => {
  const css = read('web/style.css');
  for (const [, path] of [...html.matchAll(/(?:href|src)="((?!https?:|#|\.\/")[^"]+)"/g), ...css.matchAll(/url\(([^)#]+)\)/g)]) assert.ok(existsSync(new URL('web/' + path, root)), path);
  const index = JSON.parse(read('web/gallery/index.json'));
  for (const city of index.cities) for (const file of Object.values(city.files)) { const d = JSON.parse(read('web/gallery/' + file)); assert.ok(d.rows.length && !d.private, file); }
});
test('the page runs no inline script, reaches only GitHub, and never builds markup from text', () => {
  const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.match(policy, /default-src 'none'; script-src 'self';/);
  assert.match(policy, /connect-src 'self' https:\/\/api\.github\.com;/);
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/);
  assert.doesNotMatch(html, /\son\w+="/);
});
test('no credentials in anything that ships', () => {
  const all = [html, js, ...readdirSync(new URL('src/', root)).map(f => read('src/' + f))].join('\n');
  assert.doesNotMatch(all, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/);
  assert.doesNotMatch(read('web/js/store.js'), /setItem\([^)]*token/i);
});
test('the offline page is one file that cannot reach the network', () => {
  const page = build(demo());
  assert.match(page, /connect-src 'none'/);
  assert.doesNotMatch(page.replace(/<a [^>]*>/g, ''), /<link|<script[^>]+src=|<img|url\((?!data:|#)/);
  assert.doesNotMatch(page.split('<script type="module">')[1], /^\s*(import|export)\s/m);
});
