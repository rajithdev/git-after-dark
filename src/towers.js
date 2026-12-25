import { Surface, rgb, mix } from './pixels.js';
import { noise, hash } from './random.js';

export const TOWER_TYPES = ['spire', 'wedge', 'slab', 'deco', 'brace', 'loft', 'twin', 'dome'];
const WIDTHS = { spire: 44, wedge: 40, slab: 45, deco: 43, dome: 37, twin: 47, loft: 38, brace: 36 };
const ROOF = 46, SIDE = 8;

/** Everything about a tower that depends on its name and not on time. */
export function towerPlan(name, rank, paint, scale = 1, city = 0) {
  // The tallest tower gets one of the grand shapes. The rest take turns, so neighbours differ.
  const seed = hash(name), first = [0, 3, 4, 1][city % 4], type = TOWER_TYPES[(first + rank * (city & 8 ? 3 : 5)) % 8];
  const w = Math.max(20, Math.round((WIDTHS[type] + (seed >>> 8) % 5 - 2) * scale));
  return { seed, type, w, paint, sign: (seed >>> 5) % 5 < 2, warm: (seed >>> 12) % 2 === 0 };
}

/**
 * Draw one tower to its own surface. Floors are counted from the ground, so a growing tower
 * keeps its lights and only gains storeys.
 */
