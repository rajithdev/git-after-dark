import { Surface, rgb, mix } from './pixels.js';
import { noise } from './random.js';

// Landmarks are earned. `need` reads real totals only; anything unknown stays locked.
export const landmarks = [
  { id: 'clock', name: 'Clock Tower', rule: '100 commits', width: 21, need: s => s.commits >= 100, goal: 100 },
  { id: 'station', name: 'Railway Station', rule: '500 commits', width: 72, need: s => s.commits >= 500, goal: 500 },
  { id: 'skyscraper', name: 'Kilo Tower', rule: '1,000 commits', width: 27, need: s => s.commits >= 1000, goal: 1000 },
  { id: 'airport', name: 'Airport', rule: '5,000 commits', width: 78, need: s => s.commits >= 5000, goal: 5000 },
  { id: 'space', name: 'Space Station', rule: '10,000 commits', width: 0, need: s => s.commits >= 10000, goal: 10000 },
  { id: 'lighthouse', name: 'Lighthouse', rule: 'A 14-day commit streak', width: 17, need: s => s.streak >= 14 },
  { id: 'wheel', name: 'Ferris Wheel', rule: '10 contributors', width: 50, need: s => s.people >= 10 },
  { id: 'fireworks', name: 'Fireworks', rule: 'The week of a repository anniversary', width: 0, need: s => s.anniversary > 0 }
];
export const landmarkById = Object.fromEntries(landmarks.map(l => [l.id, l]));

