// Things that only happen if you go looking, plus the cranes that keep you company while a city loads.
import { rgb, mix } from './pixels.js';
import { noise } from './random.js';

export function drawCranes(s, W, ground, t, pal, dx = 0) {
  const { p, snap } = pal, steel = snap(rgb('#ffb469')), dark = snap(rgb('#a85a48')), red = snap(rgb('#ff577d'));
  const n = Math.max(2, Math.round(W / 130));
  for (let i = 0; i < n; i++) {
    const x = Math.round((i + .5) * W / n + (noise(i, 3) - .5) * 40) + dx, h = Math.round(62 + noise(i, 4) * 60), top = ground - h, swing = Math.sin(t * .5 + i * 1.7), reach = Math.round(38 * swing), dir = reach < 0 ? -1 : 1;
    for (let y = 0; y < h; y++) { s.box(x, top + y, 1, 1, steel); s.box(x + 4, top + y, 1, 1, dark); if (y % 5 === 0) s.box(x, top + y, 5, 1, dark); else s.box(x + (y % 10 < 5 ? y % 5 : 4 - y % 5), top + y, 1, 1, dark); }
    s.box(x - 1, top - 5, 7, 5, dark); s.box(x + 1, top - 4, 3, 2, p[10]); s.box(x + 2, top - 13, 1, 8, steel);
    const end = x + 2 + reach; s.box(Math.min(x + 2, end), top - 7, Math.abs(reach) + 1, 2, steel); s.box(x + 2 - dir * 12, top - 7, 12, 2, dark); s.box(x + 2 - dir * 14, top - 6, 5, 4, p[8]);
    const hook = Math.round(18 + 14 * Math.sin(t * .9 + i)), hx = Math.round(x + 2 + reach * .8);
    s.box(hx, top - 5, 1, hook, p[5]); s.box(hx - 4, top - 5 + hook, 9, 5, snap(rgb(['#ac90ff', '#60deff', '#ff82b7'][i % 3]))); s.box(hx - 4, top - 5 + hook, 9, 1, p[10]);
    if (t % 1.4 < .7) s.box(x + 2, top - 14, 1, 1, red);
    // The first few storeys of something.
    const bw = 30, bx = x + 14, levels = 1 + Math.floor((t * .35 + noise(i, 5) * 4) % 5);
    for (let l = 0; l < levels; l++) { const y = ground - 8 - l * 8; s.box(bx, y, bw, 1, p[5]); for (let c = 0; c <= bw; c += 10) s.box(bx + Math.min(c, bw - 1), y, 1, 8, p[5]); if (noise(i, l) < .5) s.box(bx + 12, y + 3, 3, 3, steel); }
  }
}

export function drawUfo(s, x, y, t, ground, pal) {
  const { p, snap } = pal, hull = snap(rgb('#c9c6e6')), dark = snap(rgb('#6f6a9c')), glow = snap(rgb('#83f1d4'));
  if (t > 2 && t < 6) for (let i = 0; i < ground - y; i++) { const half = Math.round(4 + i * .16); s.tint(x - half, y + 5 + i, half * 2, 1, glow, .2 + .1 * Math.sin(i * .5 - t * 8)); }
  s.box(x - 4, y - 5, 9, 4, glow); s.box(x - 3, y - 6, 7, 1, glow); s.box(x - 2, y - 4, 2, 2, p[10]);
  s.box(x - 10, y - 1, 21, 3, hull); s.box(x - 13, y, 27, 2, hull); s.box(x - 8, y + 2, 17, 1, dark); s.box(x - 5, y + 3, 11, 1, dark);
  for (let i = 0; i < 5; i++) s.box(x - 11 + i * 5, y, 2, 1, (Math.floor(t * 6) + i) % 3 ? dark : p[9]);
}

/** Something large wades past behind the skyline. It is only looking. */
export function drawKaiju(s, x, ground, t, pal) {
  const { p, snap, lamp } = pal, skin = snap(mix(p[8], rgb('#04051a'), .4)), rim = snap(mix(p[2], p[9], .4)), step = Math.floor(t * 2) % 2, y = ground - 118 + step;
  const b = (dx, dy, w, h, c = skin) => s.box(x + dx, y + dy, w, h, c);
  b(18, 0, 22, 13); b(36, 4, 11, 6); b(36, 11, 9, 3); b(12, 9, 24, 12); b(6, 19, 32, 20); b(0, 36, 42, 34); b(-6, 62, 52, 40);
  b(-8 + step * 3, 98, 18, 24); b(24 - step * 3, 98, 18, 24); b(36, 42, 14, 5); b(46, 44, 5, 8 - step * 2);
  for (let i = 0; i < 34; i++) b(-8 - i, 84 + Math.round(i * .7), 10, Math.max(3, 18 - Math.round(i * .45)));
  for (const [dx, dy, h] of [[10, 0, 8], [4, 10, 10], [-3, 23, 13], [-9, 40, 15], [-13, 60, 13], [-20, 80, 9]]) for (let i = 0; i < h; i++) b(dx + Math.round(i * .2), dy + i, Math.max(1, Math.round(i * .7)), 1, rim);
  b(18, 0, 22, 1, rim); b(38, 42, 12, 1, rim); b(33, 4, 3, 2, lamp ? snap(rgb('#ff577d')) : p[10]); for (let i = 0; i < 4; i++) b(37 + i * 2, 10, 1, 1, p[10]);
}

export function drawFish(s, x, y, age, pal) {
  const k = age / 1.1, c = pal.snap(rgb('#ffb469')), dy = Math.round(-26 * Math.sin(k * Math.PI)), dx = Math.round(k * 26) - 13;
  if (k > 1) return;
  s.box(x + dx, y + dy, 5, 3, c); s.box(x + dx - 2, y + dy + (k < .5 ? 1 : -1), 2, 3, c); s.box(x + dx + 4, y + dy + 1, 1, 1, pal.p[8]);
  for (const at of [0, 1]) { const a = Math.abs(k - at); if (a < .22) { const r = Math.round(a * 38) + 1, sx = x + (at ? 13 : -13); s.box(sx - r, y, 2, 1, pal.p[10]); s.box(sx + r, y, 2, 1, pal.p[10]); s.box(sx, y - r, 1, 2, pal.p[10]); } }
}