export function towerSprite(plan, height, lit, pal, extra = {}) {
  const { seed, type, w, warm } = plan, { p, tone, snap, lamp, theme } = pal, h = Math.max(6, Math.round(height));
  const surface = new Surface(w + 14, h + ROOF), ox = 7, left = ox, top = ROOF;
  const [light, mid, dark] = plan.paint.map(c => tone(c)), ink = tone(mix(p[8], rgb('#04051a'), .55)), edge = tone(mix(p[8], plan.paint[2], .25));
  const glow = lamp ? snap(warm ? p[10] : p[9]) : tone(p[10]), beacons = [], windows = [];
  const box = (x, y, ww, hh, c) => surface.box(x, y, ww, hh, c);
  const beacon = (x, y) => { box(x - 1, y, 3, 2, snap(rgb('#ff577d'))); box(x, y, 1, 1, p[10]); beacons.push([x - ox, y - ROOF - h]); };
  const aerial = (x, y, len, thick = true) => {
    if (thick) box(x - 1, y - Math.floor(len * .6), 3, Math.ceil(len * .6), edge);
    box(x, y - len, 1, len, mid); beacon(x, y - len);
  };

  // One shaft: lit face on the left, shaded return wall on the right.
  function block(x, y, bw, bh, { step = 5, tall = 2, gap = 5, bands = 0, mullion = false, side = SIDE } = {}) {
    if (bw < 18) side = 4;
    const face = bw - side;
    box(x, y, bw, bh, ink); box(x + 1, y + 2, face - 2, bh - 2, edge);
    box(x + face, y + 2, side, bh - 2, dark); box(x + bw - 2, y + 2, 2, bh - 2, mid);
    box(x, y + 2, 1, bh - 2, mid); box(x, y, bw, 1, light); box(x, y + 1, bw, 1, mid);
    const cols = Math.max(1, Math.floor((face - 3) / step)), pad = Math.floor((face - cols * step) / 2) + 1, bottom = ROOF + h;
    for (let floor = 1, yy; (yy = bottom - floor * gap - 1) >= y + 3; floor++) {
      if (yy + tall > y + bh) continue;
      box(x + 2, yy - 1, face - 4, tall + 2, ink);
      box(x + face + 1, yy, side - 3, 2, noise(seed, floor, 99) < .2 ? mid : edge);
      if (bands && floor % bands === 0) { box(x + 2, yy, face - 4, 1, mid); continue; }
      for (let c = 0; c < cols; c++) {
        const xx = x + pad + c * step, on = noise(seed, floor, c + x) < lit, kind = noise(seed, c + 31 + x, floor);
        const color = on ? kind < .3 ? mid : kind < .8 ? light : glow : dark;
        box(xx, yy, step - 2, tall, color);
        windows.push([xx - ox, yy - ROOF - h, step - 2, tall, on ? dark : light]);
      }
    }
    if (mullion) { box(x + face - 3, y + 1, 3, bh - 1, ink); box(x + face - 2, y + 1, 1, bh - 1, light); }
    if (theme.snow) { box(x - 1, y - 1, bw + 2, 2, snap(p[10])); for (let i = 0; i < bw; i += 4) if (noise(seed, i, 7) < .5) box(x + i, y + 1, 2, 1, snap(p[10])); }
    return face;
  }
  const belt = y => { box(left - 1, y, w + 2, 5, ink); box(left - 1, y, w + 2, 1, mid); box(left, y + 2, w - SIDE, 1, light); };
  const big = h > 38, roomy = h > 64;

  if (type === 'spire') {
    box(left + 4, top - 7, w - 9, 7, dark); box(left + 4, top - 7, w - 9, 1, light);
    box(left + 9, top - 12, w - 19, 5, edge); box(left + 9, top - 12, w - 19, 1, mid);
    for (let i = 0; i < 3; i++) box(left + 7, top - 5 + i * 2, w - 15, 1, ink);
    const cx = left + (w >> 1), len = roomy ? 36 : big ? 24 : 16;
    aerial(cx, top, len);
    if (roomy) { box(cx - 3, top - len + 11, 7, 1, light); box(cx - 2, top - len + 8, 5, 1, mid); box(left + 6, top - 19, 1, 12, mid); box(left + 6, top - 20, 1, 1, snap(rgb('#ff547b'))); }
    block(left, top, w, h, { step: 5, gap: 6, mullion: big });
    if (roomy) { belt(ROOF + h - Math.round(h * .62 / 6) * 6); for (let n = 0; n < 3; n++) box(left + w - SIDE + 1 + n * 2, top + 4, 1, Math.floor(h * .5) - n * 4, mid); }
  } else if (type === 'wedge') {
    const steps = Math.min(7, 2 + (h >> 3)), rise = (w - 8) / steps;
    for (let i = 0; i < steps; i++) { const cut = Math.round(i * rise); box(left + 3 + cut, top - 2 - i * 2, w - 5 - cut, 2, dark); box(left + 3 + cut, top - 2 - i * 2, 4, 1, light); }
    aerial(left + w - 8, top, 22);
    if (big) { box(left + 6, top - 18, 1, 15, mid); box(left + 6, top - 19, 1, 1, snap(rgb('#ff547b'))); }
    block(left, top, w, h, { step: 7, tall: 3, gap: 6 });
    if (roomy) belt(ROOF + h - Math.round(h * .58 / 6) * 6);
  } else if (type === 'slab') {
    box(left + 4, top - 5, 12, 5, edge); box(left + 4, top - 5, 12, 1, mid); box(left + w - 14, top - 3, 11, 3, ink); box(left + w - 12, top - 5, 3, 2, mid);
    aerial(left + (w >> 1), top, 14);
    block(left, top, w, h, { step: 4, tall: 2, gap: 5, bands: 5 });
  } else if (type === 'deco') {
    const s1 = big ? Math.round(h * .3) : 0, s2 = roomy ? Math.round(h * .13) : 0;
    const cx = left + (w >> 1);
    if (roomy) { box(cx - 2, top - 9, 5, 9, dark); box(cx - 1, top - 14, 3, 5, mid); box(cx - 2, top - 9, 1, 9, light); }
    aerial(cx, top, roomy ? 26 : 13, false);
    if (roomy) block(left + 11, top, w - 22, s2 + 4, { step: 4, gap: 5 });
    if (big) block(left + 5, top + s2, w - 10, s1 - s2 + 4, { step: 4, gap: 5 });
    block(left, top + s1, w, h - s1, { step: 4, gap: 5 });
    const face = w - SIDE;
    for (let i = 0; i < 2; i++) box(left + 4 + Math.round((face - 8) * (i + 1) / 3), top + s1 + 2, 1, h - s1 - 2, mid);
  } else if (type === 'dome') {
    const r = Math.floor((w - 6) / 2), cx = left + (w >> 1);
    for (let y = 1; y <= Math.min(r, 13); y++) {
      const half = Math.round(r * Math.sqrt(1 - (y / 14) ** 2));
      box(cx - half, top - y, half * 2, 1, y % 4 === 0 ? mid : dark); box(cx - half, top - y, 2, 1, light); box(cx + Math.round(half * .3), top - y, 1, 1, mid);
    }
    aerial(cx, top - 12, 11, false);
    block(left, top, w, h, { step: 6, tall: 3, gap: 6 });
    if (big) for (let y = 3; y < h - 4; y += 6) box(left + 1, top + y, 1, 3, light);
  } else if (type === 'twin') {
    const half = Math.floor((w - 5) / 2), drop = big ? Math.round(h * .12) : 0;
    if (big) box(left + half, top + Math.round(h * .3), 5, h, ink);
    box(left + 4, top - 4, half - 9, 4, dark); box(left + 4, top - 4, half - 9, 1, light);
    aerial(left + (half >> 1), top - 3, 17, false);
    block(left, top, half, h, { step: 4, gap: 5, side: 4 });
    block(left + half + 5, top + drop, w - half - 5, h - drop, { step: 4, gap: 5, side: 4 });
    box(left + half + 9, top + drop - 3, 7, 3, dark); box(left + half + 9, top + drop - 3, 7, 1, mid);
    if (big) { const y = top + Math.round(h * .3); box(left + half - 1, y, 7, 5, ink); box(left + half - 1, y, 7, 1, light); box(left + half, y + 2, 5, 1, glow); }
  } else if (type === 'loft') {
    // Water tank on legs, brick courses and a fire escape.
    const tx = left + w - 19;
    box(tx + 1, top - 4, 1, 4, mid); box(tx + 8, top - 4, 1, 4, mid); box(tx, top - 12, 10, 8, dark); box(tx, top - 12, 3, 8, mid); box(tx, top - 9, 10, 1, ink);
    for (let i = 0; i < 4; i++) box(tx + i, top - 13 - i, 10 - i * 2, 1, i ? mid : light);
    box(left + 4, top - 3, 8, 3, dark); box(left + 4, top - 3, 8, 1, mid);
    aerial(left + 7, top - 3, 12, false);
    block(left, top, w, h, { step: 6, tall: 3, gap: 7 });
    for (let y = ROOF + h - 5; y > top + 9; y -= 14) { box(left + 8, y, 9, 1, mid); if (y - 7 > top + 5) for (let i = 0; i < 7; i++) box(left + 9 + i, y - 1 - i, 1, 1, mid); }
  } else {
    box(left + 3, top - 6, w - 7, 6, dark); box(left + 3, top - 6, w - 7, 1, light);
    aerial(left + 8, top - 5, 20, false); aerial(left + w - 11, top - 5, roomy ? 28 : 15, false);
    const face = block(left, top, w, h, { step: 4, gap: 5 }), span = face - 3;
    for (let y = 0; y < h - 3; y++) { const k = y % (span * 2), d = k < span ? k : span * 2 - k; box(left + 1 + d, top + 2 + y, 1, 1, mid); box(left + 1 + span - d, top + 2 + y, 1, 1, mid); }
  }

  // Vertical neon, as on any good side street.
  if (big && (plan.sign || extra.signs && seed % 5 < extra.signs)) {
    const y = top + 8 + seed % 6, len = Math.min(34, h - 16), bright = lamp ? light : mid;
    box(left - 5, y, 7, len, ink); box(left - 4, y + 1, 5, len - 2, mid);
    for (let i = 3; i < len - 3; i += 5) { box(left - 3, y + i, 3, 3, bright); if (noise(seed, i) < .5) box(left - 2, y + i + 1, 1, 1, ink); }
  }
  // Ground mist in flat bands. Bands keep the colour count low, which keeps the SVG small.
  const shade = tone(rgb('#060820'));
  if (lamp) for (let i = 0; i < 6; i++) surface.tint(0, ROOF + Math.round(h * (.28 + i * .12)), surface.w, Math.ceil(h * .12) + 1, shade, .1 + i * .085);
  return { surface, ox, oy: ROOF, h, beacons, windows };
}

/** Bright, mid and dark versions of a paint for the current light. */
export const toned = (plan, pal) => plan.paint.map(c => pal.tone(c));
