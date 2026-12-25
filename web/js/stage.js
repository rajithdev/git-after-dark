// The living canvas. Owns the camera, the frame loop and pointer input for one city.
import { Surface } from '../src/pixels.js';
import { City } from '../src/city.js';
import { lastDay } from '../src/history.js';
import { milestoneIds } from '../src/insights.js';
import { drawCranes, drawUfo, drawKaiju, drawFish } from '../src/visitors.js';

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Stage {
  constructor(canvas, { onHover = () => {}, onPick = () => {}, onDay = () => {}, tall = .74, autoplay = true } = {}) {
    Object.assign(this, { canvas, onHover, onPick, onDay, tall, autoplay });
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.options = { theme: 'twilight', hour: 0, weather: 'auto', labels: false, cycle: false };
    this.cam = { x: 0, y: 0, z: 1 }; this.goal = null; this.time = 20; this.grow = 1; this.touched = false; this.hover = null; this.pinned = null;
    this.extras = {}; this.loading = false; this.speed = 1; this.peak = 0; this.visible = true; this.cost = 6; this.last = 0;
    this.still = motion.matches;
    motion.addEventListener('change', () => { this.still = motion.matches; this.wake(); });
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.wake(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.wake());
    this.input();
  }

  /** Whole device pixels per art pixel, so the grid stays crisp on every screen. */
  measure() {
    const box = this.canvas.parentElement, w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight), dpr = window.devicePixelRatio || 1;
    const unit = Math.max(1, Math.min(Math.round(h * dpr / 262), Math.max(1, Math.floor(w * dpr / 215))));
    return { w, h, scale: unit / dpr, W: Math.ceil(w * dpr / unit), H: Math.ceil(h * dpr / unit) };
  }
  resize() {
    const next = this.measure();
    if (this.box && next.W === this.box.W && next.H === this.box.H && next.scale === this.box.scale) return;
    this.box = next;
    if (this.data) { const x = this.center(); this.build(); this.cam.x = this.limitX(x - this.viewW / 2); this.paint(); }
  }
  get viewW() { return this.box.W / this.cam.z; }
  get viewH() { return this.box.H / this.cam.z; }
  center() { return this.cam.x + (this.box ? this.viewW / 2 : 0); }
  limitX(x) { return clamp(x, 0, Math.max(0, this.city.W - this.viewW)); }
  limitY(y) { return clamp(y, 0, Math.max(0, this.box.H - this.viewH)); }

  build() {
    const { theme, hour, weather } = this.options, day = this.day;
    this.city = new City(this.data, { theme, hour, weather, width: this.box.W, height: this.box.H, tall: this.tall, limit: 24, milestones: milestoneIds(this.data), peak: this.peak });
    if (day !== undefined && day !== null && day < this.city.end) this.city.setDay(day);
  }
  /** Lower the current city, then raise the next one in its place. */
  async show(data, { peak = 0, instant = false } = {}) {
    const token = this.token = {};
    this.loading = false;
    if (this.data && !instant && !this.still) await this.tween(this.grow, 0, 420, token);
    if (this.token !== token) return;
    this.stop(); this.data = data; this.day = null; this.peak = peak; this.pinned = this.hover = null; this.extras = {};
    if (!this.box) this.box = this.measure();
    this.cam.z = 1; this.cam.y = 0; this.goal = null; this.touched = false;
    this.build(); this.cam.x = this.limitX((this.city.W - this.viewW) / 2); this.shake = null;
    if (instant || this.still) this.grow = 1; else await this.tween(0, 1, 1500, token);
    this.wake();
  }
  /** One tween at a time. A newer one settles the older one, so nobody waits forever. */
  tween(from, to, ms, token) {
    this.settle?.();
    return new Promise(done => {
      const start = performance.now(), finish = () => { clearTimeout(timer); this.ease = this.settle = null; done(); };
      this.settle = finish;
      this.ease = now => { const k = clamp((now - start) / ms, 0, 1); this.grow = from + (to - from) * k; if (k >= 1 || this.token !== token) finish(); };
      const timer = setTimeout(() => { if (this.token === token) this.grow = to; finish(); }, ms + 400); // hidden tabs do not get frames
      this.wake();
    });
  }
  async construct() { const token = this.token = {}; if (!this.still) await this.tween(this.grow, 0, 420, token); if (this.token === token) { this.grow = 0; this.loading = true; this.wake(); } }
  set(options) {
    const old = this.options, next = this.options = { ...old, ...options };
    if (!this.city) return;
    if (next.weather !== old.weather) this.city.weather = next.weather;
    if (next.theme !== old.theme || next.hour !== old.hour) this.city.setTheme(next.theme, next.hour);
    if (next.theme !== old.theme && this.city.buildings) this.city.setDay(this.city.day);
    this.wake();
  }

  // ---- Timeline ----
  setDay(day) { if (!this.city) return; this.day = day; this.city.setDay(day); this.onDay(day, this.city.state); this.wake(); }
  play() {
    if (!this.city || this.data.still || this.data.rows.length < 2) return;
    const start = this.data.rows[0][0], end = lastDay(this.data);
    if (this.city.day >= end) this.setDay(start);
    this.playing = { at: this.city.day, end, rate: (end - start) / 13 };
    this.wake();
  }
  stop() { this.playing = null; }

  // ---- Frames ----
  wake() { if (!this.frame && this.visible && !document.hidden) { this.previous = performance.now(); this.frame = requestAnimationFrame(now => this.tick(now)); } }
  tick(now) {
    this.frame = 0;
    if (!this.city || !this.visible || document.hidden) return;
    // Thirty frames a second suits pixel art. Slow devices drop to twenty.
    const gap = this.cost > 20 ? 48 : 31;
    if (now - this.last >= gap) {
      const dt = Math.min(.1, (now - this.previous) / 1000); this.previous = now; this.last = now;
      if (!this.still) this.time += dt;
      this.ease?.(now);
      if (this.options.cycle && !this.still) { this.hourly = (this.hourly ?? this.options.hour) + dt * .2; const step = Math.floor(this.hourly * 6) / 6 % 24; if (step !== this.options.hour) { this.options.hour = step; this.city.setTheme(this.options.theme, step).setDay(this.city.day); this.onHour?.(step); } } else this.hourly = undefined;
      if (this.playing) {
        const p = this.playing; p.at = Math.min(p.end, p.at + p.rate * this.speed * dt);
        const day = Math.floor(p.at); if (day !== this.city.day) { this.day = day; this.city.setDay(day); this.onDay(day, this.city.state); }
        if (p.at >= p.end) { this.playing = null; this.onDay(p.end, this.city.state, true); }
      }
      this.move(dt);
      const begin = performance.now(); this.paint(); this.cost = this.cost * .9 + (performance.now() - begin) * .1;
    }
    if (!this.still || this.goal || this.ease || this.playing) this.frame = requestAnimationFrame(n => this.tick(n));
  }
  move(dt) {
    const { cam } = this;
    if (this.goal) {
      const k = this.still ? 1 : 1 - Math.exp(-dt * 9), g = this.goal;
      const z = cam.z + (g.z - cam.z) * k, done = Math.abs(g.z - z) < .004 && Math.abs(g.x - this.center()) < .3;
      cam.z = done ? g.z : z;
      const cx = this.fx + (g.x - this.fx) * k; this.fx = cx; const cy = this.fy + (g.y - this.fy) * k; this.fy = cy;
      cam.x = this.limitX((done ? g.x : cx) - this.viewW / 2); cam.y = this.limitY((done ? g.y : cy) - this.viewH / 2);
      if (done || cam.x === 0 && g.x < this.viewW / 2 && Math.abs(g.z - z) < .004) this.goal = null;
    } else if (!this.touched && !this.still && this.autoplay && this.city.W > this.viewW + 4 && !this.loading) {
      const room = this.city.W - this.viewW; this.shake ??= Math.asin(clamp(cam.x / room * 2 - 1, -1, 1)) - this.time * .05;
      cam.x = room * (.5 + .5 * Math.sin(this.time * .05 + this.shake));
    }
  }
  /** Zoom and centre on a point in the world. */
  look(x, y, z) { this.touched = true; this.fx = this.center(); this.fy = this.cam.y + this.viewH / 2; this.goal = { x, y, z: clamp(z, 1, 5) }; this.wake(); }
  zoom(step) { this.look(this.center(), this.cam.z <= 1 ? this.city.ground - 60 : this.cam.y + this.viewH / 2, (this.goal?.z ?? this.cam.z) * step); }
  focus(id) { const b = this.city.buildings.find(b => b.id === id); if (b) this.look(b.x + b.w / 2, this.city.ground - b.h / 2 + 10, Math.max(1.6, Math.min(3, this.box.H * .62 / (b.h + 40)))); }

  paint() {
    if (!this.city) return;
    const { cam, box, canvas, city, options } = this, w = Math.ceil(this.viewW) + 1, h = Math.ceil(this.viewH) + 1, vw = Math.min(w, city.W + 1), vh = h;
    if (!this.surface || this.surface.w !== vw || this.surface.h !== vh) { this.surface = new Surface(vw, vh); canvas.width = vw; canvas.height = vh; this.image = new ImageData(this.surface.bytes(), vw, vh); }
    const s = this.surface, x = Math.floor(cam.x), y = Math.floor(cam.y), size = box.scale * cam.z, t = this.time, now = new Date();
    const view = { x, y, t, grow: this.grow, hover: this.hover ?? this.pinned, labels: options.labels && this.grow === 1, still: this.still, fireworks: this.extras.party > t, clock: this.extras.clock ? now.getHours() + now.getMinutes() / 60 : 10.15 };
    if (this.extras.kaiju !== undefined) { const age = t - this.extras.kaiju; if (age > 26) delete this.extras.kaiju; else view.behind = surface => drawKaiju(surface, Math.round(-60 + age * (city.W + 140) / 26) - x, city.ground - y, t, city.pal); }
    if (this.loading) view.beforeFront = surface => drawCranes(surface, city.W, city.ground - y, t, city.pal, -x);
    city.draw(s, view);
    if (this.extras.ufo !== undefined) { const age = t - this.extras.ufo; if (age > 9) delete this.extras.ufo; else drawUfo(s, Math.round(city.moon[0] - 90 + Math.min(age, 2) * 45 - Math.max(0, age - 6) * 150) - x, Math.round(city.moon[1] + 46 - Math.max(0, age - 6) * 40) - y, age, city.ground - y, city.pal); }
    for (const f of this.extras.fish || []) if (t - f.t < 1.1) drawFish(s, f.x - x, f.y - y, t - f.t, city.pal);
    this.ctx.putImageData(this.image, 0, 0);
    canvas.style.width = vw * size + 'px'; canvas.style.height = vh * size + 'px';
    canvas.style.transform = `translate(${-(cam.x - x) * size}px,${-(cam.y - y) * size}px)`;
  }

  /** World position to CSS pixels inside the stage. */
  toScreen(x, y) { const size = this.box.scale * this.cam.z; return [(x - this.cam.x) * size, (y - this.cam.y) * size]; }
  toWorld(event) { const r = this.canvas.parentElement.getBoundingClientRect(), size = this.box.scale * this.cam.z; return [(event.clientX - r.left) / size + this.cam.x, (event.clientY - r.top) / size + this.cam.y]; }

  input() {
    const { canvas } = this, pointers = new Map();
    let start = null, pinch = null;
    canvas.addEventListener('pointerdown', e => {
      if (!this.city || e.button) return;
      pointers.set(e.pointerId, e); start = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false };
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: this.cam.z }; }
    });
    addEventListener('pointermove', e => {
      if (!this.city) return;
      if (pointers.has(e.pointerId)) {
        pointers.set(e.pointerId, e);
        if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()], mid = this.center(); this.cam.z = clamp(pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, 1, 5); this.cam.x = this.limitX(mid - this.viewW / 2); this.cam.y = this.limitY(this.city.ground - 50 - this.viewH / 2); this.touched = true; start.moved = true; this.goal = null; this.wake(); return; }
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (!start.moved && Math.hypot(dx, dy) < 5) return;
        start.moved = this.touched = true; this.goal = null; const size = this.box.scale * this.cam.z;
        this.cam.x = this.limitX(start.cx - dx / size); this.cam.y = this.limitY(start.cy - dy / size); canvas.classList.add('dragging'); this.wake(); this.onHover(null); return;
      }
      if (e.pointerType === 'mouse' && e.target === canvas) { const hit = this.hitAt(e), id = hit?.building?.id ?? null; if (hit?.building?.id !== this.hoverHit?.building?.id || hit?.mark !== this.hoverHit?.mark) { this.hover = id; this.hoverHit = hit; canvas.style.cursor = hit ? 'pointer' : ''; this.onHover(hit); this.wake(); } }
    });
    const up = e => { if (!pointers.delete(e.pointerId)) return; canvas.classList.remove('dragging'); if (pointers.size < 2) pinch = null; if (!start.moved && e.type === 'pointerup') this.click(e); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => { if (this.hover !== null || this.hoverHit) { this.hover = this.hoverHit = null; this.onHover(null); this.wake(); } });
    canvas.addEventListener('dblclick', e => { const [x, y] = this.toWorld(e); this.look(x, y, this.cam.z < 2 ? 2.4 : 1); });
    // Plain scrolling still scrolls the page. Pinch or ctrl + wheel zooms.
    canvas.addEventListener('wheel', e => { if (!this.city) return; if (e.ctrlKey || e.metaKey) { e.preventDefault(); const [x, y] = this.toWorld(e); this.look(x, y, this.cam.z * Math.exp(-e.deltaY * .01)); } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && this.city.W > this.viewW) { e.preventDefault(); this.touched = true; this.goal = null; this.cam.x = this.limitX(this.cam.x + e.deltaX / this.box.scale / this.cam.z); this.wake(); } }, { passive: false });
    canvas.addEventListener('keydown', e => {
      const step = { ArrowLeft: -40, ArrowRight: 40 }[e.key];
      if (step) { this.look(clamp((this.goal?.x ?? this.center()) + step, this.viewW / 2, this.city.W - this.viewW / 2), this.cam.y + this.viewH / 2, this.cam.z); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') this.zoom(1.5); else if (e.key === '-') this.zoom(1 / 1.5); else if (e.key === '0') this.look(this.city.W / 2, 0, 1);
    });
  }
  hitAt(e) { if (this.loading || this.grow < 1) return null; const [x, y] = this.toWorld(e); return this.city.hit(x, y); }
  click(e) {
    const [x, y] = this.toWorld(e), { city, extras } = this, hit = this.hitAt(e);
    if (hit) { this.pinned = hit.building ? (this.pinned === hit.building.id ? null : hit.building.id) : null; if (hit.mark?.mark === 'clock') extras.clock = !extras.clock; if (hit.mark?.mark === 'skyscraper') this.party(6); this.onPick(this.pinned === null && hit.building ? null : hit); }
    else if (Math.hypot(x - city.moon[0], y - city.moon[1]) < 22) { extras.moon = (extras.moon || 0) + 1; if (extras.moon >= 3) { extras.moon = 0; extras.ufo = this.time; } }
    else { if (y > city.water + 4) (extras.fish = (extras.fish || []).filter(f => this.time - f.t < 2)).push({ x: Math.round(x), y: Math.round(Math.max(y, city.water + 14)), t: this.time }); this.pinned = null; this.onPick(null); }
    this.wake();
  }
  party(seconds = 14) { this.extras.party = this.time + seconds; this.wake(); }
  kaiju() { this.extras.kaiju = this.time; this.wake(); }
}