/** Static sprite for a landmark that stands on the ground. Origin is bottom-left. */
export function landmarkSprite(id, pal, tall) {
  const { p, tone, lamp, snap } = pal, ink = tone(mix(p[8], rgb('#04051a'), .5)), stone = tone(rgb('#8d7bb8')), shade = tone(rgb('#4b3f7c')), pale = tone(rgb('#d9c9f2'));
  const gold = lamp ? snap(rgb('#ffd98a')) : tone(rgb('#e8c98a')), warm = lamp ? snap(rgb('#ffb469')) : tone(rgb('#8a7aa0')), red = snap(rgb('#ff577d')), snow = pal.theme.snow ? p[10] : 0;
  const make = (w, h, draw) => { const s = new Surface(w, h); draw(s, (x, y, ww, hh, c) => s.box(x, y, ww, hh, c)); return s; };
  if (id === 'clock') return make(21, 88, (s, box) => {
    box(3, 30, 15, 58, shade); box(3, 30, 9, 58, stone); box(3, 30, 1, 58, pale); box(1, 26, 19, 4, stone); box(1, 26, 19, 1, pale); box(1, 48, 19, 3, shade); box(1, 48, 19, 1, pale);
    for (let i = 0; i < 9; i++) box(2 + i, 25 - i * 2, 17 - i * 2, 2, i % 2 ? shade : tone(rgb('#6a58a8')));
    box(10, 2, 1, 7, gold); box(9, 4, 3, 1, gold);
    for (let y = -6; y <= 6; y++) { const h = Math.round(Math.sqrt(42 - y * y)); box(10 - h, 39 + y, h * 2 + 1, 1, y === -6 || y === 6 ? gold : lamp ? p[10] : pale); }
    for (let y = 56; y < 84; y += 7) { box(6, y, 2, 4, gold); box(13, y, 2, 4, warm); }
    box(8, 82, 5, 6, ink); if (snow) { box(1, 25, 19, 1, snow); box(1, 47, 19, 1, snow); }
  });
  if (id === 'station') return make(72, 42, (s, box) => {
    box(0, 22, 72, 20, shade); box(0, 22, 72, 1, pale); box(0, 23, 72, 2, stone);
    for (let y = 0; y < 17; y++) { const h = Math.round(18 * Math.sqrt(1 - (y / 17) ** 2)); box(36 - h, 22 - y, h * 2, 1, y > 14 ? pale : y % 5 === 0 ? stone : warm); }
    for (let x = 22; x < 52; x += 6) box(x, 7, 1, 15, shade);
    box(17, 22, 38, 20, stone); box(17, 22, 38, 1, pale); box(21, 27, 30, 15, ink);
    for (let x = 22; x < 50; x += 6) box(x, 28, 5, 14, x % 4 ? gold : warm);
    for (const x0 of [3, 58]) for (let i = 0; i < 2; i++) { box(x0 + i * 6, 28, 4, 8, gold); box(x0 + i * 6, 28, 4, 1, pale); }
    box(35, 0, 2, 6, red); if (snow) { box(0, 21, 18, 1, snow); box(54, 21, 18, 1, snow); }
  });
  if (id === 'skyscraper') { const h = Math.max(96, tall); return make(27, h, (s, box) => {
    for (let y = 34; y < h; y++) { const half = 5 + Math.min(8, Math.floor((y - 34) / (h - 34) * 9)); box(13 - half, y, half * 2, 1, ink); box(13 - half, y, 1, 1, gold); box(13 + half - 1, y, 1, 1, warm); box(13 + (half >> 1), y, half >> 1, 1, shade); }
    for (let y = 40; y < h - 3; y += 4) { const half = 4 + Math.min(8, Math.floor((y - 34) / (h - 34) * 9)); for (let x = 14 - half; x < 12 + half; x += 3) if (noise(x, y, 4) < .62) box(x, y, 2, 2, noise(y, x, 8) < .6 ? gold : warm); }
    for (let i = 0; i < 4; i++) box(9 + i, 33 - i * 3, 8 - i * 2, 3, i % 2 ? gold : warm);
    box(12, 4, 2, 19, gold); box(12, 0, 1, 5, pale); box(11, 12, 4, 1, pale);
  }); }
  if (id === 'airport') return make(78, 60, (s, box) => {
    box(0, 44, 78, 16, shade); box(0, 44, 78, 1, pale); for (let x = 3; x < 74; x += 5) box(x, 48, 4, 5, x % 3 ? gold : warm); box(0, 57, 78, 3, ink);
    for (let i = 0; i < 5; i++) box(24 + i * 11, 41 - (i % 2), 11, 3, i % 2 ? stone : shade);
    box(8, 20, 5, 25, stone); box(8, 20, 1, 25, pale); box(3, 9, 15, 3, stone); box(2, 12, 17, 5, ink); box(3, 13, 15, 3, lamp ? snap(rgb('#83f1d4')) : pale); box(4, 17, 13, 3, shade); box(10, 0, 1, 9, stone); box(9, 0, 3, 2, red);
    if (snow) box(0, 43, 78, 1, snow);
  });
  if (id === 'lighthouse') return make(17, 66, (s, box) => {
    for (let y = 16; y < 60; y++) { const half = 3 + Math.floor((y - 16) / 15); box(8 - half, y, half * 2 + 1, 1, Math.floor((y - 16) / 8) % 2 ? tone(rgb('#e8607a')) : pale); box(8 + half - 1, y, 2, 1, shade); }
    box(3, 14, 11, 2, ink); box(5, 7, 7, 7, lamp ? p[10] : pale); box(5, 7, 1, 7, ink); box(11, 7, 1, 7, ink); box(4, 5, 9, 2, red); box(6, 3, 5, 2, red); box(8, 0, 1, 3, stone); box(0, 60, 17, 6, ink);
  });
  if (id === 'wheel') return make(50, 62, (s, box) => {
    for (let i = 0; i < 34; i++) { box(24 - Math.round(i * .42), 27 + i, 2, 1, stone); box(25 + Math.round(i * .42), 27 + i, 2, 1, shade); }
    box(4, 59, 42, 3, ink); box(4, 59, 42, 1, stone);
  });
  return new Surface(1, 1);
}

