// Aggregate before rendering. Shared by the browser importer, the GitHub client and the CLI.
//
// A dataset is plain JSON:
//   name, names[]        what each building stands for, busiest first
//   rows[]               [day, commits, [[building, hits, added, deleted], ...]] sorted by day
//   langs[]              main language of each building, or null
//   by                   'folders' | 'files' | 'contributors' | 'repos'
//   asOf                 day the data was read. The skyline is lit relative to this day
//   total, notes[]       what is known beyond the rows, and what a reader should be told about gaps
import { langOf, mainLanguage } from './languages.js';

export const DAY = 86400;
export const dateOf = day => new Date(day * DAY * 1000).toISOString().slice(0, 10);
export const dayOf = date => Math.floor(Date.parse(date) / 1000 / DAY);
export const lastDay = data => Math.max(data.asOf || 0, data.rows.length ? data.rows.at(-1)[0] : 0);

const FORMAT = '@%ct %at %ad %aN';
export const logArgs = ['log', '--no-merges', '--no-renames', '--format=' + FORMAT, '--date=format:%z', '--numstat', '-z', '--no-ext-diff', '--no-textconv', '--no-color'];
export const command = 'git ' + logArgs.map(a => /[ %]/.test(a) ? "'" + a + "'" : a).join(' ');

export function clean(text) {
  return text.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/g, '�');
}
const HEADER = /^@(\d{1,12})(?: (-?\d{1,12}) ([+-]\d{4}) ([\s\S]*))?$/;
const CHANGE = /^\n?(\d+|-)\t(\d+|-)\t([\s\S]+)$/;

/** Weekday and hour on the author's own clock. Sunday is 0. */
export function localHour(seconds, offset) {
  const minutes = (offset[0] === '-' ? -1 : 1) * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(-2)));
  const date = new Date((seconds + minutes * 60) * 1000);
  return date.getUTCDay() * 24 + date.getUTCHours();
}

/** Walk a log. Calls commit(seconds, authorSeconds, offset, author) and file(path, added, deleted). */
function walk(raw, namesOnly, commit, file) {
  let open = false, at = 0;
  while (at < raw.length) {
    let next = raw.indexOf('\0', at);
    if (next === -1) next = raw.length;
    const token = raw.slice(at, next);
    at = next + 1;
    if (!token || token === '\n') continue;
    const head = HEADER.exec(token);
    if (head) { open = true; if (commit(Number(head[1]), Number(head[2]), head[3], head[4]) === false) return; continue; }
    const change = namesOnly ? [0, '0', '0', token.replace(/^\n/, '')] : CHANGE.exec(token);
    if (!open || !change) throw Error('Unexpected format. Run the command shown here and choose the resulting file.');
    if (file(change[3], Number(change[1]) || 0, Number(change[2]) || 0) === false) return;
  }
}
const folderOf = (path, depth) => { const parts = path.split('/'); return parts.length === 1 ? '/' : parts.slice(0, Math.min(depth, parts.length - 1)).join('/') + '/'; };

/** The shallowest of three folder depths that gives at least five areas, or individual files. */
export function autoDepth(raw, namesOnly = false) {
  const groups = [new Set(), new Set(), new Set()];
  walk(raw, namesOnly, () => {}, path => {
    const parts = path.split('/');
    parts.pop();
    groups.forEach((g, i) => { if (g.size < 5) g.add(parts.slice(0, i + 1).join('/')); });
    return groups[0].size < 5;
  });
  const found = groups.findIndex(g => g.size >= 5);
  return found === -1 ? 'files' : found + 1;
}

