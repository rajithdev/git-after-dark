import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockGitHub, pixels, settled, watch } from './api.mjs';

let api, problems;
test.beforeEach(async ({ page }) => { api = await mockGitHub(page); problems = watch(page, [/Failed to load resource|Cross-Origin Request Blocked.*api\.github\.com/]); });
test.afterEach(() => { expect(problems).toEqual([]); });
const search = async (page, text) => { await page.fill('#target', text); await page.click('#go'); };

test('front page draws a living city from a snapshot, without asking GitHub', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('#headline')).toHaveText('What does your codebase look like at night?');
  await expect(page.locator('#frozen')).toContainText('react/react');
  await expect(page.locator('#tries button')).toHaveCount(4);
  await page.waitForTimeout(1800);
  const one = await pixels(page); await page.waitForTimeout(700); const two = await pixels(page);
  expect(one.colors).toBeGreaterThan(25); expect(two.hash).not.toBe(one.hash);
  expect(api.calls).toEqual([]);
});
test('a pasted link becomes a city with an address that can be shared', async ({ page }) => {
  await page.goto(''); await search(page, 'https://github.com/ada/engine'); await settled(page);
  await expect(page.locator('#name')).toHaveText('ada/engine');
  await expect(page.locator('#facts')).toContainText('80 commits');
  await expect(page).toHaveURL(/\?c=ada\/engine$/);
  await expect(page.locator('#list tr')).toHaveCount(4);
  await expect(page.locator('#list')).toContainText('<img src=x onerror=alert(1)>');
  await expect(page.locator('main img:not(#preview img)')).toHaveCount(0);
  await expect(page.locator('#clock .days')).toHaveAttribute('role', 'img');
  await expect(page.locator('#clock .days')).toHaveAttribute('aria-label', /^Commits by weekday\. The peak is /);
  await expect(page.locator('#clock .days span')).toHaveCount(7);
  await expect(page.locator('#clock .day-axis span')).toHaveText(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  await page.goBack(); await expect(page.locator('body')).toHaveClass('home');
  await page.goForward(); await settled(page); await expect(page.locator('#name')).toHaveText('ada/engine');
});
test('repeat visits come from this browser, and "fetch the latest" goes back to GitHub', async ({ page }) => {
  await page.goto('?c=ada/engine'); await settled(page); const first = api.calls.length;
  await page.reload(); await settled(page); expect(api.calls.length).toBe(first);
  await page.goto('?c=vuejs/core'); await settled(page); expect(api.calls.length).toBe(first);
  await expect(page.locator('#notes')).toContainText('Snapshot taken');
  await page.click('#fresh'); await expect.poll(() => api.calls.length).toBeGreaterThan(first); await settled(page);
});
test('folders and contributors are two views of one repository', async ({ page }) => {
  await page.goto('?c=ada/engine'); await settled(page);
  await page.locator('[data-by=folders]').click(); await expect(page).toHaveURL(/by=folders/); await settled(page);
  await expect(page.locator('#list')).toContainText('src/'); await expect(page.locator('#group')).toHaveText('Folder');
});
test('a username becomes a city of repositories', async ({ page }) => {
  await page.goto(''); await search(page, '@ada'); await settled(page);
  await expect(page.locator('#name')).toHaveText('ada'); await expect(page.locator('#list')).toContainText('engine'); await expect(page.locator('#modes')).toBeHidden();
});
test('mistakes and missing repositories get plain answers and keep the old city', async ({ page }) => {
  await page.goto('?c=ada/engine'); await settled(page);
  for (const [text, answer] of [['https://gitlab.com/a/b', 'Only github.com'], ['a/b/c', 'Use owner/repo'], ['', 'Paste a GitHub link']]) { await search(page, text); await expect(page.locator('#problem')).toContainText(answer); }
  for (const [mode, answer] of [['missing', 'There is no public repository called no/pe'], ['empty', 'no commits yet'], ['offline', 'Could not reach GitHub']]) {
    api.mode = mode; await search(page, 'no/pe'); await expect(page.locator('#problem')).toContainText(answer);
    await expect(page.locator('#name')).toHaveText('ada/engine'); await expect(page.locator('#plate')).toBeVisible(); await expect(page).toHaveURL(/c=ada\/engine/);
  }
});
test('a broken address still shows a working page', async ({ page }) => {
  await page.goto('?c=%3Cscript%3E&theme=constructor&time=99&weather=lava&by=x'); await expect(page.locator('#problem')).toContainText('not a valid GitHub username'); await expect(page.locator('#theme')).toHaveValue('midnight-tokyo'); await expect(page.locator('body')).toHaveClass('home');
});
test('loading can be cancelled', async ({ page }) => {
  await page.goto('?c=ada/engine'); await settled(page); api.mode = 'slow'; await search(page, 'big/one');
  await expect(page.locator('#work')).toBeVisible(); await expect(page.locator('#step')).not.toBeEmpty(); await page.click('#cancel');
  await expect(page.locator('#work')).toBeHidden(); await expect(page.locator('#name')).toHaveText('ada/engine'); await expect(page.locator('#problem')).toBeEmpty();
});
test('the rate limit explains itself, and a token stays in memory only', async ({ page }) => {
  api.mode = 'limit'; await page.goto(''); await search(page, 'ada/engine');
  await expect(page.locator('#limit')).toBeVisible(); await expect(page.locator('#limitText')).toContainText(/returns in about (29|30) minutes/);
  const secret = 'test_' + 'x'.repeat(30); await page.fill('#token', secret); await page.locator('#tokenForm button').click(); await settled(page);
  expect(api.calls.at(-1).authorization).toBe('Bearer ' + secret); expect(api.calls.every(c => !c.path.includes(secret))).toBe(true);
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]))).not.toContain(secret);
});
test('history plays, pauses, scrubs and changes speed', async ({ page }) => {
  await page.goto('?c=react/react'); await settled(page); const range = page.locator('#range'), end = await range.inputValue();
  await page.click('#speed'); await expect(page.locator('#speed')).toContainText('2×');
  await page.click('#play'); await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Pause history'); await page.waitForTimeout(900);
  await page.click('#play'); const at = Number(await range.inputValue()); expect(at).toBeGreaterThan(Number(await range.getAttribute('min'))); expect(at).toBeLessThan(Number(end));
  await page.waitForTimeout(300); expect(Number(await range.inputValue())).toBe(at);
  await range.focus(); await page.keyboard.press('Home'); await expect(page.locator('#date')).toContainText('2013');
  await page.keyboard.press('End'); await expect(range).toHaveValue(end);
});
test('buildings answer to the pointer, the table and the keyboard', async ({ page }) => {
  await page.goto('?c=react/react'); await settled(page); await page.waitForTimeout(1700);
  const row = page.locator('#list button').first(), name = await row.textContent(); await row.click();
  await expect(page.locator('#tip')).toContainText(name); await expect(page.locator('#tip')).toContainText('commits'); await expect(page.locator('#list tr').first()).toHaveClass('active');
  await page.keyboard.press('Escape'); await expect(page.locator('#tip')).toBeHidden();
  const box = await page.locator('#city').evaluate(c => { const r = c.parentElement.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * .5 }; });
  await page.locator('#city').focus(); await page.keyboard.press('0'); await page.waitForTimeout(700);
  let hit = false; for (let i = 0; i < 9 && !hit; i++) { await page.mouse.click(box.x - 120 + i * 30, box.y + 110); hit = await page.locator('#tip').isVisible(); } expect(hit).toBe(true);
});
test('looks survive in the address', async ({ page }) => {
  await page.goto('?c=ada/engine'); await settled(page); const before = await pixels(page);
  await page.selectOption('#theme', 'winter'); await page.selectOption('#weather', 'rain'); await page.selectOption('#hour', '12');
  await expect(page).toHaveURL(/theme=winter&time=12&weather=rain/); await page.waitForTimeout(200); expect((await pixels(page)).hash).not.toBe(before.hash);
  await page.reload(); await settled(page); await expect(page.locator('#theme')).toHaveValue('winter'); await expect(page.locator('#hour')).toHaveValue('12');
  await page.selectOption('#hour', 'cycle'); await expect(page).toHaveURL(/time=cycle/); await page.waitForTimeout(400);
});
test('two cities stand side by side on one scale', async ({ page }) => {
  await page.goto('#compare'); await page.fill('#left', 'vuejs/core'); await page.fill('#right', 'vuejs/core'); await page.locator('#versus button').click(); await expect(page.locator('#versusProblem')).toContainText('two different');
  await page.fill('#right', 'sveltejs/svelte'); await page.locator('#versus button').click(); await settled(page);
  await expect(page.locator('#name2')).toHaveText('sveltejs/svelte'); await expect(page.locator('#verdict')).toContainText('share one height scale'); await expect(page).toHaveURL(/c=vuejs\/core&vs=sveltejs\/svelte/);
  expect((await pixels(page, 'city2')).colors).toBeGreaterThan(20);
  await page.reload(); await settled(page); await expect(page.locator('#name2')).toHaveText('sveltejs/svelte');
  await search(page, 'ada/engine'); await expect(page.locator('#name')).toHaveText('ada/engine'); await expect(page.locator('#view2')).toBeHidden();
});
test('the README kit follows the form and its picture renders', async ({ page }) => {
  await page.goto('?c=ada/engine'); await settled(page); await expect(page.locator('#embedTarget')).toHaveValue('ada/engine');
  await page.selectOption('#embedTheme', 'aurora'); await page.selectOption('#embedSize', '800x240'); await page.locator('#embedClear').check();
  await expect(page.locator('#yaml')).toContainText('target: ada/engine\n          theme: aurora\n          output: git-after-dark.svg\n          width: 800\n          height: 240\n          transparent: true');
  await expect(page.locator('#md')).toContainText('[![ada/engine as a pixel-art city](git-after-dark.svg)]'); await expect(page.locator('#install')).toHaveAttribute('href', /^https:\/\/github\.com\/ada\/engine\/new\/HEAD\?filename=\.github\/workflows\/git-after-dark\.yml&value=/);
  await expect.poll(() => page.locator('#preview img').evaluate(i => i.complete && i.naturalWidth)).toBe(2400);
  await page.fill('#embedTarget', 'ada'); await expect(page.locator('#install')).toHaveAttribute('href', /github\.com\/ada\/ada\/new/); await expect(page.locator('#previewNote')).toContainText('The workflow will draw ada');
});
test('pictures and films download as real files', async ({ page, browserName }) => {
  test.setTimeout(90000); await page.goto('?c=ada/engine'); await settled(page); await page.click('#share');
  const save = async (id, name) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click(id)]); expect(d.suggestedFilename()).toMatch(name); return readFileSync(await d.path()); };
  await expect(page.locator('#link')).toHaveValue(/\?c=ada\/engine$/);
  const card = await save('#saveCard', /ada-engine-card\.png/); expect([card.readUInt32BE(16), card.readUInt32BE(20)]).toEqual([1200, 630]);
  await page.selectOption('#cardSize', 'x'); const wide = await save('#saveCard', /card\.png/); expect([wide.readUInt32BE(16), wide.readUInt32BE(20)]).toEqual([1600, 900]);
  expect((await save('#saveSvg', /\.svg$/)).toString()).toMatch(/^<svg /); expect((await save('#savePng', /skyline\.png/)).length).toBeGreaterThan(5000); expect((await save('#saveClear', /transparent\.png/)).length).toBeGreaterThan(3000);
  const gif = await save('#saveGif', /\.gif$/); expect(gif.toString('latin1', 0, 6)).toBe('GIF89a'); expect(gif.readUInt16LE(6)).toBe(960); expect(gif.length).toBeLessThan(8e6);
  if (await page.locator('#saveVideo').isVisible() && browserName !== 'webkit') { const film = await save('#saveVideo', /\.(mp4|webm)$/); expect(film.length).toBeGreaterThan(50000); await expect(page.locator('#saving')).toContainText('Done'); }
});
test('a local history file stays on this device', async ({ page }) => {
  const log = ['@' + 86400 * 20000 + ' ' + 86400 * 20000 + ' +0100 Ada', '\n3\t1\tsrc/secret.js', '@' + 86400 * 19990 + ' ' + 86400 * 19990 + ' +0100 Ada', '\n3\t1\tlib/b.py', ''].join('\0');
  await page.goto(''); await page.locator('#load').click(); await page.fill('#repo', 'my-secret'); await page.setInputFiles('#file', { name: 'x.log', mimeType: 'text/plain', buffer: Buffer.from('nonsense') });
  await expect(page.locator('#importError')).toContainText('Unexpected format');
  await page.setInputFiles('#file', { name: 'x.log', mimeType: 'text/plain', buffer: Buffer.from(log) });
  await expect(page.locator('#name')).toHaveText('my-secret'); await expect(page.locator('#timeline')).toBeVisible(); expect(api.calls).toEqual([]);
  expect(await page.evaluate(() => location.href + JSON.stringify({ ...localStorage }))).not.toContain('secret');
  await page.click('#share'); await expect(page.locator('#linkRow')).toBeHidden();
});
test('explore opens ready-made cities', async ({ page }) => {
  await page.goto('#explore'); const cards = page.locator('#gallery button'); await expect.poll(() => cards.count()).toBeGreaterThan(5);
  await cards.nth(2).scrollIntoViewIfNeeded(); await expect.poll(() => cards.nth(2).locator('canvas').evaluate(c => c.getContext('2d').getImageData(150, 20, 1, 1).data[3])).toBe(255);
  const name = await cards.nth(2).locator('b').textContent(); await cards.nth(2).click(); await settled(page); await expect(page.locator('#name')).toHaveText(name); expect(api.calls).toEqual([]);
});
test('reduced motion holds still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('?c=react/react'); await settled(page); await page.waitForTimeout(400);
  const one = await pixels(page); await page.waitForTimeout(700); expect((await pixels(page)).hash).toBe(one.hash);
});
test('secrets', async ({ page }) => {
  await page.goto('?c=ada/engine'); await settled(page); await page.waitForTimeout(1600); await page.locator('#labels').focus(); await page.keyboard.type('ship'); await expect(page.locator('#toast')).toHaveText('Shipped.');
  for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) await page.keyboard.press(k);
  await expect(page.locator('#toast')).toContainText('Something is moving');
});
