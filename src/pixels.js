// A tiny software canvas. The same pixels come out of Node and every browser,
// which is what makes PNG, GIF, SVG and the live view agree with each other.
// Colours are little-endian RGBA in one 32 bit integer. 0 means transparent.

const parsed = new Map();

/** '#rrggbb' to a pixel value. */
export function rgb(hex) {
  let value = parsed.get(hex);
  if (value === undefined) {
    const n = parseInt(hex.slice(1), 16);
    value = (0xff000000 | (n & 255) << 16 | n & 0xff00 | n >> 16) >>> 0;
    parsed.set(hex, value);
  }
  return value;
}

export const channels = c => [c & 255, c >>> 8 & 255, c >>> 16 & 255];
export const pack = (r, g, b) => (0xff000000 | b << 16 | g << 8 | r) >>> 0;
export const toHex = c => '#' + channels(c).map(v => v.toString(16).padStart(2, '0')).join('');

/** Blend two pixels. t = 0 returns a, t = 1 returns b. */
export function mix(a, b, t) {
  const k = t <= 0 ? 0 : t >= 1 ? 256 : t * 256 | 0, i = 256 - k;
  const rb = (a & 0xff00ff) * i + (b & 0xff00ff) * k >>> 8 & 0xff00ff;
  const g = (a & 0xff00) * i + (b & 0xff00) * k >>> 8 & 0xff00;
  return (0xff000000 | rb | g) >>> 0;
}

// 4 × 4 ordered dither, the classic way to shade with few colours.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
export const dither = (x, y) => BAYER[(y & 3) << 2 | x & 3];

export class Surface {
  constructor(width, height) {
    this.w = Math.max(1, Math.floor(width));
    this.h = Math.max(1, Math.floor(height));
    this.px = new Uint32Array(this.w * this.h);
  }
  clear(color = 0) { this.px.fill(color); return this; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.px[y * this.w + x]; }
  /** Opaque rectangle, clipped to the surface. */
  box(x, y, w, h, color) {
    x = Math.round(x); y = Math.round(y);
    const x1 = Math.min(this.w, x + Math.round(w)), y1 = Math.min(this.h, y + Math.round(h));
    x = Math.max(0, x); y = Math.max(0, y);
    if (x >= x1) return;
    for (; y < y1; y++) this.px.fill(color, y * this.w + x, y * this.w + x1);
  }
  /** Translucent rectangle. Only tints pixels that are already painted unless `over` is set. */
  tint(x, y, w, h, color, alpha, over = false) {
    x = Math.round(x); y = Math.round(y);
    const x1 = Math.min(this.w, x + Math.round(w)), y1 = Math.min(this.h, y + Math.round(h));
    for (let yy = Math.max(0, y); yy < y1; yy++) {
      for (let xx = Math.max(0, x), i = yy * this.w + xx; xx < x1; xx++, i++) {
        if (this.px[i]) this.px[i] = mix(this.px[i], color, alpha);
        else if (over) this.px[i] = color;
      }
    }
  }
  /** Copy another surface, skipping transparent pixels. `floor` hides everything at or below that row. */
  blit(src, dx, dy, floor = this.h) {
    dx = Math.round(dx); dy = Math.round(dy);
    const x0 = Math.max(0, -dx), x1 = Math.min(src.w, this.w - dx);
    const y0 = Math.max(0, -dy), y1 = Math.min(src.h, Math.min(this.h, floor) - dy);
    if (x0 >= x1) return;
    const from = src.px, to = this.px;
    for (let y = y0; y < y1; y++) {
      let i = y * src.w + x0, j = (y + dy) * this.w + x0 + dx;
      for (const end = y * src.w + x1; i < end; i++, j++) if (from[i]) to[j] = from[i];
    }
  }
  /** Bytes in RGBA order, sharing memory with the surface. */
  bytes() { return new Uint8ClampedArray(this.px.buffer, this.px.byteOffset, this.px.byteLength); }
  /** Integer upscale with hard edges. */
  scaled(n) {
    if (n === 1) return this;
    const out = new Surface(this.w * n, this.h * n);
    for (let y = 0; y < this.h; y++) {
      const row = y * n * out.w;
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y * this.w + x];
        if (c) out.px.fill(c, row + x * n, row + x * n + n);
      }
      for (let i = 1; i < n; i++) out.px.copyWithin(row + i * out.w, row, row + out.w);
    }
    return out;
  }
}
