// Social cards. Sizes match what each network shows without cropping.
import { Surface, rgb, mix } from './pixels.js';
import { City } from './city.js';
import { drawText, textWidth, fitText } from './font.js';
import { stats, personality, milestoneIds } from './insights.js';

export const cardSizes = {
  link: { name: 'LinkedIn and link previews', width: 1200, height: 630, scale: 3 },
  x: { name: 'X and Reddit', width: 1600, height: 900, scale: 4 },
  square: { name: 'Square post', width: 1080, height: 1080, scale: 4 },
  story: { name: 'Story', width: 1080, height: 1920, scale: 4 }
};
const num = n => n.toLocaleString('en-US');

/** One line of true numbers. Samples are labelled as samples. */
export function factLine(data, s = stats(data)) {
  const word = { repos: 'repo', contributors: 'builder', folders: 'folder', files: 'file' }[data.by] || 'area', parts = [];
  parts.push(s.commits !== null ? num(s.commits) + (s.commits === 1 ? ' commit' : ' commits') : num(s.sampled) + ' sampled commits');
  if (data.by === 'contributors' || s.people > 1) parts.push(num(s.people || s.areas) + (data.peopleCapped ? '+' : '') + ((s.people || s.areas) === 1 ? ' builder' : ' builders'));
  else parts.push(num(s.areas) + ' ' + word + (s.areas === 1 ? '' : 's'));
  const years = Math.floor((s.end - s.start) / 365.25);
  if (!s.sampled && years >= 1) parts.push(years + (years === 1 ? ' year' : ' years'));
  return parts;
}

export function drawCard(data, { size = 'link', theme = 'twilight', hour = 0, weather = 'auto', t = 4, site = 'rajithdev.github.io/git-after-dark' } = {}) {
  const { width, height, scale } = cardSizes[size], w = Math.round(width / scale), h = Math.round(height / scale), portrait = h > w;
  const s = stats(data), who = personality(data, s), white = rgb('#ffffff'), ink = rgb('#080a20');
  const city = new City(data, { theme, width: w, height: h, hour, weather, limit: portrait ? 5 : 9, milestones: milestoneIds(data).filter(id => id !== 'station' || !portrait), wide: false, tall: size === 'story' ? .4 : portrait || w === h ? .48 : .54 });
  const surface = new Surface(w, h), { p } = city.pal;
  city.draw(surface, { x: Math.max(0, Math.round((city.W - w) / 2)), t, orbit: .96 });
  // Quiet the sky behind the words so they stay readable in every theme.
  const pad = portrait ? 14 : 16, top = size === 'story' ? 58 : 14, night = city.pal.lamp;
  const big = textWidth(data.name, 'body', 3) <= w - pad * 2 ? 3 : textWidth(data.name, 'body', 2) <= w - pad * 2 ? 2 : 1;
  for (let i = 0; i < 8; i++) surface.tint(0, i * Math.round((top + 74) / 8), w, Math.round((top + 74) / 8), ink, night ? .42 - i * .05 : .62 - i * .06);
  const soft = mix(p[9], white, .45), title = fitText(data.name, w - pad * 2, 'body', big);
  drawText(surface, title, pad, top, white, { size: big, shadow: ink });
  let y = top + big * 8 + 6;
  drawText(surface, fitText(who.name, w - pad * 2, 'body', 1), pad, y, rgb('#ffd98a'), { shadow: ink });
  y += 13;
  let line = '';
  for (const part of factLine(data, s)) { const next = line ? line + '  ' + part : part; if (textWidth(next) > w - pad * 2) { drawText(surface, line, pad, y, soft, { shadow: ink }); y += 11; line = part; } else line = next; }
  drawText(surface, line, pad, y, soft, { shadow: ink });
  const foot = h - 14, brand = textWidth(site, 'tiny');
  drawText(surface, 'Git After Dark', pad, foot - 1, white, { shadow: ink });
  if (textWidth('Git After Dark') + brand + pad * 2 + 10 < w) drawText(surface, site, w - pad - brand, foot, soft, { font: 'tiny', shadow: ink });
  else drawText(surface, site, pad, foot - 11, soft, { font: 'tiny', shadow: ink });
  // Exact output size, even when the pixel grid does not divide evenly.
  const out = new Surface(width, height), image = surface.scaled(scale);
  out.blit(image, 0, 0);
  return out;
}
