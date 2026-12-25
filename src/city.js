import { Surface, rgb, mix, dither } from './pixels.js';
import { hash, noise } from './random.js';
import { palette, paints, paintFrom } from './themes.js';
import { towerPlan, towerSprite } from './towers.js';
import { skyLayer, sparkles, drawSparkle, drawMoon, clouds, backdropLayer, farLayer, nearLayer, streetLayer, waterLayer, drawHolograms } from './scenery.js';
import { landmarkById, landmarkSprite, landmarkMotion, drawSpaceStation, drawFireworks } from './landmarks.js';
import { TRAIN_LENGTH, drawTrain, drawCar, carSpec, drawPlane, drawBoat, drawBird, drawMeteor } from './traffic.js';
import { drawText, textWidth, fitText } from './font.js';
import { snapshot, lastDay } from './history.js';
import { langColor } from './languages.js';

const mod = (a, n) => (a % n + n) % n;

/** Building colour: language first, then a stable pick from the original paints. */
export function areaPaint(area) {
  const color = area.lang && langColor(area.lang);
  return color ? paintFrom(color) : paints[hash(area.name) % 10].map(rgb);
}

/**
 * Lay a dataset out as a city. Nothing here depends on the clock or on Math.random,
 * so the same data and size always give the same place.
 */
export class City {
  constructor(data, { theme = 'twilight', width = 600, height = 224, hour = 0, limit = 24, weather = 'auto', milestones = null, peak = 0, wide = true, tall = .74 } = {}) {
    this.data = data;
    this.H = height;
    this.water = height - Math.max(30, Math.min(110, Math.round(height * .19)));
    this.ground = this.water - 11;
    this.maxHeight = Math.min(230, Math.round(this.ground * tall));
    this.end = lastDay(data);
    this.milestones = milestones || [];
    this.final = snapshot(data, this.end);
    this.peak = peak || Math.max(1, ...this.final.areas.map(a => a.count));
    this.#layout(width, limit, wide);
    this.sprites = new Map();
    this.weather = weather;
    this.setTheme(theme, hour);
    this.setDay(this.end);
  }

