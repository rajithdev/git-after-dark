// Redraws the pictures in examples/ and docs/images/ from the committed snapshots, plus web/og.png.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { City } from '../src/city.js';
import { drawText, textWidth } from '../src/font.js';
import { draw } from '../src/draw.mjs';
import { demo } from '../src/history.js';
import { milestoneIds } from '../src/insights.js';
import { Surface, rgb } from '../src/pixels.js';
import { encodePNG } from '../src/png.js';
import { themeList } from '../src/themes.js';

const root = new URL('..', import.meta.url), data = file => JSON.parse(readFileSync(new URL('web/gallery/' + file, root))), save = (path, body) => { const url = new URL(path, root); mkdirSync(new URL('.', url), { recursive: true }); writeFileSync(url, body); console.log(path, Math.round(body.length / 1024) + ' KB'); };
const react = data('react-react.folders.json');

save('examples/skyline.svg', draw(demo(), '.svg', {}));
save('docs/images/react.svg', draw(react, '.svg', { theme: 'midnight-tokyo', width: 800, height: 260 }));
save('docs/images/sindresorhus.svg', draw(data('sindresorhus.repos.json'), '.svg', { theme: 'aurora' }));
save('docs/images/transparent.svg', draw(data('vuejs-core.folders.json'), '.svg', { theme: 'cyberpunk', transparent: true, caption: false }));
save('docs/images/react-history.gif', draw(react, '.gif', { theme: 'sunset', width: 480, height: 200, scale: 2 }));

// One sheet with every theme, so the README needs a single image for them.
const w = 300, h = 150, gap = 6, sheet = new Surface(w * 3 + gap * 2, (h + gap) * 3 - gap); sheet.px.fill(rgb('#050820'));
themeList.forEach((t, i) => {
  const s = new Surface(w, h), x = i % 3 * (w + gap), y = Math.floor(i / 3) * (h + gap);
  new City(demo(), { theme: t.id, width: w, height: h, limit: 6, wide: false, milestones: ['skyscraper'] }).draw(s, { t: 6 }); sheet.blit(s, x, y);
  sheet.box(x + 6, y + h - 16, textWidth(t.name) + 8, 11, rgb('#080a20')); drawText(sheet, t.name, x + 10, y + h - 14, rgb('#ffffff'));
});
save('docs/images/themes.png', encodePNG(sheet.scaled(2), deflateSync));
save('web/og.png', draw(react, '.png', { theme: 'midnight-tokyo', card: 'link' }));
