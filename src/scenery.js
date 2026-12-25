import { Surface, rgb, mix, dither } from './pixels.js';
import { random, noise } from './random.js';
import { gradient } from './themes.js';

/** Static sky: gradient plus the small, steady stars. */
export function skyLayer(W, H, horizon, pal) {
  const s = new Surface(W, H), { p, theme, dark } = pal;
  gradient(s, p.slice(0, 5), 0, horizon, undefined, theme.coarse);
  s.box(0, horizon, W, H, p[7]);
  if (dark > .25) {
    const rand = random(1097), count = Math.round(W * horizon * .0024 * dark);
    for (let i = 0; i < count; i++) {
      const x = rand.int(W), y = Math.floor(rand() ** 1.5 * horizon * .62), c = [p[5], p[9], p[10], p[5]][rand.int(4)];
      s.box(x, y, 1, 1, dark < .8 ? pal.snap(mix(s.get(x, y), c, dark)) : c);
    }
  }
  return s;
}

/** Stars that twinkle. Returned as data so each output can animate them its own way. */
export function sparkles(W, horizon) {
  const rand = random(77), out = [];
  for (let i = 0, n = Math.round(W / 46); i < n; i++) out.push({ x: rand.int(W), y: 4 + Math.floor(rand() ** 1.3 * horizon * .55), phase: rand.int(8), big: rand() < .55 });
  return out;
}
export function drawSparkle(s, x, y, big, level, p) {
  if (level < .2) return;
  s.box(x, y, 1, 1, p[10]);
  if (level > .5) { s.box(x - 1, y, 3, 1, p[10]); s.box(x, y - 1, 1, 3, p[10]); }
  if (big && level > .75) s.box(x, y - 2, 1, 5, p[10]);
}

export function drawMoon(s, cx, cy, pal, hour = 0) {
  const { p, theme, dark, snap } = pal, kind = theme.moon;
  const disc = (r, color) => { for (let y = -r; y <= r; y++) { const half = Math.round(Math.sqrt((r + .4) ** 2 - y * y)); s.box(cx - half, cy + y, half * 2 + 1, 1, color); } };
  const halo = (radius, color, power) => {
    for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
      const d = Math.sqrt(x * x + y * y) / radius;
      if (d >= 1) continue;
      const v = (1 - d) * power * 4, whole = Math.floor(v), k = (whole + (v - whole > dither(cx + x, cy + y) ? 1 : 0)) / 4;
      if (k) s.tint(cx + x, cy + y, 1, 1, color, k * .4);
    }
  };
  if (kind === 'sun' || dark < .3) {
    const r = kind === 'sun' ? 31 : 15, color = snap(kind === 'sun' ? rgb('#ffe3a0') : rgb('#fff6d8'));
    halo(Math.round(r * 2.1), p[10], .8);
    disc(r, color);
    if (kind === 'sun') for (let i = 0; i < 6; i++) for (let y = 0; y < 1 + (i >> 1); y++) {
      const yy = 5 + i * 5 + y - (i >> 1), half = Math.round(Math.sqrt(Math.max(0, (r + .4) ** 2 - yy * yy)));
      s.box(cx - half, cy + yy, half * 2 + 1, 1, snap(mix(p[2], p[3], i / 6)));
    }
    return;
  }
  if (kind === 'none') return;
  const r = kind === 'full' ? 17 : kind === 'small' ? 9 : 15;
  if (!theme.coarse) halo(52, p[9], .9 * dark);
  if (kind === 'crescent') {
    for (let y = -15; y <= 15; y++) {
      const out = Math.round(Math.sqrt(15.6 ** 2 - y * y)), gap = Math.abs(y + 6) < 14 ? Math.round(Math.sqrt(14 ** 2 - (y + 6) ** 2)) : 0;
      s.box(cx - out, cy + y, Math.min(out, 7 - gap) + out, 1, p[10]);
      if (gap) s.box(cx + 7 + gap, cy + y, out - 7 - gap, 1, p[10]);
    }
    return;
  }
  disc(r, p[10]);
  const crater = snap(mix(p[10], p[5], .28));
  for (const [x, y, w, h] of [[-8, -6, 6, 4], [-9, -5, 8, 2], [3, 2, 7, 5], [2, 3, 9, 3], [-5, 7, 5, 3], [5, -9, 4, 3], [-1, -2, 2, 2]]) if (Math.hypot(Math.abs(x) + w / 2, Math.abs(y) + h / 2) < r) s.box(cx + x, cy + y, w, h, crater);
}