export function parseLog(raw, name, depth = 'auto', { by = 'folders', limit = 10, namesOnly = false, asOf = 0 } = {}) {
  const people = by === 'contributors';
  if (depth === 'auto' && !people) depth = autoDepth(raw, namesOnly);
  const days = new Map(), totals = new Map(), langs = new Map(), overall = {}, authors = new Set(), hours = new Array(168).fill(0);
  let current, seen, author, timed = 0;
  walk(raw, namesOnly, (seconds, authored, offset, who) => {
    const day = Math.floor(seconds / DAY);
    if (!days.has(day)) days.set(day, { day, commits: 0, entries: new Map() });
    current = days.get(day);
    current.commits++;
    seen = new Set();
    author = clean(who || '').trim() || 'unknown';
    if (offset) { hours[localHour(authored, offset)]++; timed++; authors.add(author); }
    if (people) touch(author, 0, 0);
  }, (path, plus, minus) => {
    const lang = langOf(path), key = people ? author : clean(depth === 'files' ? path : folderOf(path, depth));
    if (lang) {
      overall[lang] = (overall[lang] || 0) + 1;
      if (!langs.has(key)) langs.set(key, {});
      langs.get(key)[lang] = (langs.get(key)[lang] || 0) + 1;
    }
    touch(key, plus, minus);
  });
  function touch(key, plus, minus) {
    if (!current.entries.has(key)) current.entries.set(key, [0, 0, 0]);
    const entry = current.entries.get(key);
    if (!seen.has(key)) { entry[0]++; totals.set(key, (totals.get(key) || 0) + 1); seen.add(key); }
    entry[1] += plus; entry[2] += minus;
  }
  if (!totals.size) throw Error('No file changes found. Choose a history with at least one non-merge commit that changes a file.');
  // Keep the busiest areas. Global commit counts stay complete.
  const sorted = [...totals.keys()].sort((a, b) => totals.get(b) - totals.get(a) || (a < b ? -1 : 1)), names = sorted.slice(0, limit), ids = new Map(names.map((n, i) => [n, i]));
  const rows = [...days.values()].sort((a, b) => a.day - b.day).map(({ day, commits, entries }) =>
    [day, commits, [...entries].filter(([key]) => ids.has(key)).map(([key, e]) => [ids.get(key), ...e]).sort((a, b) => a[0] - b[0])]);
  return {
    name: clean(name).trim().slice(0, 80) || 'untitled', names, rows, omitted: sorted.length - names.length, depth: people ? 1 : depth,
    by: people ? 'contributors' : depth === 'files' ? 'files' : 'folders', langs: names.map(n => langs.has(n) ? mainLanguage(langs.get(n)) : null),
    languages: Object.entries(overall).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8), languageUnit: 'file changes',
    ...(authors.size ? { people: authors.size } : {}), ...(timed ? { hours, hoursFrom: timed } : {}), ...(asOf ? { asOf } : {}), ...(namesOnly ? { lines: false } : {})
  };
}

export function demo() {
  const names = ['src/', 'components/', 'api/', 'assets/', 'tests/', 'docs/', 'styles/', 'scripts/', 'public/', 'config/'];
  let seed = 7521;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const rows = [];
  for (let i = 0; i < 365; i++) {
    const n = Math.floor((1 + rand() * 9) * (0.91 + 0.38 * Math.sin(i / 15) + 0.29 * Math.sin(i / 5)) * (i % 7 === 3 || i % 7 === 4 ? 0.31 : 1));
    if (!n) continue;
    const entries = new Map();
    for (let j = 0; j < n; j++) {
      const index = Math.floor(10 * Math.pow(rand(), 1.45)), ids = new Set([index]);
      if (rand() < 0.32) ids.add(Math.floor(6 * rand()));
      for (const id of ids) {
        const e = entries.get(id) || [0, 0, 0];
        e[0]++; e[1] += Math.floor(rand() * 85); e[2] += Math.floor(rand() * 34);
        entries.set(id, e);
      }
    }
    rows.push([20089 + i, n, [...entries].map(([id, e]) => [id, ...e])]);
  }
  return { name: 'pixel-forge', names, rows, omitted: 0, depth: 1, by: 'folders', demo: true, notes: ['Fictional history, generated for the demo.'] };
}

export function snapshot(data, day) {
  let commits = 0;
  const areas = data.names.map((name, id) => ({ name, id, lang: data.langs?.[id] || null, count: 0, plus: 0, minus: 0, recent: 0, last: null }));
  for (const [d, n, entries] of data.rows) {
    if (d > day) break;
    commits += n;
    for (const [id, hits, plus = 0, minus = 0] of entries) {
      const area = areas[id];
      area.count += hits; area.plus += plus; area.minus += minus; area.last = d;
      if (day - d < 30) area.recent += hits;
    }
  }
  // Some GitHub views know exact totals but not the days behind them.
  if (data.totals && day >= lastDay(data)) data.totals.forEach(([count, last, recent], id) => Object.assign(areas[id], { count, last, recent }));
  return { commits, areas };
}