/** Moving parts, drawn over the sprite every frame. `x`, `y` is the ground position of its left edge. */
export function landmarkMotion(s, id, x, y, t, pal, clock) {
  const { p, snap, lamp } = pal;
  if (id === 'clock') {
    const cx = x + 10, cy = y - 49, hand = (turn, len) => { for (let i = 1; i <= len; i++) s.box(cx + Math.round(Math.sin(turn) * i), cy - Math.round(Math.cos(turn) * i), 1, 1, p[8]); };
    hand((clock % 12) / 6 * Math.PI, 3); hand(clock % 1 * 2 * Math.PI, 5);
  } else if (id === 'wheel') {
    const cx = x + 25, cy = y - 35, r = 22, colors = ['#ff82b7', '#60deff', '#ffb469', '#83f1d4', '#e686ff', '#ffe091'].map(c => snap(rgb(c)));
    for (let a = 0; a < 72; a++) s.box(cx + Math.round(Math.cos(a * Math.PI / 36) * r), cy + Math.round(Math.sin(a * Math.PI / 36) * r), 1, 1, a % 3 ? p[5] : p[9]);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + t * .12, dx = Math.cos(a), dy = Math.sin(a); if (i % 2 === 0) for (let k = 3; k < r; k += 2) s.box(cx + Math.round(dx * k), cy + Math.round(dy * k), 1, 1, p[5]); s.box(cx + Math.round(dx * r) - 1, cy + Math.round(dy * r), 4, 3, colors[i % 6]); }
    s.box(cx - 1, cy - 1, 3, 3, p[10]);
  } else if (id === 'lighthouse' && lamp) {
    const sweep = Math.cos(t * .7), dir = sweep > 0 ? 1 : -1, len = Math.round(Math.abs(sweep) * 74), cx = x + 8, cy = y - 56;
    for (let i = 6; i < len; i++) { const half = Math.floor(i * .13); s.tint(cx + dir * i, cy - half, 1, half * 2 + 1, p[10], .3 * (1 - i / 80)); }
  } else if (id === 'skyscraper' && t % 2 < 1) s.box(x + 11, y - s.kilo, 3, 1, snap(rgb('#ff577d')));
  else if (id === 'airport') s.box(x + 10 + Math.round(Math.cos(t * 1.5) * 4), y - 61, 1 + Math.abs(Math.round(Math.sin(t * 1.5) * 4)), 2, p[10]);
}

export function drawSpaceStation(s, x, y, t, pal) {
  const { p, snap } = pal, metal = snap(rgb('#c9c6e6')), dim = snap(rgb('#6f6a9c')), panel = snap(rgb('#4f7ce0'));
  s.box(x - 15, y, 31, 1, dim); s.box(x - 4, y - 2, 9, 5, metal); s.box(x - 4, y + 2, 9, 1, dim); s.box(x - 1, y - 5, 3, 3, metal); s.box(x - 1, y + 3, 3, 3, dim);
  for (const side of [-15, 9]) for (const dy of [-5, 2]) { s.box(x + side, y + dy, 7, 4, panel); s.box(x + side + 3, y + dy, 1, 4, dim); s.box(x + side, y + dy, 7, 1, snap(rgb('#9ab8ff'))); }
  s.box(x - 2, y, 1, 1, p[10]); s.box(x + 1, y, 1, 1, p[9]); if (t % 1.6 < .8) s.box(x, y - 6, 1, 1, snap(rgb('#ff577d')));
}

const SPARK = ['#ffd98a', '#ff82b7', '#83f1d4', '#8ae5ff', '#e686ff', '#ff8a6a'];
export function drawFireworks(s, W, horizon, t, pal, x0 = 0) {
  for (let i = 0; i < 5; i++) {
    const period = 3.6 + i * .45, n = Math.floor(t / period + i * .37), age = (t / period + i * .37 - n) * period;
    const x = Math.round(W * (.12 + .76 * noise(n, i, 1))) - x0, y = Math.round(horizon * (.12 + .28 * noise(n, i, 2))), color = pal.snap(rgb(SPARK[Math.floor(noise(n, i, 3) * 6)]));
    if (age < .7) { const k = age / .7; s.box(x, Math.round(horizon + (y - horizon) * (1 - (1 - k) ** 2)), 1, 4, pal.p[10]); continue; }
    const k = (age - .7) / 1.5;
    if (k > 1) continue;
    const r = 27 * (1 - (1 - k) ** 3);
    for (let a = 0; a < 26; a++) for (const ring of [1, .62]) {
      if (k > .55 && noise(a, n, Math.floor(t * 9)) < (k - .5) * 1.9) continue;
      const angle = a * Math.PI / 13 + ring; s.box(Math.round(x + Math.cos(angle) * r * ring), Math.round(y + Math.sin(angle) * r * ring + k * k * 9), 1, 1, k < .25 ? pal.p[10] : color);
    }
  }
}