/** Horizontal banks of backlit clouds. Each has its own surface so it can drift. */
export function clouds(W, horizon, pal) {
  const amount = pal.theme.clouds ?? 1, rand = random(2203), list = [], { p, snap } = pal, day = pal.light;
  const body = snap(day > .5 ? mix(p[4], rgb('#ffffff'), .5) : mix(p[1], p[2], .72)), deep = snap(day > .5 ? mix(p[3], p[4], .4) : mix(p[1], p[2], .5)), rim = snap(day > .5 ? rgb('#ffffff') : mix(p[2], p[3], .75));
  for (let i = 0, n = Math.round(W / 58 * amount); i < n; i++) {
    const w = 42 + rand.int(110), far = i % 2, s = new Surface(w + 44, 40), top = rand.int(12) + 7, c = far ? deep : body;
    for (let k = 0; k < 11; k++) { const x = rand.int(w - 12), h = Math.floor((1 - Math.abs(x / w - .52)) * (rand.int(top) + 4)) + 2; s.box(20 + x, 28 - h, 12 + rand.int(21), h, c); }
    s.box(20, 28, w, 3, c); s.box(10, 31, w + 12, 1, rim);
    for (let k = 0; k < 7; k++) s.box(20 + rand.int(w), 33 + rand.int(6), rand.int(18) + 5, 1, k % 3 ? rim : c);
    list.push({ surface: s, x: Math.round(i * W / n + rand.int(40)), y: Math.round(horizon * (.4 + rand() * .27)) - 28, speed: far ? .35 : .8, far });
  }
  return list.sort((a, b) => b.far - a.far);
}

/** The theme's signature on the horizon. */
export function backdropLayer(W, H, ground, pal) {
  const s = new Surface(W, H), { p, theme, snap, lamp } = pal, rand = random(5150);
  const ridge = (seed, base, amp, rough, color, cap) => {
    const r = random(seed), peaks = Array.from({ length: Math.ceil(W / 70) + 2 }, (_, i) => [i * 70 + r.int(40) - 40, base - amp * (.45 + r() * .55), 46 + r.int(38)]);
    for (let x = 0; x < W; x++) {
      let y = base;
      for (const [px, py, half] of peaks) { const d = Math.abs(x - px) / half; if (d < 1) y = Math.min(y, py + (base - py) * d + noise(x >> 1, seed) * rough); }
      y = Math.round(y);
      s.box(x, y, 1, ground - y, color);
      if (cap) { const depth = Math.max(0, (base - y) / amp * 16 - 4 + noise(x, seed, 3) * 7); s.box(x, y, 1, Math.round(depth), cap); }
    }
  };
  if (theme.backdrop === 'tokyo') {
    const cx = Math.round(W * .2), peak = ground - 104, fuji = snap(mix(p[2], p[4], .22)), snow = snap(mix(p[10], p[3], .35));
    for (let y = 0; y < 90; y++) {
      const half = Math.round(7 + y * 1.15 + y * y * .012);
      s.box(cx - half, peak + y, half * 2, 1, fuji);
      if (y < 24) for (let x = -half; x < half; x++) if (y < 11 + noise(x + 500 >> 2, 9) * 14) s.box(cx + x, peak + y, 1, 1, snow);
    }
    // Lattice tower, red and white like the real one.
    const tx = Math.round(W * .8), red = snap(rgb(lamp ? '#ff6a4d' : '#d8553f')), shade = snap(rgb(lamp ? '#b23a4a' : '#a84438')), white = snap(rgb('#ffe9d2')), foot = ground - 16, tall = 128;
    for (let y = 0; y < tall; y++) {
      const k = y / tall, half = Math.round(1 + 21 * k ** 2.3), yy = foot - tall + y, c = Math.floor(y / 14) % 3 === 1 ? white : red;
      if (k < .24) { s.box(tx, yy, 1, 1, c); continue; }
      s.box(tx - half - 1, yy, 2, 1, c); s.box(tx + half, yy, 2, 1, shade);
      const z = y % 8, d = Math.round(half * 2 * z / 8);
      s.box(tx - half + d, yy, 1, 1, shade); s.box(tx + half - d, yy, 1, 1, c);
      if (z === 0) s.box(tx - half, yy, half * 2, 1, shade);
    }
    for (const [k, w, h] of [[.44, 17, 5], [.27, 9, 3]]) { const y = foot - Math.round(tall * (1 - k)); s.box(tx - (w >> 1), y, w, h, shade); s.box(tx - (w >> 1), y + 1, w, 1, white); }
  } else if (theme.backdrop === 'mega') {
    const wall = snap(mix(p[0], p[1], .8)), line = snap(mix(p[2], p[5], .4));
    for (let x = -10; x < W;) {
      const w = 34 + rand.int(46), y = ground - 82 - rand.int(48);
      if (rand() < .62) {
        s.box(x, y, w, ground - y, wall); s.box(x, y, 1, ground - y, line); s.box(x + 6, y - 9, w - 14, 9, wall); s.box(x + (w >> 1), y - 24, 1, 16, line);
        for (let k = 0; k < w * 1.4; k++) s.box(x + 2 + rand.int(w - 4), y + 3 + rand.int(70), 2 + rand.int(3), 1, rand.int(5) ? line : p[9]);
      }
      x += w + rand.int(26);
    }
  } else if (theme.backdrop === 'pines') {
    ridge(31, ground - 30, 72, 4, snap(mix(p[2], p[1], .45)));
    ridge(77, ground - 24, 46, 3, snap(mix(p[1], p[7], .55)));
  } else if (theme.backdrop === 'peaks') {
    ridge(12, ground - 32, 96, 4, snap(mix(p[2], p[3], .3)), snap(mix(p[10], p[3], .2)));
    ridge(63, ground - 26, 60, 4, snap(mix(p[2], p[5], .5)), snap(mix(p[10], p[5], .22)));
  }
  return s;
}

