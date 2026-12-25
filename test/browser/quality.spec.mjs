import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { build } from '../../src/build.mjs';
import { demo } from '../../src/history.js';
import { milestoneIds } from '../../src/insights.js';
import { renderSVG } from '../../src/svg.js';
import { mockGitHub, pixels, settled, watch } from './api.mjs';

test('no accessibility violations on any screen', async ({ page }) => {
  test.setTimeout(90000); const state = await mockGitHub(page), check = async where => { const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze(); expect(violations.map(v => `${where}: ${v.id} ${v.nodes.map(n => n.target + ' ' + (n.any[0]?.message || '')).slice(0, 3).join(' | ')}`)).toEqual([]); };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(''); await expect(page.locator('#gallery button').first()).toBeVisible(); await check('home');
  await page.goto('?c=ada/engine'); await settled(page); await expect(page.locator('#preview img')).toBeVisible(); await check('city');
  await page.click('#share'); await check('share'); await page.keyboard.press('Escape'); await page.locator('#load').click(); await check('import'); await page.keyboard.press('Escape');
  state.mode = 'limit'; await page.evaluate(() => scrollTo(0, 0)); await page.fill('#target', 'x/y'); await page.click('#go'); await expect(page.locator('#limit')).toBeVisible(); await check('limit');
});
for (const [name, path] of [['home', ''], ['a city', '?c=sindresorhus'], ['two cities', '?c=vuejs/core&vs=sveltejs/svelte']]) test(`nothing spills sideways: ${name}`, async ({ page, isMobile }) => {
  await mockGitHub(page); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(path); if (path) await settled(page); else await expect(page.locator('#gallery button').first()).toBeVisible();
  for (const width of isMobile ? [320, 360, 412] : [320, 600, 820, 1100, 1440, 2200]) {
    await page.setViewportSize({ width, height: 760 }); await page.waitForTimeout(150);
    const wide = await page.evaluate(() => { const w = document.documentElement.clientWidth; return document.documentElement.scrollWidth > w ? [...document.querySelectorAll('main *, header *, .hero *')].filter(e => e.getBoundingClientRect().right > w + 1).slice(0, 4).map(e => e.tagName + '#' + e.id + '.' + e.className) : []; });
    expect(wide, `at ${width}`).toEqual([]);
  }
});
test('drawing stays inside the frame budget', async ({ page }) => {
  await page.goto('?c=react/react'); await settled(page); await page.waitForTimeout(1700);
  const ms = await page.evaluate(async () => { const { City } = await import('./src/city.js'), { Surface } = await import('./src/pixels.js'), d = await (await fetch('gallery/react-react.folders.json')).json(), c = new City(d, { width: 480, height: 262 }), s = new Surface(480, 262), all = []; for (let i = 0; i < 60; i++) { const a = performance.now(); c.draw(s, { t: i / 30 }); all.push(performance.now() - a); } return all.sort((a, b) => a - b)[30]; });
  test.info().annotations.push({ type: 'frame', description: ms.toFixed(1) + ' ms' }); expect(ms).toBeLessThan(33);
});
test('the README picture renders as an image and moves', async ({ page }) => {
  // GitHub serves it through <img> with a policy that allows inline styles only.
  const { svg } = renderSVG(demo(), { milestones: milestoneIds(demo()), caption: 'pixel-forge' });
  await page.route('http://readme.test/**', r => r.request().url().endsWith('.svg') ? r.fulfill({ contentType: 'image/svg+xml', headers: { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" }, body: svg }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0;background:#fff"><img src="city.svg" width="380">' }));
  await page.goto('http://readme.test/'); const img = page.locator('img'); await expect.poll(() => img.evaluate(i => i.naturalWidth)).toBe(1800);
  const one = await img.screenshot(); await page.waitForTimeout(1300); const two = await img.screenshot(); expect(one.length).toBeGreaterThan(5000); expect(one.equals(two)).toBe(false);
});
test('the offline file works from disk and stays silent', async ({ page, browserName }) => {
  const file = join(mkdtempSync(join(tmpdir(), 'gad-')), 'city.html'); writeFileSync(file, build({ ...demo(), theme: 'aurora' }));
  const problems = watch(page), requests = []; page.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) requests.push(r.url()); });
  await page.goto(pathToFileURL(file).href); await expect(page.locator('#name')).toHaveText('pixel-forge'); await expect(page.locator('#theme')).toHaveValue('aurora'); await expect(page.locator('#search')).toBeHidden(); await expect(page.locator('#readme')).toBeHidden();
  await page.waitForTimeout(400); if (browserName !== 'webkit') expect((await pixels(page)).colors).toBeGreaterThan(20);
  await page.click('#play'); await page.waitForTimeout(500); await page.click('#play'); await page.selectOption('#theme', 'retro'); await page.click('#share'); await expect(page.locator('#card')).toBeVisible(); await expect(page.locator('#linkRow')).toBeHidden();
  expect(requests).toEqual([]); expect(problems).toEqual([]);
});
