// Animated SVG for READMEs. GitHub strips scripts and blocks outside files, so this uses only
// rectangles and inline CSS: no fonts, no images, no data URIs.
import { Surface, toHex, rgb, mix } from './pixels.js';
import { City } from './city.js';
import { drawText, fitText } from './font.js';
import { drawTrain, drawCar, drawPlane, drawMeteor, TRAIN_LENGTH } from './traffic.js';
import { drawSparkle } from './scenery.js';
import { drawSpaceStation, landmarkMotion } from './landmarks.js';
import { noise } from './random.js';

export const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '');

/** Merge a surface into as few rectangles as a greedy pass finds, one path per colour. */
export function trace(surface, skip = 0) {
  const { w, h, px } = surface, open = new Map(), paths = new Map(), done = r => { if (!paths.has(r.c)) paths.set(r.c, []); paths.get(r.c).push(r); };
  for (let y = 0; y <= h; y++) {
    const next = new Map();
    if (y < h) for (let x = 0; x < w;) {
      const c = px[y * w + x], from = x;
      while (x < w && px[y * w + x] === c) x++;
      if (!c || c === skip) continue;
      const key = from + ',' + x + ',' + c, run = open.get(key);
      if (run) { run.h++; next.set(key, run); open.delete(key); } else next.set(key, { x: from, y, w: x - from, h: 1, c });
    }
    open.forEach(done);
    open.clear(); next.forEach((r, k) => open.set(k, r));
  }
  let out = '';
  for (const [c, rects] of paths) {
    let d = '', px0 = 0, py0 = 0;
    for (const r of rects) { const dx = r.x - px0, dy = r.y - py0; d += 'm' + dx + (dy < 0 ? '' : ' ') + dy + 'h' + r.w + 'v' + r.h + 'h-' + r.w + 'z'; px0 = r.x; py0 = r.y; }
    out += '<path fill="' + toHex(c) + '" d="M0 0' + d + '"/>';
  }
  return out;
}