  #layout(width, limit, wide) {
    const { data } = this, areas = this.final.areas.filter(a => a.count).slice(0, limit), gap = 9;
    let marks = this.milestones.map(id => landmarkById[id]).filter(l => l && l.width), scale = 1, n = areas.length;
    const plans = areas.map((a, i) => ({ id: a.id, plan: towerPlan(a.name, i, areaPaint(a), 1, hash(data.name)) }));
    const need = () => plans.slice(0, n).reduce((sum, b) => sum + Math.round(b.plan.w * scale) + gap, 0) + marks.reduce((sum, l) => sum + l.width + gap, 0) + 16;
    if (!wide) {
      if (need() > width) scale = .86;
      while (need() > width && n > 7) n--;
      const rank = ['station', 'wheel', 'airport', 'lighthouse', 'clock', 'skyscraper'];
      while (need() > width && marks.length > 1) marks = marks.filter(l => l.id !== rank.find(id => marks.some(m => m.id === id)));
      while (need() > width && n > 3) n--;
    }
    this.hiddenAreas = areas.length - n;
    this.W = Math.max(width, need());
    // Tallest near the middle, then alternate outwards.
    const row = [];
    plans.slice(0, n).forEach((b, i) => { b.w = scale === 1 ? b.plan.w : towerPlan(this.data.names[b.id], i, b.plan.paint, scale, hash(data.name)).w; b.plan.w = b.w; i % 2 ? row.push(b) : row.unshift(b); });
    // Landmarks sit at fixed relative places, so earning one never reshuffles the rest.
    const spots = { station: 0, clock: .3, wheel: .72, skyscraper: .56, lighthouse: 1, airport: .92 };
    const all = row.slice();
    for (const l of [...marks].sort((a, b) => spots[a.id] - spots[b.id])) all.splice(Math.round(spots[l.id] * all.length), 0, { mark: l.id, w: l.width });
    const used = all.reduce((sum, b) => sum + b.w, 0), free = this.W - used - 16;
    const space = Math.min(all.length > 1 ? free / (all.length - 1) : 0, 40), start = (this.W - used - space * (all.length - 1)) / 2;
    let x = start;
    this.buildings = []; this.marks = [];
    all.forEach((b, i) => {
      const jitter = i && i < all.length - 1 ? Math.round((noise(i, all.length, 11) - .5) * Math.min(8, space * .6)) : 0;
      (b.mark ? this.marks : this.buildings).push({ ...b, x: Math.round(x) + jitter });
      x += b.w + space;
    });
  }

  setTheme(theme, hour = this.hour ?? 0) {
    this.theme = theme; this.hour = hour;
    const pal = this.pal = palette(theme, hour), { W, H, water, ground } = this;
    this.sprites.clear();
    this.sky = skyLayer(W, H, water, pal);
    this.stars = pal.dark > .4 ? sparkles(W, water) : [];
    const share = (hour + 6) % 12 / 12;
    this.moon = pal.theme.moon === 'sun' ? [Math.round(W * .62), ground - 66] : [Math.round(W * (hour && pal.light > .3 ? .15 + share * .7 : .757)), Math.round(water * .22)];
    this.clouds = clouds(W, water, pal);
    this.backdrop = backdropLayer(W, H, ground, pal);
    this.far = [0, 1, 2].map(d => farLayer(d, W, H, ground, pal));
    this.near = nearLayer(W, H, ground, pal);
    this.street = streetLayer(W, H, water, pal);
    this.sea = waterLayer(W, H, water, pal);
    this.markSprites = Object.fromEntries(this.marks.map(m => [m.mark, landmarkSprite(m.mark, pal, Math.round(this.maxHeight * 1.02))]));
    return this;
  }

  setDay(day) {
    this.day = day;
    this.state = day === this.end ? this.final : snapshot(this.data, day);
    for (const b of this.buildings) {
      const a = this.state.areas[b.id];
      b.area = a;
      b.h = a.count ? Math.round(16 + (this.maxHeight - 16) * (Math.min(1, a.count / this.peak)) ** .72) : 0;
      // Recent share decides how many windows are lit. A few stay on for the night shift.
      const share = Math.min(1, a.recent / Math.max(3, a.count * .095));
      b.lit = Math.round((.14 + .66 * share) * 12) / 12 * (this.pal.lamp ? 1 : .35);
      b.fresh = share;
    }
    return this;
  }

  sprite(b) {
    const key = b.id + '|' + b.h + '|' + b.lit;
    let sprite = this.sprites.get(key);
    if (!sprite) {
      if (this.sprites.size > 90) this.sprites.clear();
      this.sprites.set(key, sprite = towerSprite(b.plan, b.h, b.lit, this.pal, { signs: this.pal.theme.signs }));
    }
    return sprite;
  }

  rain() { return this.weather === 'auto' ? this.pal.theme.weather || 'clear' : this.weather; }

  /** Everything behind the towers. */
  drawBack(s, { x: cx = 0, y: cy = 0, t = 0, birds = true } = {}) {
    const { W, water, pal, pal: { p } } = this, at = f => -Math.round(cx * f);
    s.blit(this.sky, at(.04), -cy);
    for (const star of this.stars) drawSparkle(s, star.x + at(.04), star.y - cy, star.big, .5 + .5 * Math.sin(t * 1.1 + star.phase * 1.7), p);
    if (pal.theme.aurora && pal.dark > .3) this.drawAurora(s, at(.06), -cy, t);
    drawMoon(s, this.moon[0] + at(.08), this.moon[1] - cy, pal, this.hour);
    if (pal.dark > .5) for (let i = 0; i < 2; i++) {
      const period = 9 + i * 6.5, n = Math.floor(t / period + i * .4), age = (t / period + i * .4 - n) * period;
      if (age < 1.1) drawMeteor(s, Math.round(W * (.25 + .7 * noise(n, i, 4)) - age * 118) + at(.05), Math.round(water * (.05 + .16 * noise(n, i, 5)) + age * 59) - cy, Math.round(17 * Math.sin(age / 1.1 * Math.PI)), p);
    }
    for (const c of this.clouds) s.blit(c.surface, mod(c.x + t * c.speed + c.surface.w, W + c.surface.w * 2) - c.surface.w * 1.5 + at(c.far ? .1 : .16), c.y - cy);
    s.blit(this.backdrop, at(.14), -cy);
    if (pal.theme.backdrop === 'mega' && pal.lamp) drawHolograms(s, W, this.ground, t, pal, at(.14), -cy, drawText);
    if (birds && pal.theme.birds) for (let i = 0; i < 7; i++) drawBird(s, mod(120 + i * 9 + t * 7, W + 60) - 30 + at(.2), Math.round(water * .3 + Math.abs(i - 3) * 5 + Math.sin(t + i) * 2) - cy, t + i * .13, p[8]);
    s.blit(this.far[0], at(.28), -cy); s.blit(this.far[1], at(.45), -cy); s.blit(this.far[2], at(.65), -cy);
  }

  drawAurora(s, dx, dy, t) {
    const { W, water, pal: { p, snap } } = this, green = p[9], violet = snap(rgb('#a07bff'));
    for (let band = 0; band < 3; band++) for (let x = 0; x < W; x++) {
      const sx = x + dx;
      if (sx < 0 || sx >= s.w) continue;
      const y = water * (.1 + band * .09) + Math.sin(x * .013 + t * .13 + band * 2) * 15 + Math.sin(x * .037 - t * .21 + band) * 6;
      const power = .55 + .45 * Math.sin(x * .021 + band * 1.7 + t * .17), len = 20 + 34 * power * (.6 + .4 * noise(x >> 1, band));
      for (let k = 0; k < len; k++) {
        const f = k / len, a = (f < .1 ? f * 10 : 1 - f) * power * .9;
        if (a > dither(x, k)) s.tint(sx, Math.round(y) + Math.round(len) - k + dy, 1, 1, f > .55 ? violet : green, .42);
      }
    }
  }

  /** Aircraft and orbiters. They pass behind the skyline. */
  drawAir(s, { x: cx = 0, y: cy = 0, t = 0, orbit = .3 } = {}) {
    const { W, water, pal } = this, has = id => this.unlocked(id);
    if (has('space')) drawSpaceStation(s, Math.round(mod(W * orbit + t * 2.4, W + 80) - 40 - cx * .1), Math.round(water * .17 + Math.sin(t * .2) * 3) - cy, t, pal);
    for (let i = 0, n = has('airport') ? 2 : 1; i < n; i++) {
      const dir = i ? -1 : 1, d = mod(W * (.42 + i * .3) + t * (15 + i * 5), W + 260) - 60;
      drawPlane(s, Math.round((dir > 0 ? d : W - d) - cx * .3), Math.round(water * (.27 + i * .08) - d * .02) - cy, t, pal, dir);
    }
  }

  unlocked(id) {
    if (!this.milestones.includes(id)) return false;
    const goal = landmarkById[id].goal;
    return !goal || this.day === this.end || this.state.commits >= goal;
  }

  /** Towers and landmarks. `grow` runs 0..1 while a city rises out of the ground. */
  drawTowers(s, { x: cx = 0, y: cy = 0, t = 0, grow = 1, hover = null, clock = 10.15, still = false } = {}) {
    const floor = this.ground - cy, ease = (i, n) => { const k = Math.min(1, Math.max(0, grow * 1.7 - i / Math.max(1, n) * .7)); return k >= 1 ? 1 : 1 - (1 - k) ** 3; };
    s.kilo = Math.round(this.maxHeight * 1.02);
    this.marks.forEach((m, i) => {
      if (!this.unlocked(m.mark)) return;
      const sprite = this.markSprites[m.mark], g = ease(i + 1, this.marks.length + 1), x = m.x - cx;
      if (x > s.w || x + m.w < -80) return;
      s.blit(sprite, x, floor - Math.round(sprite.h * g), floor);
      if (g === 1) landmarkMotion(s, m.mark, x, floor, t, this.pal, clock);
    });
    this.buildings.forEach((b, i) => {
      const x = b.x - cx;
      if (!b.h || x > s.w + 8 || x + b.w < -8) return;
      const sprite = this.sprite(b), g = ease(i, this.buildings.length), sink = Math.round((1 - g) * (b.h + 20)), y = floor - b.h + sink;
      s.blit(sprite.surface, x - sprite.ox, y - sprite.oy, floor);
      if (g < 1) return;
      const count = sprite.windows.length;
      if (!still && count > 6) for (let k = 0; k < 3; k++) { const [wx, wy, ww, wh, c] = sprite.windows[Math.floor(noise(Math.floor(t / 2.7 + k * .33), b.id, k) * count)]; s.box(x + wx, y + wy + b.h, ww, wh, c); }
      if (!still && mod(t * .6 + i * .37, 1) < .4) for (const [bx, by] of sprite.beacons) s.box(x + bx - 1, y + by + b.h, 3, 2, this.pal.p[8]);
      if (hover === b.id) {
        const c = this.pal.p[10], x0 = x - 3, y0 = floor - b.h - 4, x1 = x + b.w + 2;
        for (let d = 0; d < 6; d++) { s.box(x0 + d, y0, 1, 1, c); s.box(x1 - d, y0, 1, 1, c); s.box(x0, y0 + d, 1, 1, c); s.box(x1, y0 + d, 1, 1, c); }
        for (let yy = y0 + 8; yy < floor; yy += 4) { s.box(x0, yy, 1, 2, c); s.box(x1, yy, 1, 2, c); }
      }
    });
  }

  drawFront(s, { x: cx = 0, y: cy = 0, t = 0, traffic = true } = {}) {
    const { water, pal } = this;
    s.blit(this.near, -cx, -cy); s.blit(this.street, -cx, -cy);
    if (traffic) {
      this.cars((car, x) => drawCar(s, x - cx, water - (car.dir > 0 ? 4 : 8) - cy, car, pal), t);
      for (const [x, dir] of this.trains(t)) drawTrain(s, x - cx, water - 20 - cy, pal, dir);
    }
  }
  cars(draw, t) { for (let i = 0, n = Math.round(this.W / 62); i < n; i++) { const car = carSpec(i), span = this.W + 40, d = mod(car.offset * span + t * car.speed, span) - 20; draw(car, Math.round(car.dir > 0 ? d : this.W - d - 16)); } }
  trains(t) { const span = this.W + TRAIN_LENGTH * 2 + 160; return [[Math.round(mod(this.W * .52 + TRAIN_LENGTH + t * 34, span) - TRAIN_LENGTH), 1]]; }

  /** Water: a faint mirror of what is above it, then long streaks of each tower's own colour. */
  drawWater(s, { x: cx = 0, y: cy = 0, t = 0, boat = true, grow = 1 } = {}) {
    const top = this.water - cy, { pal } = this, rows = s.h - top, hard = pal.theme.coarse;
    if (top >= s.h) return;
    for (let y = Math.max(0, top); y < s.h; y++) {
      const from = (y + cy) * this.sea.w + Math.max(0, Math.min(cx, this.sea.w - s.w)), row = y * s.w, r = y - top;
      s.px.set(this.sea.px.subarray(from, from + Math.min(s.w, this.sea.w)), row);
      const src = top - 3 - Math.floor(r * 1.25);
      if (r < 1 || src < 0 || r > 26) continue;
      const shift = Math.round(Math.sin(r * .7 + t * 1.6) * (.6 + r * .08)), power = .42 * (1 - r / 27), tick = Math.floor(t * 2) + r;
      for (let x0 = -(cx & 7); x0 < s.w; x0 += 8) {
        if (noise(x0 + cx >> 3, r, tick >> 1) < .45) continue;
        for (let x = Math.max(0, x0), end = Math.min(s.w, x0 + 8); x < end; x++) {
          const sx = x + shift, c = sx < 0 || sx >= s.w ? 0 : s.px[src * s.w + sx];
          if (c && (!hard || power > dither(x, y))) s.px[row + x] = hard ? c : mix(s.px[row + x], c, power);
        }
      }
    }
    for (const k of this.streaks(t, grow)) s.tint(k.x - cx, k.y - cy, k.w, 1, k.color, hard ? 1 : k.alpha);
    if (boat) { const span = this.W * 2.2; drawBoat(s, Math.round(mod(this.W * 1.55 + t * 5, span) - 60) - cx, top + Math.round(rows * .55) + Math.round(Math.sin(t) * .6), pal); }
  }
  /** Reflected light, one short dash at a time. Each dash lives for a moment and moves on. */
  *streaks(t = 0, grow = 1) {
    const depth = this.H - this.water - 1, { pal } = this, warm = [rgb('#ffd98a'), rgb('#ffb469'), rgb('#8d7bb8')].map(pal.tone);
    const list = [...this.buildings.filter(b => b.h).map(b => [b, b.plan.paint.map(pal.tone), b.h]), ...this.marks.filter(m => this.unlocked(m.mark)).map((m, i) => [{ ...m, id: 90 + i }, warm, 46])];
    for (const [b, colors, h] of list) for (let i = 0, n = Math.round((16 + h * .5) * b.w / 42 * Math.min(1, grow)); i < n; i++) {
      const life = Math.floor(t * .55 + noise(b.id, i, 1) * 9), dist = 1 + Math.floor(noise(b.id, i, life) * depth), w = 2 + Math.floor(noise(i, b.id, life + 5) * 9), k = dist / depth;
      yield { x: Math.round(b.x - 5 + noise(i, life, b.id) * (b.w + 8)), y: this.water + dist, w, color: colors[k > .66 ? 2 : noise(i, 3, b.id) < .75 ? 1 : 0], alpha: .72 - k * .22, set: i % 3 };
    }
  }

  drawWeather(s, { x: cx = 0, t = 0 } = {}) {
    const kind = this.rain(), { p, snap } = this.pal, area = s.w * s.h;
    if (kind === 'rain') {
      const near = snap(mix(p[5], p[10], .42)), far = snap(mix(p[5], p[10], .12));
      for (let i = 0, n = Math.min(520, area / 420); i < n; i++) {
        const deep = i % 3, speed = deep ? 190 : 260, y = mod(noise(i, 1) * (s.h + 20) + t * speed, s.h + 20) - 10, x = mod(noise(i, 2) * s.w - y * .22 - cx, s.w);
        s.box(x, y, 1, deep ? 3 : 5, deep ? far : near);
      }
    } else if (kind === 'snow') {
      for (let i = 0, n = Math.min(620, area / 340); i < n; i++) {
        const near = i % 4 === 0, y = mod(noise(i, 3) * s.h + t * (near ? 21 : 11 + i % 5), s.h), x = mod(noise(i, 4) * s.w + Math.sin(t * .7 + i) * 5 - cx * (near ? 1 : .6), s.w);
        s.box(x, y, near ? 2 : 1, near ? 2 : 1, near ? p[10] : snap(mix(p[10], p[5], .3)));
      }
    }
  }

  drawLabels(s, { x: cx = 0, y: cy = 0 } = {}) {
    const back = rgb('#090d28');
    for (const b of this.buildings) {
      if (!b.h) continue;
      const text = fitText(b.area.name, b.w + 6, 'tiny'), w = textWidth(text, 'tiny') + 6, x = Math.round(b.x + b.w / 2 - w / 2) - cx, y = this.ground - b.h - 13 - cy;
      s.box(x, y, w, 9, back); s.box(x, y + 8, w, 1, this.pal.tone(b.plan.paint[1])); drawText(s, text, x + 3, y + 2, b.plan.paint[0], { font: 'tiny' });
    }
  }

  /** One complete frame. */
  draw(s, view = {}) {
    const v = { x: 0, y: 0, t: 0, ...view };
    v.x = Math.round(v.x); v.y = Math.round(v.y);
    this.drawBack(s, v); this.drawAir(s, v);
    if (this.unlocked('fireworks') || v.fireworks) drawFireworks(s, this.W, this.ground, v.t, this.pal, Math.round(v.x * .2));
    v.behind?.(s, v); this.drawTowers(s, v); v.beforeFront?.(s, v); this.drawFront(s, v); this.drawWater(s, v); this.drawWeather(s, v);
    if (v.labels) this.drawLabels(s, v);
    if (v.caption) drawText(s, fitText(v.caption, s.w - 16), 8, s.h - 13, rgb('#ffffff'), { shadow: rgb('#0a1028') });
    return s;
  }

  /** Building or landmark under a world position. */
  hit(x, y) {
    for (const b of this.buildings) if (b.h && x >= b.x - 2 && x <= b.x + b.w + 2 && y <= this.ground + 2 && y >= this.ground - b.h - 14) return { type: 'building', building: b };
    for (const m of this.marks) if (this.unlocked(m.mark) && x >= m.x && x <= m.x + m.w && y <= this.ground && y >= this.ground - this.markSprites[m.mark].h) return { type: 'landmark', mark: m };
    return null;
  }
}
