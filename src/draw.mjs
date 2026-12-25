// Node only: one dataset in, one file out. Shared by the command line and the GitHub Action.
import { deflateSync } from 'node:zlib';
import { build } from './build.mjs';
import { drawCard } from './card.js';
import { City } from './city.js';
import { GifWriter, buildPalette } from './gif.js';
import { milestoneIds, stats } from './insights.js';
import { Surface } from './pixels.js';
import { encodePNG } from './png.js';
import { renderSVG } from './svg.js';
import { film } from './timelapse.js';

export const kinds = ['.html', '.svg', '.gif', '.png'];

export function draw(data, kind, { theme = 'twilight', width = 600, height = 224, hour = 0, weather = 'auto', limit = 10, scale = 0, labels = false, transparent = false, caption = true, card = '' } = {}) {
  const facts = stats(data), look = { theme, hour, weather, width, height, limit }, milestones = milestoneIds(data);
  const text = caption ? `${data.name}  ${(facts.commits ?? facts.sampled).toLocaleString('en-US')} ${facts.sampled ? 'sampled ' : ''}commits` : '';
  if (kind === '.html') return build({ ...data, theme, labels: !!labels });
  if (kind === '.svg') return renderSVG(data, { ...look, milestones, labels, transparent, caption: text }).svg;
  if (card) return encodePNG(drawCard(data, { size: card, ...look }), deflateSync);
  if (kind === '.png') {
    const city = new City(data, { ...look, milestones, wide: false }), s = new Surface(width, transparent ? city.water : height);
    if (transparent) { city.drawTowers(s, { t: 4, still: true }); city.drawFront(s, { t: 4 }); if (labels) city.drawLabels(s); } else city.draw(s, { t: 4, labels, caption: text });
    return encodePNG(s.scaled(scale || 3), deflateSync);
  }
  if (kind !== '.gif') throw Error('Use an .html, .svg, .gif or .png output filename');
  const movie = film(data, { ...look, title: caption }), copy = i => { const s = new Surface(width, height); s.blit(movie.draw(i), 0, 0); return s; };
  const gif = new GifWriter(width, height, buildPalette([0, .3, .6, 1].map(k => copy(Math.round(k * (movie.count - 1))))), { scale: scale || 2 });
  for (let i = 0; i < movie.count; i++) gif.add(movie.draw(i), 100 / movie.fps);
  return gif.finish();
}
