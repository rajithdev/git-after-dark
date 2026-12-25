#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { draw, kinds } from '../src/draw.mjs';
import { dateOf, demo, lastDay, snapshot } from '../src/history.js';
import { achievements, personality, stats } from '../src/insights.js';
import { cloneRepository, readRepository } from '../src/local.js';
import { parseTarget, targetName } from '../src/input.js';
import { GitHub } from '../src/github.js';
import { cardSizes } from '../src/card.js';
import { themeId, themeList, themes } from '../src/themes.js';

const help = `Git After Dark • See the city your code built

  git-after-dark [source] [options]

Source
  path/to/repo        A repository on this machine (default: this folder)
  owner/repo          A public GitHub repository, read in full with git
  @username           A GitHub profile
  --demo              A fictional sample

Output, chosen by file extension
  -o, --out FILE      .html  interactive viewer, works offline (default: git-after-dark.html)
                      .svg   animated, for a README
                      .gif   the city growing over time
                      .png   still picture
  --force             Replace an existing file
  --stats             Print numbers, landmarks and character instead of drawing

Buildings
  --by KIND           folders (default) or contributors
  --depth 1|2|3       Folder depth (automatic by default)
  --files             One building per file
  --buildings N       At most this many, 3 to 24

Look
  --theme NAME        ${themeList.map(t => t.id).join(', ').replace(/(.{50}[^,]*,) /, '$1\n                      ')}
  --hour 0-23         Time of day (default: 0, night)
  --weather KIND      auto, clear, rain or snow
  --size WxH          Art pixels, 240x120 to 1600x900 (default: 600x224)
  --scale N           PNG and GIF pixels per art pixel, 1 to 8
  --labels            Show names
  --transparent       No sky or water (SVG and PNG)
  --card KIND         PNG for sharing: ${Object.keys(cardSizes).join(', ')}
  --name NAME         Override the title
  --no-caption        Leave the title off pictures

  -h, --help          -v, --version

Reading a profile needs GitHub's API. Set GITHUB_TOKEN for complete, faster results.`;

async function main(args) {
  const o = { out: '', theme: 'twilight', depth: 'auto', by: 'folders', width: 600, height: 224, hour: 0, weather: 'auto', caption: true };
  let source, picked = 0;
  const value = flag => { if (!args.length) throw Error('Missing value for ' + flag); return args.shift(); };
  const whole = (flag, low, high) => { const text = value(flag), n = Number(text); if (!Number.isInteger(n) || n < low || n > high) throw Error(`${flag} must be a whole number from ${low} to ${high}`); return n; };
  const among = (flag, list) => { const v = value(flag); if (!list.includes(v)) throw Error(`${flag} must be one of: ${list.join(', ')}`); return v; };
  while (args.length) {
    const flag = args.shift();
    switch (flag) {
      case '-h': case '--help': console.log(help); return;
      case '-v': case '--version': console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version); return;
      case '-o': case '--out': o.out = value(flag); break;
      case '--name': o.name = value(flag); break;
      case '--theme': { const name = value(flag), id = themeId(name); if (!id) throw Error(`Unknown theme "${name}". Try: ${Object.keys(themes).join(', ')}`); o.theme = id; break; }
      case '--demo': o.demo = true; break;
      case '--stats': o.stats = true; break;
      case '--labels': o.labels = true; break;
      case '--force': o.force = true; break;
      case '--transparent': o.transparent = true; break;
      case '--no-caption': o.caption = false; break;
      case '--files': o.depth = 'files'; break;
      case '--depth': o.depth = whole(flag, 1, 3); break;
      case '--by': o.by = among(flag, ['folders', 'contributors']); break;
      case '--buildings': picked = whole(flag, 3, 24); break;
      case '--hour': o.hour = whole(flag, 0, 23); break;
      case '--scale': o.scale = whole(flag, 1, 8); break;
      case '--weather': o.weather = among(flag, ['auto', 'clear', 'rain', 'snow']); break;
      case '--card': o.card = among(flag, Object.keys(cardSizes)); break;
      case '--size': { const m = /^(\d+)x(\d+)$/i.exec(value(flag)), [w, h] = m ? [Number(m[1]), Number(m[2])] : []; if (!m || w < 240 || w > 1600 || h < 120 || h > 900) throw Error('--size needs WIDTHxHEIGHT between 240x120 and 1600x900'); o.width = w; o.height = h; break; }
      default: if (flag.startsWith('-') || source) throw Error(`Unexpected argument ${flag} (see --help)`); source = flag;
    }
  }
  o.out ||= o.card ? 'git-after-dark.png' : 'git-after-dark.html';
  const kind = extname(o.out).toLowerCase();
  if (!kinds.includes(kind)) throw Error('Use an .html, .svg, .gif or .png output filename');
  if (o.card && kind !== '.png') throw Error('--card makes a .png file');
  if (!o.stats && !o.force && existsSync(o.out)) throw Object.assign(Error(), { code: 'EEXIST' });
  const limit = picked || (kind === '.html' ? 24 : 10);

  let data;
  const target = source && !existsSync(source) ? parseTarget(source) : null;
  if (o.demo) data = demo();
  else if (!target) data = readRepository(source, { ...o, limit });
  else if (target.error || target.type === 'user' && !/^@|github\.com/i.test(source)) throw Error(`There is no folder called "${source}" here. For GitHub, use owner/repo or @username.`);
  else {
    const say = process.stderr.isTTY ? text => process.stderr.write(`\r\x1b[K${text}`) : () => {};
    say('Reading ' + targetName(target));
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
    data = target.type === 'repo' ? cloneRepository(target.owner, target.repo, { ...o, by: [o.by], limit })[0] : await new GitHub({ token, onStep: say }).user(target.login);
    say('');
  }
  if (o.name) data.name = o.name.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 80);

  const facts = stats(data), who = personality(data, facts), end = lastDay(data), count = facts.commits ?? facts.sampled;
  if (o.stats) {
    const lines = [data.name, `${who.name}: ${who.because}`, `Commits         ${count.toLocaleString('en-US')}${facts.sampled ? ' (sampled)' : ''}`];
    if (facts.streak) lines.push(`Longest streak  ${facts.streak.length} ${facts.streak.length === 1 ? 'day' : 'days'} from ${dateOf(facts.streak.from)}`);
    if (facts.peak) lines.push(`Most active     ${facts.peak.dayName}s, around ${facts.peak.hour}:00`);
    if (facts.busiest) lines.push(`Busiest         ${facts.busiest.name} (${facts.busiest.count.toLocaleString('en-US')})`);
    lines.push(`Landmarks       ${achievements(data, facts).filter(a => a.earned).map(a => a.name).join(', ') || 'none yet'}`, ...(data.notes || []).map(n => 'Note            ' + n));
    console.log(lines.join('\n')); return;
  }
  const result = draw(data, kind, { ...o, limit });
  writeFileSync(o.out, result, { flag: o.force ? 'w' : 'wx' });
  const shown = Math.min(limit, snapshot(data, end).areas.filter(a => a.count).length);
  console.log(`Wrote ${resolve(o.out)} • ${count.toLocaleString('en-US')} ${facts.sampled ? 'sampled commits' : count === 1 ? 'commit' : 'commits'} • up to ${shown} buildings • ${who.name}`);
}
main(process.argv.slice(2)).catch(e => {
  console.error('Git After Dark:', e.code === 'EEXIST' ? 'Output exists. Choose another filename or use --force.' : e.code === 'ENOBUFS' ? 'History exceeds 64 MiB. Try a shorter history with the browser importer.' : e.message);
  process.exitCode = 1;
});