/** Three depths of anonymous city. Straight from the original renderer, stretched to any width. */
export function farLayer(depth, W, H, ground, pal) {
  const s = new Surface(W, H), { p, theme, lamp, snap } = pal, rand = random(301 + depth * 97), base = ground - 4 + depth * 2;
  const color = p[5 + depth], rim = depth ? p[4 + depth] : snap(mix(p[5], p[4], .35)), dim = snap(mix(color, depth === 2 ? p[8] : p[6 + depth], .8));
  for (let x = -5; x < W;) {
    const w = 6 + rand.int(17), y = base - 22 - rand.int(38 - depth * 5) - rand.int(13);
    s.box(x, y, w, ground - y, color);
    if (rand.int(2)) s.box(x + 2, y - 4, w - 5, 4, color);
    if (rand.int(4) === 1) { s.box(x + 4, y - 15, 1, 15, color); if (lamp) s.box(x + 4, y - 15, 1, 1, p[9]); }
    s.box(x, y, 1, ground - y, rim);
    if (theme.snow) s.box(x, y - 1, w, 1, snap(mix(p[10], color, .25)));
    for (let j = 0; j < w * 1.6; j++) { const xx = x + 1 + rand.int(Math.max(1, w - 2)), yy = y + 2 + rand.int(base - y), on = !rand.int(5); s.box(xx, yy, Math.min(1 + rand.int(2), x + w - xx), 1, on && lamp ? p[9] : dim); }
    x += w + rand.int(4);
  }
  if (theme.backdrop === 'pines' && depth === 2) for (let x = 0; x < W; x += 5 + rand.int(8)) pine(s, x, ground, 12 + rand.int(15), p[8]);
  return s;
}
function pine(s, x, base, h, color) {
  for (let y = 0; y < h; y++) { const half = Math.round((y % 6 + y * .28) * .62); s.box(x - half, base - h + y, half * 2 + 1, 1, color); }
}

