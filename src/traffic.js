import { rgb, mix } from './pixels.js';
import { noise } from './random.js';

export const TRAIN_LENGTH = 118;
/** Five-car commuter train. `x` is its left edge, `y` the top of the rail. */
export function drawTrain(s, x, y, pal, dir = 1) {
  const { p, lamp, snap } = pal, body = pal.tone(p[6]), rim = p[9], glass = lamp ? p[10] : pal.tone(p[10]), stripe = snap(p[3]);
  for (let c = 0; c < 5; c++) {
    const cx = x + c * 24, front = dir > 0 ? c === 4 : c === 0;
    s.box(cx, y - 8, 22, 7, body); s.box(cx + 1, y - 9, 20, 1, rim); s.box(cx + 1, y - 7, 20, 3, p[8]);
    for (let w = 0; w < 4; w++) s.box(cx + 2 + w * 5, y - 7, 3, 2, (w + c) % 5 === 3 ? stripe : glass);
    s.box(cx, y - 3, 22, 1, stripe); s.box(cx + 3, y - 1, 4, 1, p[8]); s.box(cx + 15, y - 1, 4, 1, p[8]);
    if (c < 4) s.box(cx + 22, y - 4, 2, 1, p[8]);
    if (front) { const nose = dir > 0 ? cx + 22 : cx - 1; s.box(nose, y - 6, 1, 5, body); if (lamp) s.box(nose, y - 4, 1, 2, p[10]); }
  }
  if (lamp) s.tint(dir > 0 ? x + 119 : x - 16, y - 4, 16, 2, p[10], .28);
}

const PAINT = ['#ff82b7', '#60deff', '#ffb469', '#c9c6e6', '#83f1d4', '#8a7bd8'];
export const carSpec = i => ({ color: PAINT[Math.floor(noise(i, 5) * 6)], dir: i % 2 ? 1 : -1, speed: 13 + noise(i, 6) * 15, offset: noise(i, 7), long: noise(i, 8) < .16 });
export function drawCar(s, x, y, spec, pal) {
  const { p, tone, lamp, snap } = pal, c = tone(mix(rgb(spec.color), p[8], lamp ? .3 : 0)), w = spec.long ? 16 : 8, right = spec.dir > 0;
  if (spec.long) { s.box(x, y - 4, w, 4, c); for (let i = 1; i < w - 2; i += 3) s.box(x + i, y - 3, 2, 1, lamp ? p[10] : p[8]); }
  else { s.box(x, y - 2, w, 2, c); s.box(x + 2, y - 4, 4, 2, c); s.box(x + 2 + (right ? 2 : 0), y - 3, 2, 1, p[8]); }
  s.box(x + 1, y, 2, 1, p[8]); s.box(x + w - 3, y, 2, 1, p[8]);
  s.box(right ? x : x + w - 1, y - 2, 1, 1, snap(rgb('#ff4d6d')));
  if (lamp) { s.box(right ? x + w - 1 : x, y - 2, 1, 1, p[10]); s.tint(right ? x + w : x - 7, y - 2, 7, 2, p[10], .22); }
}

export function drawPlane(s, x, y, t, pal, dir = 1) {
  const body = pal.snap(rgb(pal.lamp ? '#b9b2e0' : '#f4f2ff')), wing = pal.snap(rgb('#6d64a8')), at = (dx, dy, w, h, c) => s.box(dir > 0 ? x + dx : x + 15 - dx - w, y + dy, w, h, c);
  at(0, -3, 2, 3, wing); at(0, 0, 14, 2, body); at(14, 0, 1, 1, body); at(5, 1, 5, 2, wing); at(4, 3, 3, 1, wing);
  for (let i = 3; i < 13; i += 2) at(i, 0, 1, 1, pal.lamp ? pal.p[10] : wing);
  if (t % 1.2 < .25) at(0, -4, 1, 1, pal.snap(rgb('#ff577d')));
  if (t % 1.2 > .6 && t % 1.2 < .85) at(5, 4, 1, 1, pal.p[10]);
}
export function drawBoat(s, x, y, pal) {
  const { p, lamp, tone } = pal;
  s.box(x, y - 3, 30, 3, p[8]); s.box(x - 2, y - 4, 34, 1, p[9]); s.box(x + 5, y - 8, 20, 4, tone(p[6])); s.box(x + 5, y - 9, 20, 1, p[5]); s.box(x + 9, y - 11, 9, 2, tone(p[6]));
  for (let i = 0; i < 6; i++) s.box(x + 6 + i * 3, y - 7, 2, 1, lamp ? p[10] : p[7]);
  s.box(x + 20, y - 14, 1, 5, p[5]);
}
export function drawBird(s, x, y, t, color) { const up = t % .6 < .3; s.box(x, y, 1, 1, color); s.box(x - 2, y + (up ? -1 : 0), 2, 1, color); s.box(x + 1, y + (up ? -1 : 0), 2, 1, color); }

/** A comet head at x, y with its tail behind it. */
export function drawMeteor(s, x, y, len, p) { for (let i = 0; i < len; i++) s.box(x + i * 2, y - i, 2, 1, i < 3 ? p[10] : i < len / 2 ? p[9] : p[5]); }