/** Render a city to a self-contained SVG string. */
export function renderSVG(data, { theme = 'twilight', width = 600, height = 224, scale = 3, labels = false, caption = '', transparent = false, milestones = [], hour = 0, limit = 10, weather = 'auto', animate = true, day } = {}) {
  const city = new City(data, { theme, width, height, hour, limit, milestones, weather, wide: false });
  if (day !== undefined) city.setDay(day);
  const { W, H, water, ground, pal, pal: { p, dark } } = city, css = [], sheet = () => new Surface(W, H), at = { x: 0, y: 0, t: 0 };
  const layer = draw => { const s = sheet(); draw(s); return trace(s); };
  const group = (cls, body, style = '') => body ? `<g class="${cls}"${style ? ` style="${style}"` : ''}>${body}</g>` : '';
  let body = '', ids = 0;

  if (!transparent) {
    // Smooth sky from one gradient keeps the file small; everything on top is hard pixels.
    const stops = p.slice(0, 5).map((c, i) => `<stop offset="${[0, 31, 55, 76, 94][i]}%" stop-color="${toHex(c)}"/>`).join('');
    body += `<defs><linearGradient id="s" x2="0" y2="1">${stops}</linearGradient></defs><path fill="url(#s)" d="M0 0h${W}v${water}H0z"/>`;
    const back = sheet(), flat = 1; // `flat` marks sky pixels so tints have something to land on and tracing can skip them
    back.px.fill(flat);
    const rand = (i, k) => noise(i, k, 1097);
    if (dark > .25) for (let i = 0, n = Math.round(W * water * .0019 * dark); i < n; i++) back.box(rand(i, 1) * W, rand(i, 2) ** 1.5 * water * .62, 1, 1, [p[5], p[9], p[10], p[5]][Math.floor(rand(i, 3) * 4)]);
    const view = { ...at, birds: false }, keep = city.sky, stars = city.stars; // reuse the live renderer without its sky or twinkles
    city.sky = new Surface(1, 1); city.stars = [];
    const clouds = city.clouds; if (animate) city.clouds = [];
    const tint = back.tint, glow = new Map();
    back.tint = function (x, y, w, h, color, alpha) { if (this.get(x, y) === flat) { if (alpha > .05) { const key = toHex(color) + '|' + Math.round(alpha * 20) / 20; if (!glow.has(key)) glow.set(key, sheet()); glow.get(key).box(x, y, w, h, color); } } else tint.call(this, x, y, w, h, color, alpha); };
    const far = city.far, backdrop = city.backdrop; city.far = [0, 1, 2].map(() => new Surface(1, 1)); city.backdrop = new Surface(1, 1);
    city.drawBack(back, view);
    for (const [key, s] of glow) body += `<g opacity="${key.split('|')[1]}">${trace(s)}</g>`;
    body += trace(back, flat);
    if (animate) for (const c of clouds) { const drift = 14 + c.x % 13, s = trace(c.surface); css.push(`.c${++ids}{animation:d${ids} ${Math.round(drift / c.speed * 2)}s ease-in-out infinite alternate}@keyframes d${ids}{to{transform:translate(${drift}px,0)}}`); body += `<g transform="translate(${c.x - 40} ${c.y})">${group('c' + ids, s)}</g>`; }
    Object.assign(city, { sky: keep, stars, clouds, far, backdrop });
    stars.forEach((star, i) => { body += group('k', layer(s => drawSparkle(s, star.x, star.y, star.big, 1, p)), `animation-delay:-${(star.phase * .7 + i % 3 * .4).toFixed(1)}s`); });
    if (animate && dark > .5) { css.push(`.m{opacity:0;animation:m 11s linear infinite}@keyframes m{0%{opacity:0;transform:translate(0,0)}1%{opacity:1}7%{opacity:1}9%,to{opacity:0;transform:translate(-130px,65px)}}`); body += group('m', layer(s => drawMeteor(s, W * .62, water * .1, 15, p))) + group('m', layer(s => drawMeteor(s, W * .33, water * .06, 11, p)), 'animation-delay:-5.7s'); }
    body += layer(s => { s.blit(backdrop, 0, 0); far.forEach(f => s.blit(f, 0, 0)); });
    if (animate) {
      if (city.unlocked('space')) { css.push(`.o{animation:o 90s linear infinite}@keyframes o{to{transform:translate(${W + 60}px,-8px)}}`); body += group('o', trace(shifted(s => drawSpaceStation(s, 20, 12, 0, pal), 40, 26)), 'animation-delay:-27s').replace('<g class="o"', `<g transform="translate(-40 ${Math.round(water * .1) - 12})"><g class="o"`) + '</g>'; }
      css.push(`.a{animation:a ${Math.round(W / 15)}s linear infinite}@keyframes a{to{transform:translate(${W + 60}px,-7px)}}`);
      body += `<g transform="translate(-30 ${Math.round(water * .26)})">${group('a', trace(shifted(s => drawPlane(s, 2, 8, .1, pal), 20, 16)), `animation-delay:-${Math.round(W / 34)}s`)}</g>`;
    }
  }

  // Towers. Each has a title so browsers can show it on hover when the SVG is opened directly.
  const mark = (s, m, t) => landmarkMotion(s, m.mark, m.x, ground, t, pal, 10.15);
  body += layer(s => { s.kilo = 0; city.marks.filter(m => city.unlocked(m.mark)).forEach(m => { const sprite = city.markSprites[m.mark]; s.blit(sprite, m.x, ground - sprite.h, ground); if (m.mark === 'clock' || m.mark === 'wheel') mark(s, m, 0); }); });
  for (const b of city.buildings) {
    if (!b.h) continue;
    const sprite = city.sprite(b), s = sheet(), count = sprite.windows.length;
    s.blit(sprite.surface, b.x - sprite.ox, ground - b.h - sprite.oy, ground);
    body += `<g data-area="${b.id}"><title>${escape(b.area.name)}: ${b.area.count.toLocaleString('en-US')} commits</title>${trace(s)}`;
    if (animate) {
      // Three overlapping window sets per tower blink at different rates.
      for (let k = 0; k < 2 && count > 8; k++) body += group('w', layer(l => { for (let i = 0; i < 3; i++) { const [x, y, w, h, c] = sprite.windows[Math.floor(noise(b.id, k, i) * count)]; l.box(b.x + x, ground + y, w, h, c); } }), `animation-delay:-${(noise(b.id, k) * 9).toFixed(1)}s`);
      if (sprite.beacons.length) body += group('b', layer(l => { for (const [x, y] of sprite.beacons) l.box(b.x + x - 1, ground + y, 3, 2, p[8]); }), `animation-delay:-${(noise(b.id, 7) * 2).toFixed(1)}s`);
    }
    body += '</g>';
  }
  body += layer(s => { s.blit(city.near, 0, 0); s.blit(city.street, 0, 0); });
  if (animate) {
    css.push(`.t{animation:t ${Math.round((W + 300) / 34)}s linear infinite}@keyframes t{from{transform:translate(-${TRAIN_LENGTH + 40}px,0)}to{transform:translate(${W + 140}px,0)}}`);
    body += group('t', trace(shifted(s => drawTrain(s, 0, water - 20, pal), TRAIN_LENGTH + 2, H)), `animation-delay:-${Math.round((W + 300) / 34 * .6)}s`);
    css.push(`@keyframes r{from{transform:translate(-20px,0)}to{transform:translate(${W + 20}px,0)}}@keyframes l{from{transform:translate(${W + 20}px,0)}to{transform:translate(-20px,0)}}`);
    city.cars((car, x) => { const time = (W + 40) / car.speed, gone = car.dir > 0 ? (x + 20) / (W + 40) : 1 - (x + 20) / (W + 40); body += `<g style="animation:${car.dir > 0 ? 'r' : 'l'} ${time.toFixed(1)}s linear -${(gone * time).toFixed(1)}s infinite">${trace(shifted(s => drawCar(s, 0, water - (car.dir > 0 ? 4 : 8), car, pal), 18, H))}</g>`; }, 0);
  } else body += layer(s => { city.cars((car, x) => drawCar(s, x, water - (car.dir > 0 ? 4 : 8), car, pal), 0); for (const [x, dir] of city.trains(0)) drawTrain(s, x, water - 20, pal, dir); });

  if (!transparent) {
    // Three interleaved sets of reflections cross-fade into a slow shimmer.
    const seaBase = sheet(); seaBase.blit(city.sea, 0, 0);
    body += trace(seaBase);
    for (let set = 0; set < 3; set++) body += group('u', layer(s => { for (const k of city.streaks(0)) if (k.set === set) s.box(k.x, k.y, k.w, 1, mix(city.sea.get(Math.max(0, Math.min(W - 1, k.x)), k.y), k.color, k.alpha)); }), `animation-delay:-${set * 2}s`);
    const kind = city.rain();
    if (animate && kind !== 'clear') {
      const rain = kind === 'rain';
      css.push(`.f{animation:f ${rain ? 1.1 : 14}s linear infinite}.g{animation:f ${rain ? 1.6 : 22}s linear infinite}@keyframes f{from{transform:translate(0,-${H}px)}to{transform:translate(${rain ? '-24px,0' : '6px,0'})}}`);
      ['f', 'g'].forEach((cls, deep) => { const half = new Surface(W + 30, H); for (let i = 0; i < W * H / (rain ? 1300 : 900); i++) half.box(noise(i, deep, 1) * (W + 24), noise(i, deep, 2) * (H - 6), rain || deep ? 1 : 2, rain ? 5 - deep * 2 : deep ? 1 : 2, deep ? mix(p[5], p[10], rain ? .12 : .6) : rain ? mix(p[5], p[10], .4) : p[10]); const d = trace(half); body += group(cls, d + `<g transform="translate(0 ${H})">${d}</g>`); });
    }
  }
  if (labels) body += layer(s => city.drawLabels(s, at));
  if (caption && !transparent) body += layer(s => drawText(s, fitText(caption, W - 16), 8, H - 13, rgb('#ffffff'), { shadow: rgb('#0a1028') }));

  const tall = transparent ? water : H; // no sky and no sea, so end at the quay
  const about = `Pixel-art skyline of ${data.name}. ${city.buildings.filter(b => b.h).slice(0, 5).map(b => `${b.area.name} ${b.area.count.toLocaleString('en-US')} commits`).join(', ')}.`;
  // Motion is opt-in through the media query, so reduced-motion readers get a still picture.
  const style = animate ? `<style>.m,.w,.b{opacity:0}@media(prefers-reduced-motion:no-preference){.k{animation:k 4s steps(3) infinite}@keyframes k{50%{opacity:.15}}.w{animation:w 9s steps(1) infinite}@keyframes w{0%{opacity:0}40%{opacity:1}75%{opacity:0}}.b{animation:b 2s steps(1) infinite}@keyframes b{0%{opacity:0}60%{opacity:1}}.u{animation:u 6s steps(6) infinite}@keyframes u{50%{opacity:.25}}${css.join('')}}</style>` : '';
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${tall}" width="${W * scale}" height="${tall * scale}" shape-rendering="crispEdges" role="img" aria-label="${escape(about)}">${style}${body}</svg>`, city };
}

function shifted(draw, w, h) { const s = new Surface(w, h); draw(s); return s; }