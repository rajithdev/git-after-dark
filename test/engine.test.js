import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync, deflateSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import { City } from '../src/city.js';
import { Surface, rgb, toHex } from '../src/pixels.js';
import { demo, lastDay } from '../src/history.js';
import { milestoneIds } from '../src/insights.js';
import { themeList, themeId } from '../src/themes.js';
import { encodePNG } from '../src/png.js';
import { GifWriter, buildPalette } from '../src/gif.js';
import { film } from '../src/timelapse.js';
import { renderSVG } from '../src/svg.js';
import { cardSizes, drawCard } from '../src/card.js';

const data = demo(), frame = (options = {}, view = {}) => { const s = new Surface(options.width || 480, options.height || 224); new City(data, { width: 480, height: 224, milestones: milestoneIds(data), ...options }).draw(s, { t: 3, ...view }); return s; };
const same = (a, b) => Buffer.compare(Buffer.from(a.bytes()), Buffer.from(b.bytes())) === 0;
const gallery = new URL('../web/gallery/', import.meta.url), snapshots = readdirSync(gallery).filter(f => f !== 'index.json').map(f => [f, JSON.parse(readFileSync(new URL(f, gallery)))]);

test('the same data, size and moment give the same pixels', () => {
  assert.ok(same(frame(), frame()));
  assert.ok(!same(frame(), frame({ theme: 'winter' })));
  assert.ok(!same(frame(), frame({}, { t: 4.5 })));
});
test('every theme paints a full, opaque frame at every hour', () => {
  for (const { id } of themeList) for (const hour of [0, 7, 12, 19]) assert.ok(frame({ theme: id, hour, width: 300, height: 160 }).px.every(p => p >>> 24 === 255), `${id} at ${hour}`);
  assert.equal(themeId('Midnight Tokyo'), 'midnight-tokyo');
  assert.ok(!themeId('__proto__') && !themeId('constructor') && !themeId('nope'));
});
test('Math.random and the clock never reach the drawing code', () => {
  const files = readdirSync(new URL('../src/', import.meta.url)).filter(f => !['github.js', 'local.js'].includes(f));
  for (const f of files) assert.doesNotMatch(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8').replace(/\/\/.*|\/?\*.*/g, ''), /Math\.random|Date\.now|new Date\(\)/, f);
});
test('real snapshots lay out without overlaps at phone, laptop and wide sizes', () => {
  assert.ok(snapshots.length >= 6);
  for (const [file, d] of snapshots) for (const [width, height] of [[195, 422], [480, 300], [1100, 300]]) {
    const city = new City(d, { width, height, milestones: milestoneIds(d) }), all = [...city.buildings, ...city.marks].sort((a, b) => a.x - b.x);
    assert.ok(all.length >= 1, file);
    all.forEach((b, i) => { assert.ok(b.x >= 0 && b.x + b.w <= city.W, `${file} fits`); if (i) assert.ok(b.x >= all[i - 1].x + all[i - 1].w, `${file} ${width}: ${i} overlaps`); });
    const heights = city.buildings.filter(b => b.h).sort((a, b) => b.area.count - a.area.count).map(b => b.h);
    assert.deepEqual(heights, [...heights].sort((a, b) => b - a), 'more commits, more height');
  }
});
test('rewinding shrinks buildings and hides landmarks that were not earned yet', () => {
  const city = new City(data, { width: 900, height: 260, milestones: milestoneIds(data) });
  assert.ok(city.unlocked('skyscraper'));
  city.setDay(data.rows[0][0]);
  assert.ok(!city.unlocked('skyscraper') && !city.unlocked('clock'));
  assert.ok(city.buildings.every(b => b.h <= city.maxHeight));
  city.setDay(lastDay(data));
  assert.ok(city.unlocked('skyscraper'));
});
test('clicking finds the building under the pointer', () => {
  const city = new City(data, { width: 900, height: 260 }), b = city.buildings.find(b => b.id === 0);
  assert.equal(city.hit(b.x + 3, city.ground - 5).building.id, 0);
  assert.equal(city.hit(b.x + 3, 2), null);
});
test('surfaces clip instead of wrapping', () => {
  const s = new Surface(10, 6), c = rgb('#ff0000');
  s.box(-5, -5, 8, 8, c); s.box(8, 4, 50, 50, c);
  assert.equal([...s.px].filter(Boolean).length, 9 + 4);
  assert.equal(toHex(s.get(0, 0)), '#ff0000');
  assert.equal(s.get(5, 2), 0);
});
test('PNG round-trips every pixel', () => {
  const s = frame({ width: 260, height: 130 }), png = Buffer.from(encodePNG(s, deflateSync));
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  let at = 8, idat = [], head;
  while (at < png.length) { const n = png.readUInt32BE(at), type = png.toString('latin1', at + 4, at + 8), body = png.subarray(at + 8, at + 8 + n); if (type === 'IHDR') head = body; if (type === 'IDAT') idat.push(body); at += n + 12; }
  assert.deepEqual([head.readUInt32BE(0), head.readUInt32BE(4)], [260, 130]);
  const raw = inflateSync(Buffer.concat(idat)), step = raw.length / 130, bytes = s.bytes(), channels = (step - 1) / 260;
  assert.ok([3, 4].includes(channels));
  for (let y = 0; y < 130; y += 7) { assert.equal(raw[y * step], 0); for (let x = 0; x < 260; x += 3) for (let k = 0; k < 3; k++) assert.equal(raw[y * step + 1 + x * channels + k], bytes[(y * 260 + x) * 4 + k]); }
});

/** A small GIF reader, so the writer is checked by something other than itself. */
function readGIF(b) {
  let at = 13 + (b[10] & 128 ? 3 * 2 ** ((b[10] & 7) + 1) : 0);
  const w = b.readUInt16LE(6), h = b.readUInt16LE(8), global = b.subarray(13, at), canvas = new Uint8Array(w * h * 3), frames = [], blocks = () => { const out = []; while (b[at]) { out.push(b.subarray(at + 1, at + 1 + b[at])); at += b[at] + 1; } at++; return Buffer.concat(out); };
  let clear = -1, delay = 0;
  while (b[at] !== 0x3b) {
    if (b[at] === 0x21) { const label = b[at + 1]; at += 2; const body = blocks(); if (label === 0xf9) { clear = body[0] & 1 ? body[3] : -1; delay = body.readUInt16LE(1); } continue; }
    assert.equal(b[at], 0x2c);
    const [x, y, fw, fh] = [1, 3, 5, 7].map(o => b.readUInt16LE(at + o)); at += 10;
    const min = b[at++], bytes = blocks(), end = 1 << min; let size = min + 1, dict, prev = null, bit = 0; const out = [], reset = () => { dict = Array.from({ length: end + 2 }, (_, i) => [i]); size = min + 1; prev = null; }; reset();
    for (;;) { let code = 0; for (let i = 0; i < size; i++, bit++) code |= (bytes[bit >> 3] >> (bit & 7) & 1) << i; if (code === end) { reset(); continue; } if (code === end + 1) break; const entry = code < dict.length ? dict[code] : [...prev, prev[0]]; for (const v of entry) out.push(v); if (prev && dict.length < 4096) dict.push([...prev, entry[0]]); prev = entry; if (dict.length === 1 << size && size < 12) size++; }
    assert.equal(out.length, fw * fh);
    out.forEach((c, i) => { if (c !== clear) canvas.set(global.subarray(c * 3, c * 3 + 3), ((y + (i / fw | 0)) * w + x + i % fw) * 3); });
    frames.push({ delay, pixels: canvas.slice() });
  }
  return { w, h, frames };
}
test('GIF frames decode to what was drawn', () => {
  const movie = film(data, { width: 240, height: 120, fps: 6, seconds: 2, hold: .5 }), copies = Array.from({ length: movie.count }, (_, i) => { const s = new Surface(240, 120); s.blit(movie.draw(i), 0, 0); return s; });
  const gif = new GifWriter(240, 120, buildPalette(copies.slice(0, 3)), { scale: 2 });
  copies.forEach(s => gif.add(s, 100 / 6));
  const file = readGIF(Buffer.from(gif.finish()));
  assert.deepEqual([file.w, file.h, file.frames.length], [480, 240, movie.count]);
  file.frames.forEach((f, n) => {
    const want = copies[n].bytes(); let off = 0;
    for (let y = 0; y < 120; y += 3) for (let x = 0; x < 240; x += 3) for (let k = 0; k < 3; k++) off += Math.abs(f.pixels[(y * 2 * 480 + x * 2) * 3 + k] - want[(y * 240 + x) * 4 + k]);
    assert.ok(off / (40 * 80 * 3) < 6, `frame ${n} is ${(off / 9600).toFixed(1)} off on average`);
    assert.ok(f.delay >= 16 && f.delay <= 17);
  });
});
test('SVG is safe for GitHub: no scripts, links, fonts, images or animation for people who opted out', () => {
  for (const options of [{}, { transparent: true }, { labels: true, theme: 'aurora' }, { theme: 'retro', width: 800, height: 240 }]) {
    const { svg } = renderSVG(data, { milestones: milestoneIds(data), caption: 'x & <y>', ...options });
    assert.match(svg, /^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(svg.replace('http://www.w3.org/2000/svg', ''), /<script|<image|<foreignObject|<use|href|url\((?!#)|https?:|@import|@font-face|\son\w+=|NaN|undefined|Infinity/);
    assert.match(svg, /prefers-reduced-motion/);
    assert.match(svg, /<title/);
    assert.ok(svg.length < 900000, `${svg.length} bytes`);
    const stack = []; for (const [, close, tag, self] of svg.matchAll(/<(\/?)([\w]+)[^>]*?(\/?)>/g)) { if (close) assert.equal(stack.pop(), tag); else if (!self) stack.push(tag); }
    assert.equal(stack.length, 0);
  }
  assert.equal(renderSVG(data).svg, renderSVG(data).svg);
});
test('social cards have the advertised sizes', () => {
  for (const [size, c] of Object.entries(cardSizes)) { const s = drawCard(data, { size, theme: 'sunset' }); assert.deepEqual([s.w, s.h], [c.width, c.height], size); }
});
test('a frame is cheap enough for thirty a second', () => {
  const city = new City(data, { width: 480, height: 300, milestones: milestoneIds(data) }), s = new Surface(480, 300), times = [];
  for (let i = 0; i < 60; i++) { const a = performance.now(); city.draw(s, { t: i / 30 }); times.push(performance.now() - a); }
  const median = times.sort((a, b) => a - b)[30];
  assert.ok(median < 33, `median ${median.toFixed(1)} ms`);
});
