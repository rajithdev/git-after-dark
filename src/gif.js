// GIF89a encoder. Pixel art has few colours and little motion, which is exactly what GIF is good at.
import { channels, pack } from './pixels.js';

/** Up to 255 colours that cover the given frames best. Index 255 is kept for "unchanged". */
export function buildPalette(frames) {
  const seen = new Map();
  for (const f of frames) for (const c of f.px) seen.set(c, (seen.get(c) || 0) + 1);
  if (seen.size <= 255) return [...seen.keys()];
  // Median cut over the weighted colours.
  let boxes = [[...seen].map(([c, n]) => [...channels(c), n])];
  const spread = box => { let best = [0, 0]; for (let k = 0; k < 3; k++) { let lo = 255, hi = 0; for (const c of box) { lo = Math.min(lo, c[k]); hi = Math.max(hi, c[k]); } if (hi - lo > best[0]) best = [hi - lo, k]; } return best; };
  const scored = new Map(), score = box => { if (!scored.has(box)) { const [range, axis] = spread(box); scored.set(box, { axis, value: range * Math.sqrt(box.reduce((n, c) => n + c[3], 0)) }); } return scored.get(box); };
  while (boxes.length < 255) {
    let pick = null;
    for (const b of boxes) if (b.length > 1 && (!pick || score(b).value > score(pick).value)) pick = b;
    if (!pick || !score(pick).value) break;
    const { axis } = score(pick), sorted = pick.sort((a, b) => a[axis] - b[axis]), half = sorted.reduce((n, c) => n + c[3], 0) / 2;
    let sum = 0, cut = 0;
    while (cut < sorted.length - 1 && (sum += sorted[cut][3]) < half) cut++;
    cut = Math.max(1, cut);
    boxes = boxes.filter(b => b !== pick).concat([sorted.slice(0, cut), sorted.slice(cut)]);
  }
  return boxes.map(box => { const n = box.reduce((s, c) => s + c[3], 0), mean = k => Math.round(box.reduce((s, c) => s + c[k] * c[3], 0) / n); return pack(mean(0), mean(1), mean(2)); });
}

class Bytes {
  constructor() { this.data = new Uint8Array(1 << 16); this.length = 0; }
  push(...values) { for (const v of values) this.byte(v); }
  byte(v) { if (this.length === this.data.length) { const more = new Uint8Array(this.length * 2); more.set(this.data); this.data = more; } this.data[this.length++] = v; }
  word(v) { this.byte(v & 255); this.byte(v >> 8 & 255); }
  text(s) { for (const ch of s) this.byte(ch.charCodeAt(0)); }
}

function lzw(out, pixels) {
  out.byte(8);
  const table = new Int32Array(5003 * 2).fill(-1), codes = new Int32Array(5003 * 2);
  let size = 9, next = 258, bits = 0, held = 0, block = new Uint8Array(255), used = 0;
  const flush = () => { if (used) { out.byte(used); for (let i = 0; i < used; i++) out.byte(block[i]); used = 0; } };
  const emit = code => { held |= code << bits; bits += size; while (bits >= 8) { block[used++] = held & 255; if (used === 255) flush(); held >>= 8; bits -= 8; } };
  emit(256);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i], key = prefix << 8 | k;
    let slot = (key * 2654435761 >>> 0) % table.length;
    while (table[slot] !== -1 && table[slot] !== key) slot = slot + 1 === table.length ? 0 : slot + 1;
    if (table[slot] === key) { prefix = codes[slot]; continue; }
    emit(prefix);
    if (next < 4096) { table[slot] = key; codes[slot] = next; if (next === 1 << size) size++; next++; }
    else { emit(256); table.fill(-1); next = 258; size = 9; }
    prefix = k;
  }
  emit(prefix); emit(257);
  if (bits) { block[used++] = held & 255; if (used === 255) flush(); }
  flush(); out.byte(0);
}

export class GifWriter {
  /** `palette` holds packed colours, `scale` repeats pixels. */
  constructor(width, height, palette, { scale = 1, loop = true } = {}) {
    Object.assign(this, { w: width, h: height, scale, palette: palette.map(channels), known: new Map(palette.map((c, i) => [c, i])), last: null });
    const out = this.out = new Bytes();
    out.text('GIF89a'); out.word(width * scale); out.word(height * scale); out.push(0xf7, 0, 0);
    for (let i = 0; i < 256; i++) out.push(...(this.palette[i] || [0, 0, 0]));
    if (loop) { out.push(0x21, 0xff, 11); out.text('NETSCAPE2.0'); out.push(3, 1, 0, 0, 0); }
  }
  index(c) {
    let i = this.known.get(c);
    if (i === undefined) {
      const [r, g, b] = channels(c);
      let best = Infinity;
      this.palette.forEach(([x, y, z], n) => { const d = 2 * (r - x) ** 2 + 4 * (g - y) ** 2 + 3 * (b - z) ** 2; if (d < best) { best = d; i = n; } });
      this.known.set(c, i);
    }
    return i;
  }
  /** Delay in hundredths of a second. Only the changed rectangle is stored. */
  add(surface, delay = 8) {
    const { w, h, scale, last, out } = this, now = new Uint8Array(w * h);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      now[i] = this.index(surface.px[i]);
      if (!last || last[i] !== now[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    }
    if (x1 < 0) x0 = y0 = x1 = y1 = 0;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, pixels = new Uint8Array(bw * bh * scale * scale);
    for (let y = 0, o = 0; y < bh; y++) {
      const row = o;
      for (let x = 0; x < bw; x++) { const i = (y + y0) * w + x + x0, v = last && last[i] === now[i] ? 255 : now[i]; for (let s = 0; s < scale; s++) pixels[o++] = v; }
      for (let s = 1; s < scale; s++, o += bw * scale) pixels.copyWithin(o, row, row + bw * scale);
    }
    out.push(0x21, 0xf9, 4, last ? 5 : 4); out.word(Math.round(delay)); out.push(255, 0);
    out.byte(0x2c); out.word(x0 * scale); out.word(y0 * scale); out.word(bw * scale); out.word(bh * scale); out.byte(0);
    lzw(out, pixels);
    this.last = now;
  }
  finish() { this.out.byte(0x3b); return this.out.data.slice(0, this.out.length); }
}
