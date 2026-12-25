import { rgb, mix, channels, pack, dither } from './pixels.js';

// `night` keeps the slot order of the original palettes:
//   0-4 sky from zenith to horizon, 5-7 distant layers back to front, 8 deep water, 9 accent light, 10 brightest light.
// `dawn`, `day` and `dusk` replace the five sky slots through the day.
const definitions = [
  { id: 'twilight', name: 'Twilight', note: 'The original dusk',
    night: ['#0b1037', '#282272', '#6844b9', '#d66bb6', '#ffad8b', '#7761bc', '#493da0', '#272067', '#13133f', '#ffb3cb', '#fdf5db'],
    dawn: ['#2b2a6b', '#6a4fa8', '#c77fb8', '#ffb09c', '#ffe3b0'], day: ['#4a7fd4', '#6ea3e6', '#9cc4f0', '#c9def5', '#f3ecdf'], dusk: ['#1c1a55', '#4a2f8f', '#9c4fb0', '#f07f9e', '#ffc58a'],
    moon: 'crescent' },
  { id: 'midnight-tokyo', name: 'Midnight Tokyo', note: 'Neon signs under a full moon',
    night: ['#050820', '#0b1440', '#1b2566', '#443c92', '#a0569c', '#35408c', '#232d6c', '#161e4e', '#0a0f2c', '#ff6fa8', '#fff2cf'],
    dawn: ['#1d2558', '#4c4a90', '#a56fa5', '#f0a097', '#ffdcae'], day: ['#3d7cc9', '#67a0dd', '#97c1ea', '#c4dbf0', '#f1eadf'], dusk: ['#121642', '#33297a', '#83409a', '#e8638f', '#ffa978'],
    moon: 'full', backdrop: 'tokyo', signs: 3, clouds: .7 },
  { id: 'cyberpunk', name: 'Cyberpunk', note: 'Acid rain, holograms, magenta haze',
    night: ['#0a0420', '#1f0a48', '#560f7c', '#b81b8a', '#ff5f7e', '#4d2a94', '#33196d', '#1f0f4b', '#0c0724', '#1df2ff', '#f1fbff'],
    dawn: ['#24104f', '#5f1d86', '#b0409a', '#ff7f92', '#ffd08f'], day: ['#4b3f9c', '#7a5fc0', '#b57fd0', '#eda4cf', '#ffd9c7'], dusk: ['#170833', '#451069', '#98158a', '#f53d7d', '#ff9a6b'],
    moon: 'none', backdrop: 'mega', signs: 4, weather: 'rain', clouds: 1, haze: '#b81b8a' },
  { id: 'aurora', name: 'Aurora', note: 'Northern lights over dark pines',
    night: ['#04101f', '#08283f', '#0f4f5e', '#1f8478', '#8fdcae', '#27667e', '#184a62', '#0f3047', '#071c2e', '#91ffda', '#ffffdf'],
    dawn: ['#1a3a5c', '#3c6f8a', '#79b0a8', '#c9dfae', '#ffeec0'], day: ['#3f8fc4', '#6bb3d6', '#9fd2e0', '#cfe9e4', '#f6f3df'], dusk: ['#0d2340', '#1f4f6b', '#3f8f8f', '#9fcf9f', '#ffe0a0'],
    moon: 'small', backdrop: 'pines', aurora: true, clouds: .3 },
  { id: 'sunset', name: 'Sunset', note: 'The last ten minutes of golden hour',
    night: ['#2a1a5e', '#6b2d7b', '#c8456f', '#f77f5c', '#ffd07a', '#a8497b', '#743168', '#472150', '#261238', '#ffb35c', '#fff0c2'],
    dawn: ['#4a3f8f', '#96609f', '#e58a90', '#ffb98a', '#ffe9b0'], day: ['#4f8fd0', '#86b6e0', '#bcd6ea', '#f0e2cf', '#ffe9b8'], dusk: ['#3a2069', '#86357a', '#dd5a68', '#ff9a5c', '#ffe08a'],
    moon: 'sun', clouds: 1, birds: true },
  { id: 'winter', name: 'Winter', note: 'Fresh snow on every roof',
    night: ['#0a1530', '#152c56', '#2f5585', '#7093b8', '#c6d8ea', '#5f7ea8', '#41608d', '#293f64', '#12203c', '#ffd9a0', '#ffffff'],
    dawn: ['#3a4f7f', '#7186ae', '#b3b6d0', '#f0cfc8', '#fff0dc'], day: ['#6f9fd0', '#96bbde', '#bdd5ea', '#dde9f3', '#ffffff'], dusk: ['#1b2a55', '#44538a', '#8a80ae', '#e0a3a8', '#ffd9b8'],
    moon: 'full', backdrop: 'peaks', weather: 'snow', snow: true, clouds: .6 },
  { id: 'monochrome', name: 'Monochrome', note: 'Silver print, one light at a time',
    night: ['#09090b', '#151518', '#27272c', '#43434b', '#7d7d88', '#55555f', '#3a3a42', '#25252b', '#111114', '#c9c9d2', '#ffffff'],
    dawn: ['#3a3a40', '#62626a', '#8f8f98', '#bcbcc4', '#e8e8ec'], day: ['#8a8a92', '#a6a6ae', '#c2c2c9', '#dadadf', '#f2f2f4'], dusk: ['#1c1c20', '#36363c', '#5c5c65', '#92929c', '#cfcfd6'],
    moon: 'crescent', clouds: .8, grey: true },
  { id: 'retro', name: 'Retro 8-bit', note: 'Sixteen colours and not one more',
    night: ['#000000', '#1d2b53', '#1d2b53', '#7e2553', '#ff77a8', '#83769c', '#5f574f', '#1d2b53', '#1d2b53', '#ffa300', '#fff1e8'],
    dawn: ['#1d2b53', '#83769c', '#ff77a8', '#ffccaa', '#fff1e8'], day: ['#29adff', '#29adff', '#29adff', '#c2c3c7', '#fff1e8'], dusk: ['#1d2b53', '#7e2553', '#ff004d', '#ffa300', '#ffec27'],
    moon: 'full', clouds: .6, coarse: true,
    // PICO-8's public palette, released as CC-0.
    limit: ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa'] },
  { id: 'ember', name: 'Ember', note: 'City lights through warm smoke',
    night: ['#220f33', '#602151', '#bd4061', '#ff785a', '#ffdf94', '#c2536b', '#792953', '#471a41', '#251231', '#ffbd82', '#ffedb9'],
    dawn: ['#4a2f5c', '#8f4f70', '#d97f78', '#ffb080', '#ffe6a8'], day: ['#7f8fc0', '#b0b0cc', '#dcc8c8', '#f7dcc0', '#fff0c8'], dusk: ['#2d1238', '#74264f', '#cf4a5a', '#ff8a5a', '#ffe59a'],
    moon: 'crescent' }
];

export const themes = Object.fromEntries(definitions.map(t => [t.id, t]));
export const themeList = definitions;

const aliases = new Map([['tokyo', 'midnight-tokyo'], ['8-bit', 'retro'], ['8bit', 'retro'], ['retro-8bit', 'retro'], ['retro-8-bit', 'retro'], ['mono', 'monochrome']]);
/** Accepts 'Midnight Tokyo', 'midnight-tokyo' or 'MIDNIGHT_TOKYO'. Returns an id or null. */
export function themeId(name) {
  const id = String(name).trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (Object.hasOwn(themes, id)) return id;
  return aliases.get(id) || null;
}

// The ten hand-mixed paints from the first release, used when a language is unknown.
export const paints = [
  ['#ac90ff', '#6447cb', '#342974'], ['#ff82b7', '#c0478c', '#582052'], ['#60deff', '#2682d9', '#1a3f77'], ['#ffb469', '#e36662', '#632552'],
  ['#83f1d4', '#2e9ba8', '#194970'], ['#e686ff', '#9e53c9', '#432976'], ['#ffe091', '#d48866', '#653453'], ['#8eacff', '#4f65d9', '#2e307d'],
  ['#ff89a0', '#cd4b7f', '#622153'], ['#8ae5ff', '#4484ca', '#263970']
];

function toHsl(hex) {
  const [r, g, b] = channels(rgb(hex)).map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
function fromHsl(h, s, l) {
  h = (h + 360) % 360;
  const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return pack(f(0), f(8), f(4));
}
/** Turn any brand colour into a light, mid and dark paint that sits well at night. Shadows lean towards violet. */
export function paintFrom(hex) {
  const [h, s, l] = toHsl(hex), grey = s < .12;
  const sat = grey ? .16 : Math.min(.95, .5 + s * .5), hue = grey ? 230 : h;
  const towards = (from, to, t) => from + ((to - from + 540) % 360 - 180) * t;
  return [fromHsl(hue, sat, grey ? .8 : .72 + (l > .7 ? .06 : 0)), fromHsl(towards(hue, 265, .1), sat * .78, .5), fromHsl(towards(hue, 265, .32), sat * .55, .24)];
}

const snapCache = new Map();
function snapper(limit) {
  const key = limit.join();
  if (!snapCache.has(key)) {
    const colors = limit.map(rgb), known = new Map();
    snapCache.set(key, c => {
      if (!c) return 0;
      let best = known.get(c);
      if (best === undefined) {
        const [r, g, b] = channels(c);
        let score = Infinity;
        for (const p of colors) {
          const [x, y, z] = channels(p), m = (r + x) / 2;
          const d = (2 + m / 256) * (r - x) ** 2 + 4 * (g - y) ** 2 + (2 + (255 - m) / 256) * (b - z) ** 2;
          if (d < score) { score = d; best = p; }
        }
        known.set(c, best);
      }
      return best;
    });
  }
  return snapCache.get(key);
}

/** Hour 0-24 to how dark it is (1 = night) and the five sky colours. */
function sky(theme, hour) {
  const night = theme.night.slice(0, 5);
  const keys = [[0, night], [4.5, night], [6.3, theme.dawn], [8.5, theme.day], [16.5, theme.day], [18.8, theme.dusk], [20.5, night], [24, night]];
  const i = Math.max(1, keys.findIndex(k => hour <= k[0])), [t0, a] = keys[i - 1], [t1, b] = keys[i], t = (hour - t0) / (t1 - t0);
  const rise = Math.min(1, Math.max(0, (hour - 5) / 3)), fall = Math.min(1, Math.max(0, (hour - 17) / 3));
  return { stops: a.map((c, n) => mix(rgb(c), rgb(b[n]), t)), dark: 1 - rise + fall };
}

/** Resolve a theme at a given hour into ready-to-use pixel values. */
export function palette(id, hour = 0) {
  const theme = themes[id], { stops, dark } = sky(theme, hour), base = theme.night.map(rgb);
  // Silver print keeps exactly one colour: the warm lamps of the landmarks.
  const gold = [rgb('#ffd98a'), rgb('#ffb469')];
  const grey = c => { if (gold.includes(c)) return c; const [r, g, b] = channels(c), v = Math.round(r * .3 + g * .59 + b * .11); return pack(v, v, Math.min(255, v + 4)); };
  const snap = theme.limit ? snapper(theme.limit) : theme.grey ? grey : c => c;
  // Daylight lifts building colours towards the sky and hides the lamps.
  const air = mix(stops[2], stops[4], .5), light = 1 - dark;
  const tone = (c, depth = 0) => {
    if (!c) return 0;
    if (theme.grey) c = grey(c);
    if (light) c = mix(c, air, light * (.3 + depth * .32));
    return snap(c);
  };
  const p = [...stops, ...[5, 6, 7].map((i, n) => tone(base[i], 1 - n * .3)), tone(base[8], .4), base[9], base[10]].map(snap);
  return { id, theme, p, dark, light, tone, snap, hour, lamp: dark > .35 };
}

/** Paint a dithered five-stop gradient. */
export function gradient(surface, stops, y0, y1, positions = [0, .31, .55, .76, .94], coarse = false) {
  const steps = coarse ? 1 : 5, span = y1 - y0;
  for (let y = Math.max(0, y0); y < Math.min(surface.h, y1); y++) {
    const at = (y - y0) / span;
    let i = positions.findIndex(v => at < v);
    if (i === -1) i = positions.length;
    const a = stops[Math.max(0, i - 1)], b = stops[Math.min(stops.length - 1, i)], from = positions[Math.max(0, i - 1)], to = positions[Math.min(stops.length - 1, i)];
    const t = to > from ? Math.min(1, (at - from) / (to - from)) * steps : 0, whole = Math.floor(t), rest = t - whole;
    const c0 = mix(a, b, whole / steps), c1 = mix(a, b, Math.min(1, (whole + 1) / steps));
    for (let x = 0, j = y * surface.w; x < surface.w; x++, j++) surface.px[j] = rest > dither(x, y) ? c1 : c0;
  }
}