/** Low rooftops that hide the feet of the towers. */
export function nearLayer(W, H, ground, pal) {
  const s = new Surface(W, H), { p, theme, lamp, tone, snap } = pal, rand = random(842), ink = tone(mix(p[8], rgb('#060720'), .5));
  for (let x = -3; x < W;) {
    const w = 9 + rand.int(24), h = 7 + rand.int(19), y = ground - h, roof = rand.int(5);
    s.box(x, y, w, h, ink); s.box(x, y, w, 1, p[6]);
    if (roof < 2) s.box(x + 3, y - 3, 5, 3, ink);
    else if (roof === 2 && w > 14) { s.box(x + 4, y - 7, 1, 7, ink); s.box(x + 2, y - 6, 5, 1, ink); s.box(x + 3, y - 4, 3, 1, ink); }
    else if (roof === 3) for (let i = 0; i < 4; i++) s.box(x + i * 2, y - 1 - i, Math.max(1, w - i * 4), 1, ink);
    if (theme.snow) s.box(x, y - (roof === 3 ? 0 : 1), w, 1, p[10]);
    for (let i = 0; i < w * .55; i++) s.box(x + 1 + rand.int(Math.max(1, w - 3)), y + 3 + rand.int(Math.max(1, h - 4)), 1 + rand.int(2), 1, rand.int(4) || !lamp ? p[7] : rand.int(3) ? p[9] : p[4]);
    x += w + rand.int(8);
  }
  return s;
}

/** Elevated railway, road, lamps and quay. `y` is the waterline. */
export function streetLayer(W, H, y, pal) {
  const s = new Surface(W, H), { p, tone, lamp, theme, snap } = pal, rand = random(99), ink = tone(mix(p[8], rgb('#060720'), .5));
  const road = snap(mix(ink, p[7], .22));
  s.box(0, y - 11, W, 8, road); s.box(0, y - 11, W, 1, p[7]);
  for (let x = 2; x < W; x += 9) s.box(x, y - 7, 4, 1, snap(mix(road, p[5], .5)));
  s.box(0, y - 3, W, 3, ink); s.box(0, y - 3, W, 1, theme.snow ? p[10] : p[6]);
  for (let i = 0; i < W * .1; i++) s.box(rand.int(W), y - 2 + rand.int(2), rand.int(3) + 1, 1, p[7]);
  for (let x = 10; x < W; x += 40) { s.box(x, y - 17, 4, 8, ink); s.box(x, y - 17, 1, 8, p[7]); }
  s.box(0, y - 20, W, 4, ink); s.box(0, y - 20, W, 1, p[5]); s.box(0, y - 17, W, 1, p[7]);
  for (let x = 28; x < W; x += 40) {
    s.box(x, y - 15, 1, 12, ink); s.box(x - 3, y - 15, 7, 1, ink);
    s.box(x - 3, y - 14, 2, 1, lamp ? p[4] : p[6]); s.box(x + 2, y - 14, 2, 1, lamp ? p[4] : p[6]);
  }
  return s;
}

/** Calm water before any reflection. */
export function waterLayer(W, H, y, pal) {
  const s = new Surface(W, H), { p, theme, snap, light } = pal, deep = light > .5 ? mix(p[8], p[1], .55) : mix(p[8], rgb('#070a20'), .5);
  const stops = [p[7], mix(p[7], deep, .45), deep, deep, deep].map(c => light > .5 ? mix(c, p[1], .4) : c).map(snap), rand = random(6);
  gradient(s, stops, y, H, [0, .3, .6, .9, 1], theme.coarse);
  s.box(0, y, W, 1, p[6]);
  for (let i = 0, n = W * (H - y) / 130; i < n; i++) s.box(rand.int(W), y + 1 + rand.int(H - y), 3 + rand.int(20), 1, rand.int(2) ? p[8] : snap(mix(p[8], p[7], .6)));
  return s;
}

/** Cyberpunk billboards. They glitch, as tradition demands. */
export function drawHolograms(s, W, ground, t, pal, dx, dy, text) {
  const { p, snap } = pal, screens = [[.17, 40, 21, p[9]], [.86, 34, 22, snap(rgb('#ff4fb0'))]];
  screens.forEach(([at, w, h, color], i) => {
    const x = Math.round(W * at) + dx, y = ground - 118 + i * 16 + dy, glitch = noise(Math.floor(t * 7), i) < .08 ? 3 : 0;
    s.tint(x, y, w, h, color, .16);
    s.box(x, y, w, 1, color); s.box(x, y + h - 1, w, 1, color);
    const word = [['</>', 'git', '{ }'], ['push', 'fork', 'ship']][i][Math.floor(t / 4 + i) % 3];
    text(s, word, x + Math.round((w - word.length * 6) / 2) + glitch, y + 7, color);
    s.tint(x, y + Math.floor(t * 9 % h), w, 1, p[10], .3);
    for (let k = 0; k < 14; k++) s.tint(x + w / 2 - k * .7, y + h + k, k * 1.4 + 1, 1, color, .1);
  });
}
