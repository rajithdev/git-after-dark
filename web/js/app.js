import { Stage } from './stage.js';
import { load, galleryIndex, gallerySnapshot, setToken } from './store.js';
import { download, toCanvas, toPNG, toGIF, toVideo, videoType } from './files.js';
import { parseTarget, targetName, sameTarget } from '../src/input.js';
import { palette, themeList, themes, themeId } from '../src/themes.js';
import { command, demo, lastDay, parseLog, snapshot } from '../src/history.js';
import { achievements, DAYS, hourName, milestoneIds, personality, stats } from '../src/insights.js';
import { cardSizes, drawCard, factLine } from '../src/card.js';
import { City, areaPaint } from '../src/city.js';
import { Surface, toHex } from '../src/pixels.js';
import { landmarkSprite, landmarkMotion, drawSpaceStation, drawFireworks } from '../src/landmarks.js';
import { langColor } from '../src/languages.js';
import { renderSVG } from '../src/svg.js';
import { cityURL, installURL, markdown, workflow } from '../src/readme.js';

const $ = id => document.getElementById(id), num = n => n.toLocaleString('en-US'), HOME = 'facebook/react', THEME = 'midnight-tokyo';
const plural = (n, one, many = one + 's') => num(n) + ' ' + (n === 1 ? one : many);
const day = (d, options = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(d * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
/** Elements are built from text nodes only, so names from GitHub can never become markup. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'style') Object.assign(node.style, v); else if (k in node && k !== 'list') node[k] = v; else node.setAttribute(k, v); }
  node.append(...children.filter(c => c !== null && c !== undefined));
  return node;
}

const embedded = $('data').textContent.trim() ? JSON.parse($('data').textContent) : null, offline = !!embedded;
document.body.classList.toggle('offline', offline);
let data = null, target = null, rival = null, job = null, sort = { key: 'count', up: false }, blobURL = '', toastTimer;
const stage = new Stage($('city'), { onHover: hit => tip(hit), onPick: pick, onDay: showDay }), second = new Stage($('city2'), { autoplay: false, onHover: hit => tip(hit, second) });

// ---- Small helpers ----
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3600); }
async function copy(id, button) {
  const node = $(id), text = 'value' in node ? node.value : node.textContent;
  try { await navigator.clipboard.writeText(text); const old = button.textContent; button.textContent = 'Copied'; setTimeout(() => { button.textContent = old; }, 1800); }
  catch { if (node.select) node.select(); else getSelection().selectAllChildren(node); toast('Selected. Press ' + (/Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl') + '+C to copy.'); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b) copy(b.dataset.copy, b); });
for (const d of document.querySelectorAll('dialog')) { d.querySelector('.close').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); if (e.target.closest('a[href^="#"]')) d.close(); }); }

// ---- Address bar ----
function address() {
  const q = [], { theme, hour, cycle, weather } = stage.options, part = t => targetName(t).split('/').map(encodeURIComponent).join('/');
  if (target && !data?.private) q.push('c=' + part(target)); if (rival) q.push('vs=' + part(rival));
  if (target && data?.asked) q.push('by=' + data.asked); if (theme !== THEME) q.push('theme=' + theme);
  if (cycle) q.push('time=cycle'); else if (hour) q.push('time=' + hour); if (weather !== 'auto') q.push('weather=' + weather);
  return location.pathname + (q.length ? '?' + q.join('&') : '');
}
const remember = (push = false) => { if (!offline) history[push ? 'pushState' : 'replaceState'](null, '', address()); };
async function route() {
  const q = new URLSearchParams(location.search), time = q.get('time'), hour = Number(time);
  apply({ theme: themeId(q.get('theme') || THEME) || THEME, weather: ['clear', 'rain', 'snow'].includes(q.get('weather')) ? q.get('weather') : 'auto', cycle: time === 'cycle', hour: Number.isFinite(hour) && hour > 0 && hour < 24 ? hour : 0 });
  const by = ['folders', 'contributors'].includes(q.get('by')) ? q.get('by') : '';
  if (!q.get('c')) return home();
  const wanted = parseTarget(q.get('c')), other = q.get('vs') ? parseTarget(q.get('vs')) : null;
  if (wanted.error || other?.error) { await home(); $('target').value = q.get('c').slice(0, 300); $('problem').textContent = wanted.error || other.error; return; }
  if (other) versus(wanted, other, false); else open(wanted, { by, push: false });
}

// ---- Look ----
function apply(options) {
  stage.set(options); second.set(options);
  const o = stage.options;
  $('theme').value = $('embedTheme').value = o.theme; $('weather').value = o.weather; $('hour').value = o.cycle ? 'cycle' : String(o.hour);
  if ($('hour').selectedIndex < 0) $('hour').value = '0';
  if (data) { landmarkList(); embed(); }
}
for (const t of themeList) { $('theme').append(el('option', { value: t.id }, t.name)); $('embedTheme').append(el('option', { value: t.id }, t.name)); }
$('theme').onchange = e => { apply({ theme: e.target.value }); remember(); };
$('weather').onchange = e => { apply({ weather: e.target.value }); remember(); };
$('hour').onchange = e => { apply(e.target.value === 'cycle' ? { cycle: true, hour: stage.options.hour || 18 } : { cycle: false, hour: Number(e.target.value) }); remember(); };
$('labels').onclick = () => { const on = !stage.options.labels; stage.set({ labels: on }); second.set({ labels: on }); $('labels').setAttribute('aria-pressed', on); };
$('zoomIn').onclick = () => stage.zoom(1.6); $('zoomOut').onclick = () => stage.zoom(1 / 1.6);
$('full').onclick = () => { const on = document.body.classList.toggle('focus'); $('full').setAttribute('aria-pressed', on); $('full').textContent = on ? 'Leave focus' : 'Focus'; };

// ---- Loading ----
function busy(on, text = '') { $('work').hidden = !on; $('step').textContent = text; $('go').disabled = on; $('stage').setAttribute('aria-busy', on); }
$('cancel').onclick = () => job?.abort();
function explain(error, box = $('problem')) {
  if (error.kind === 'cancelled') return;
  box.textContent = error.message;
  if (error.kind === 'limit') {
    const minutes = Math.max(1, Math.ceil((error.reset - Date.now()) / 60000)), when = minutes < 2 ? 'in about a minute' : `in about ${minutes} minutes, at ${new Date(error.reset).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    $('limitText').textContent = `${error.message} The allowance returns ${when}.`; box.textContent = `GitHub’s request limit is used up. It resets ${when}.`; $('limit').showModal();
  } else if (error.kind === 'bug') console.error(error.cause);
}
async function open(next, { by = '', push = true, live = false } = {}) {
  job?.abort(); const mine = job = new AbortController(), before = { data, target, rival };
  $('problem').textContent = ''; $('target').value = targetName(next); $('target').blur(); document.body.classList.replace('home', 'city');
  split(false); rival = null; $('plate').hidden = true; tip(null); busy(true, 'Looking up ' + targetName(next));
  scrollTo({ top: 0 });
  const building = stage.construct();
  try {
    const found = await load(next, { by, live, signal: mine.signal, onStep: s => { if (job === mine) busy(true, s); } });
    if (job !== mine) return;
    await building; target = next; found.asked = by; busy(false); await reveal(found); if (job === mine) remember(push);
  } catch (e) {
    if (job !== mine) return;
    busy(false); await building; explain(e);
    ({ data, target, rival } = before); // put the previous city back
    if (!target) document.body.classList.replace('city', 'home');
    if (data) { rival = null; await reveal(data, { instant: true }); $('plate').hidden = !target; }
    $('target').focus({ preventScroll: true });
  }
}
/** How much of the sky towers may use. Text needs the rest. */
const room = () => document.body.classList.contains('home') ? .41 : innerWidth > innerHeight ? .56 : .64;
async function reveal(next, options) {
  data = next; stage.tall = second.tall = room(); const shown = stage.show(next, options);
  title(next); records(); embed(); timeline();
  $('modes').hidden = !(next.modes?.length > 1) || !!rival;
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.by === (next.by === 'files' ? 'folders' : next.by));
  document.title = (rival ? `${data.name} vs ${rivalData.name}` : next.name) + ' · Git After Dark';
  await shown;
}
$('modes').onclick = e => { const by = e.target.dataset.by; if (by && target) open(target, { by }); };
$('fresh').onclick = () => open(target || parseTarget(HOME), { by: data.asked || '', live: true });
$('search').onsubmit = e => { e.preventDefault(); const next = parseTarget($('target').value); if (next.error) { $('problem').textContent = next.error; $('target').focus(); return; } open(next); };
$('target').oninput = () => { $('problem').textContent = ''; };
$('brand').onclick = e => { if (offline) { e.preventDefault(); return; } if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); history.pushState(null, '', location.pathname); route(); scrollTo({ top: 0 }); };
addEventListener('popstate', route);

async function home() {
  job?.abort(); job = null; busy(false); split(false); target = rival = null;
  document.body.classList.replace('city', 'home'); $('plate').hidden = true; $('target').value = ''; $('problem').textContent = '';
  const ready = await gallerySnapshot(HOME).catch(() => null) || demo();
  if (target || job) return; // someone was faster than the network
  await reveal(ready); document.title = 'Git After Dark: see the city your code built';
}

// ---- Words about the city ----
function title(d, n = '') {
  const s = stats(d), who = personality(d, s);
  $('name' + n).textContent = d.name; $('facts' + n).textContent = factLine(d, s).join(' · '); $('character' + n).textContent = who.name;
  if (!n) { $('plate').hidden = !target && !offline; $('partial').hidden = !(d.sampled || d.complete === false || d.still); $('city').setAttribute('aria-label', `Pixel-art city of ${d.name}. ${factLine(d, s).join(', ')}. Every building is listed in the table below.`); }
}
function buildingTip(a, d) { const by = d.by === 'contributors' ? '' : a.lang ? a.lang + ' · ' : ''; return [`${by}${plural(a.count, d.sampled ? 'sampled commit' : 'commit')}`, a.count ? `${num(a.recent)} in the last 30 days` + (d.lines === false || !(a.plus + a.minus) ? '' : ` · +${num(a.plus)} −${num(a.minus)} lines`) : '', a.last ? 'Last commit ' + day(a.last) : ''].filter(Boolean); }
function tip(hit, on = stage) {
  const box = $('tip');
  if (!hit && on.pinned != null && on.city) { const b = on.city.buildings.find(b => b.id === on.pinned); if (b?.h) hit = { building: b }; }
  if (!hit) { box.hidden = true; return; }
  const b = hit.building, mark = hit.mark && achievements(on.data).find(a => a.id === hit.mark.mark), sprite = b || hit.mark, height = b ? b.h : on.city.markSprites[hit.mark.mark].h;
  box.replaceChildren(el('b', {}, b ? b.area.name : mark.name), ...(b ? buildingTip(b.area, on.data) : ['Earned: ' + mark.rule]).map(t => el('div', {}, t)));
  box.hidden = false;
  const [x, y] = on.toScreen(sprite.x + sprite.w / 2, on.city.ground - height - 8), left = on.canvas.parentElement.offsetLeft, half = box.offsetWidth / 2 + 8;
  box.style.left = Math.max(half, Math.min($('stage').clientWidth - half, x + left)) + 'px'; box.style.top = Math.max(box.offsetHeight + 74, y) + 'px';
}
function pick(hit) { tip(hit); mark(); }
function mark() { for (const row of $('list').children) row.classList.toggle('active', Number(row.dataset.id) === stage.pinned && stage.pinned !== null); }

function records() {
  const s = stats(data), who = personality(data, s), state = snapshot(data, lastDay(data)), isUser = data.kind === 'user';
  $('recordsLead').textContent = `${who.name}. ${who.line} ${who.because}.`;
  const notes = [...(data.notes || [])]; if (data.snapshot) notes.unshift(`Snapshot taken ${day(data.asOf)}.`);
  $('noteList').replaceChildren(...notes.map(n => el('li', {}, n))); $('notes').hidden = !notes.length; $('fresh').hidden = offline || !data.snapshot;
  const figures = [[s.sampled ? 'Commits sampled' : 'Commits', num(s.commits ?? s.sampled), data.first || s.start ? `since ${day(data.first ?? s.start)}` : '']];
  if (s.streak) figures.push(['Longest streak', plural(s.streak.length, 'day'), `from ${day(s.streak.from)}${s.streak.scope === 'all time' ? '' : ', ' + s.streak.scope}`]);
  if (s.busiest) figures.push([isUser ? 'Busiest repository' : data.by === 'contributors' ? 'Most commits' : 'Busiest ' + (data.by === 'files' ? 'file' : 'folder'), s.busiest.name, plural(s.busiest.count, s.sampled ? 'sampled commit' : 'commit')]);
  if (s.people > 1) figures.push(['Contributors', num(s.people) + (data.peopleCapped ? '+' : ''), data.peopleCapped ? 'GitHub lists at most this many' : '']);
  if (data.stars !== undefined) figures.push(['Stars', num(data.stars), isUser ? 'across public repositories' : '']);
  $('figures').replaceChildren(...figures.map(([k, v, small]) => el('div', {}, el('dt', {}, k), el('dd', {}, v, small ? el('small', {}, small) : null))));
  $('group').textContent = { repos: 'Repository', contributors: 'Contributor', files: 'File' }[data.by] || 'Folder';
  $('countHead').textContent = s.sampled ? 'Sampled commits' : 'Commits';
  $('omitted').textContent = data.omitted ? `${plural(data.omitted, 'smaller one')} did not fit in this skyline.` : '';
  const clock = $('clock');
  if (s.peak) {
    const top = Math.max(1, ...s.peak.byHour), dayTop = Math.max(1, ...s.peak.byDay);
    clock.replaceChildren(
      el('div', { className: 'hours', role: 'img', 'aria-label': `Commits by hour. The peak is ${hourName(s.peak.hour)}.` }, ...s.peak.byHour.map((n, h) => el('span', { className: h < 5 || h > 21 ? 'late' : '', title: `${hourName(h)}: ${num(n)}`, style: { height: 100 * n / top + '%' } }))),
      el('div', { className: 'axis' }, ...['midnight', '6 am', 'noon', '6 pm', 'midnight'].map(t => el('span', {}, t))),
      el('div', { className: 'days', role: 'img', 'aria-label': `Commits by weekday. The peak is ${s.peak.dayName} (${DAYS.map((name, d) => `${name}: ${num(s.peak.byDay[d])}`).join(', ')}).` }, ...s.peak.byDay.map((n, d) => el('span', { className: d === 0 || d === 6 ? 'weekend' : '', title: `${DAYS[d]}: ${num(n)}`, style: { height: 100 * n / dayTop + '%' } }))),
      el('div', { className: 'axis day-axis', 'aria-hidden': 'true' }, ...DAYS.map(d => el('span', {}, d.slice(0, 3)))),
      el('p', { className: 'small' }, `Most active on ${s.peak.dayName}s, around ${hourName(s.peak.hour)}. From ${s.peak.note || plural(s.peak.from, 'commit')}, on each author’s own clock.`));
  } else clock.replaceChildren(el('p', { className: 'small' }, 'Not enough timed commits to say.'));
  const weights = s.languages.slice(0, 6), sum = s.languages.reduce((n, l) => n + l[1], 0), color = n => langColor(n) || '#8d89c0';
  $('langs').replaceChildren(...(weights.length ? [el('div', { className: 'stack', 'aria-hidden': 'true' }, ...weights.map(([n, v]) => el('span', { style: { background: color(n), flex: String(v) } }))), el('div', { className: 'legend' }, ...weights.map(([n, v]) => { const i = el('i', { style: { background: color(n) } }); return el('span', {}, i, `${n} ${v / sum < .01 ? '<1' : Math.round(100 * v / sum)}%`); })), el('p', { className: 'small' }, `Share of ${data.languageUnit}.`)] : [el('p', { className: 'small' }, 'No languages detected.')]));
  table(state.areas); landmarkList();
}
function table(areas = stage.city.state.areas) {
  const value = a => sort.key === 'name' ? a.name.toLowerCase() : a[sort.key] ?? -1, list = areas.filter(a => a.count).sort((a, b) => (value(a) < value(b) ? -1 : value(a) > value(b) ? 1 : a.id - b.id) * (sort.up ? 1 : -1));
  $('list').replaceChildren(...list.map(a => el('tr', { 'data-id': a.id }, el('td', {}, el('button', { title: 'Find ' + a.name + ' in the city' }, el('i', { style: { background: toHex(areaPaint(a)[1]) } }), el('span', {}, a.name))), el('td', {}, num(a.count)), el('td', {}, num(a.recent)), el('td', {}, a.last ? day(a.last) : '–'))));
  for (const b of document.querySelectorAll('[data-sort]')) b.parentNode.setAttribute('aria-sort', b.dataset.sort === sort.key ? sort.up ? 'ascending' : 'descending' : 'none');
  mark();
}
for (const b of document.querySelectorAll('[data-sort]')) b.onclick = () => { sort = { key: b.dataset.sort, up: sort.key === b.dataset.sort ? !sort.up : b.dataset.sort === 'name' }; table(); };
$('list').onclick = e => {
  const row = e.target.closest('tr'); if (!row) return;
  const id = Number(row.dataset.id); stage.pinned = id; stage.stop(); playing(false); stage.focus(id); mark();
  $('stage').scrollIntoView(); if (!stage.city.buildings.some(b => b.id === id)) toast('That one did not fit in the skyline.');
  setTimeout(() => tip(null), stage.still ? 60 : 900);
};
function landmarkList() {
  const pal = palette(stage.options.theme, 0);
  $('landmarks').replaceChildren(...achievements(data).map(a => {
    let art = landmarkSprite(a.id, pal, 96); if (a.id === 'clock' || a.id === 'wheel') landmarkMotion(art, a.id, 0, art.h, 0, pal, 10.15);
    if (a.id === 'space') { art = new Surface(44, 44); drawSpaceStation(art, 18, 24, 0, pal); } if (a.id === 'fireworks') { art = new Surface(96, 74); for (let i = 0; i < 9; i++) drawFireworks(art, 96, 110, 1.2 + i * 1.7, pal); }
    return el('li', { className: a.earned ? '' : 'locked' }, toCanvas(art, el('canvas', { 'aria-hidden': 'true' })), el('b', {}, a.name), el('span', { className: 'small' }, a.rule + (a.earned ? '' : ' · not yet')), a.earned ? null : el('progress', { max: 1, value: a.progress, 'aria-label': `Progress towards ${a.name}` }));
  }));
}

// ---- Timeline ----
function timeline() {
  const start = data.rows[0]?.[0] ?? 0, end = lastDay(data), stuck = data.still || data.rows.length < 2;
  $('timeline').hidden = stuck || !!rival; $('frozen').hidden = !(stuck || !target && !offline) || !!rival;
  $('frozen').textContent = !target && !offline ? (data.demo ? 'This is a made-up project called pixel-forge.' : `Tonight: ${data.name}, drawn from its real commits.`) + ' Drag to look around, click a building to meet it.' : data.still ? 'This view has exact totals but no day-by-day history, so there is no timeline. Contributors view has one.' : 'All the activity falls on one day, so there is nothing to play back yet.';
  if (stuck) return;
  $('range').min = start; $('range').max = end;
  const bins = new Array(Math.min(120, end - start + 1)).fill(0); for (const [d, n] of data.rows) bins[Math.floor((d - start) * bins.length / (end - start + 1))] += n;
  const top = Math.max(...bins); $('bars').replaceChildren(...bins.map(n => el('span', { style: { height: Math.sqrt(n / top) * 100 + '%' } })));
  showDay(end, stage.city?.state);
}
function showDay(d, state, ended) {
  $('range').value = d; $('date').textContent = day(d); $('range').setAttribute('aria-valuetext', `${day(d)}, ${plural(state?.commits ?? 0, 'commit')}`);
  const bars = $('bars').children, from = Number($('range').min), k = (d - from + 1) / (Number($('range').max) - from + 1); for (let i = 0; i < bars.length; i++) bars[i].classList.toggle('future', i >= k * bars.length);
  if (stage.pinned !== null) tip(null);
  if (ended) playing(false);
}
function playing(on) { $('play').classList.toggle('on', on); $('play').setAttribute('aria-label', on ? 'Pause history' : 'Play history'); if (!on) stage.stop(); }
$('play').onclick = () => { if (stage.playing) return playing(false); stage.play(); playing(!!stage.playing); };
$('range').oninput = e => { playing(false); stage.setDay(Number(e.target.value)); };
$('speed').onclick = () => { stage.speed = { 1: 2, 2: 4, 4: .5, .5: 1 }[stage.speed]; $('speed').firstChild.data = stage.speed + '×'; };

// ---- Compare ----
let rivalData = null;
function split(on) { $('stage').classList.toggle('split', on); $('view2').hidden = $('plate2').hidden = !on; if (!on) { second.pinned = null; $('verdict').replaceChildren(); } }
async function versus(a, b, push = true) {
  const box = $('versusProblem'); box.textContent = '';
  if (sameTarget(a, b)) { box.textContent = 'Pick two different cities.'; return; }
  job?.abort(); const mine = job = new AbortController();
  document.body.classList.replace('home', 'city'); $('plate').hidden = true; $('problem').textContent = ''; tip(null); busy(true, 'Looking up both cities'); scrollTo({ top: 0 }); const building = stage.construct();
  try {
    const step = s => { if (job === mine) busy(true, s); }, one = await load(a, { signal: mine.signal, onStep: step }); let two = await load(b, { signal: mine.signal, onStep: step });
    if (job !== mine) return;
    await building; target = a; rival = b; rivalData = two; busy(false); split(true); second.tall = room(); stage.resize(); second.box = null; second.box = second.measure();
    const sampled = one.sampled || two.sampled, peak = d => Math.max(1, ...snapshot(d, lastDay(d)).areas.map(x => x.count)), shared = sampled ? 0 : Math.max(peak(one), peak(two));
    title(two, '2'); await Promise.all([reveal(one, { peak: shared }), second.show(two, { peak: shared })]); $('plate').hidden = false;
    $('left').value = targetName(a); $('right').value = targetName(b); verdict(one, two, sampled); remember(push);
  } catch (e) { if (job !== mine) return; busy(false); await building; split(false); explain(e); if (!target) document.body.classList.replace('city', 'home'); if (data) await reveal(data, { instant: true }); }
}
function verdict(one, two, sampled) {
  const a = stats(one), b = stats(two), rows = [['Commits', a.commits, b.commits], ['Longest streak, days', a.streak?.scope === b.streak?.scope ? a.streak?.length : null, a.streak?.scope === b.streak?.scope ? b.streak?.length : null], ['Contributors', a.people, b.people], ['Stars', one.stars, two.stars], ['Years building', (a.end - a.start) / 365.25, (b.end - b.start) / 365.25], ['Landmarks', milestoneIds(one).length, milestoneIds(two).length]].filter(r => r[1] != null && r[2] != null);
  const cell = (v, o) => el('td', { className: v > o ? 'win' : '' }, Number.isInteger(v) ? num(v) : v.toFixed(1));
  $('verdict').replaceChildren(el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, ''), el('th', { scope: 'col' }, one.name), el('th', { scope: 'col' }, two.name))), el('tbody', {}, ...rows.map(([k, x, y]) => el('tr', {}, el('th', { scope: 'row' }, k), cell(x, y), cell(y, x))), el('tr', {}, el('th', { scope: 'row' }, 'Character'), el('td', {}, personality(one, a).name), el('td', {}, personality(two, b).name))))), el('p', { className: 'small' }, sampled ? 'At least one city is a sample, so the two skylines are drawn on separate scales.' : 'Both skylines share one height scale.'));
}
$('versus').onsubmit = e => { e.preventDefault(); const a = parseTarget($('left').value), b = parseTarget($('right').value); if (a.error || b.error) { $('versusProblem').textContent = a.error ? 'First: ' + a.error : 'Second: ' + b.error; return; } versus(a, b); };

// ---- README ----
let embedJob = 0;
function embedOptions() { const [width, height] = $('embedSize').value.split('x').map(Number); return { theme: $('embedTheme').value, width, height, transparent: $('embedClear').checked, labels: $('embedLabels').checked }; }
function embed(typed = false) {
  if (offline || !data) return;
  if (!typed) $('embedTarget').value = data.demo ? 'your-username' : target ? targetName(target) : HOME;
  const wanted = parseTarget($('embedTarget').value), o = embedOptions();
  if (wanted.error) { $('previewNote').textContent = wanted.error; return; }
  const name = targetName(wanted), yaml = workflow({ target: name, ...o });
  $('yaml').textContent = yaml; $('md').textContent = markdown(name, { theme: o.theme });
  $('install').href = installURL(wanted.type === 'user' ? `${name}/${name}` : name, yaml);
  clearTimeout(embedJob); embedJob = setTimeout(() => {
    const { svg } = renderSVG(data, { ...o, milestones: milestoneIds(data) }); URL.revokeObjectURL(blobURL); blobURL = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    $('preview').replaceChildren(el('img', { src: blobURL, alt: `Preview of the README image for ${data.name}`, width: o.width, height: o.height }));
    $('previewNote').textContent = (data.name.toLowerCase() === name.toLowerCase() || target && sameTarget(target, wanted) || name === HOME && !target ? 'Preview' : `Preview shows ${data.name}. The workflow will draw ${name}`) + `. ${Math.round(svg.length / 1024)} KB, no scripts, fonts or outside requests.`;
  }, 120);
}
$('embedForm').oninput = () => embed(true); $('embedForm').onsubmit = e => e.preventDefault();
const slug = () => data.name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'city';
const saveSVG = o => download(new Blob([renderSVG(data, { ...o, milestones: milestoneIds(data), day: stage.city.day }).svg], { type: 'image/svg+xml' }), slug() + '-after-dark.svg');
$('embedDownload').onclick = () => saveSVG(embedOptions());

// ---- Share ----
const look = () => { const { theme, hour, weather } = stage.options; return { theme, hour, weather }; };
function preview() { toCanvas(drawCard(data, { size: $('cardSize').value, ...look() }), $('card')); }
for (const [id, c] of Object.entries(cardSizes)) $('cardSize').append(el('option', { value: id }, `${c.name}, ${c.width} × ${c.height}`));
$('cardSize').onchange = preview;
$('share').onclick = () => { $('link').value = target ? location.origin + address() : cityURL(HOME, { theme: stage.options.theme }); $('linkRow').hidden = offline || !!data.private; $('saving').textContent = ''; $('filmNote').textContent = data.still || data.rows.length < 2 ? 'Ten seconds of the city at night.' : 'The city growing from its first commit until now.'; $('saveVideo').hidden = !videoType(); preview(); $('shareBox').showModal(); };
$('saveCard').onclick = async () => download(await toPNG(drawCard(data, { size: $('cardSize').value, ...look() })), slug() + '-card.png');
$('copyCard').onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPNG(drawCard(data, { size: $('cardSize').value, ...look() })) })]); $('saving').textContent = 'Image copied.'; } catch { $('saving').textContent = 'This browser cannot copy images. Download it instead.'; } };
async function record(button, make, extension) {
  const all = [...$('shareBox').querySelectorAll('button:not(.close)')]; all.forEach(b => { b.disabled = true; });
  try { const blob = await make(data, look(), k => { $('saving').textContent = `Filming, ${Math.round(k * 100)}%`; }); download(blob, slug() + '-after-dark.' + extension(blob)); $('saving').textContent = `Done, ${(blob.size / 1048576).toFixed(1)} MB.`; }
  catch (e) { console.error(e); $('saving').textContent = 'That did not work in this browser. Try the other format.'; }
  finally { all.forEach(b => { b.disabled = false; }); button.focus(); }
}
$('saveGif').onclick = e => record(e.target, toGIF, () => 'gif'); $('saveVideo').onclick = e => record(e.target, toVideo, b => b.type.includes('mp4') ? 'mp4' : 'webm');
$('saveSvg').onclick = () => saveSVG(look());
function skyline(clear) {
  const city = new City(data, { ...look(), width: 640, height: 260, wide: false, limit: 12, milestones: milestoneIds(data) }), s = new Surface(640, clear ? city.water : 260); city.setDay(stage.city.day);
  if (clear) { city.drawTowers(s, { t: 4, still: true }); city.drawFront(s, { t: 4 }); } else city.draw(s, { t: 4 });
  return s.scaled(3);
}
$('savePng').onclick = async () => download(await toPNG(skyline(false)), slug() + '-skyline.png'); $('saveClear').onclick = async () => download(await toPNG(skyline(true)), slug() + '-transparent.png');

// ---- Local history ----
$('command').textContent = command + ' > ~/after-dark.log';
$('load').onclick = () => { $('importError').textContent = ''; $('importer').showModal(); };
async function importFile(file) {
  if (!file) return;
  $('importError').textContent = '';
  try {
    if (file.size > 64 * 1048576) throw Error('Choose a file under 64 MB. Add -n 5000 after git log to take only recent commits.');
    const depth = $('depth').value, people = depth === 'people';
    const next = parseLog(await file.text(), $('repo').value || file.name.replace(/\.\w+$/, '') || 'my-project', people || depth === 'auto' || depth === 'files' ? people ? 'auto' : depth : Number(depth), { by: people ? 'contributors' : 'folders', limit: 24, asOf: Math.floor(Date.now() / 864e5) });
    next.private = true; next.notes = ['Read from a file on this device.']; job?.abort(); busy(false); target = null; split(false); $('importer').close(); document.body.classList.replace('home', 'city'); await reveal(next); $('plate').hidden = false; $('timeline').hidden = data.rows.length < 2; $('frozen').hidden = data.rows.length > 1; scrollTo({ top: 0 }); if (!offline) history.pushState(null, '', location.pathname);
  } catch (e) { if (!$('importer').open) $('importer').showModal(); $('importError').textContent = e.message; }
  finally { $('file').value = ''; }
}
$('file').onchange = e => importFile(e.target.files[0]);
addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('choose').classList.add('over'); } });
addEventListener('dragleave', () => $('choose').classList.remove('over'));
addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); $('choose').classList.remove('over'); importFile(e.dataTransfer.files[0]); } });
$('tokenForm').onsubmit = e => { e.preventDefault(); const value = $('token').value.trim(); if (!/^[\w-]{20,255}$/.test(value)) { toast('That does not look like a GitHub token.'); return; } setToken(value); $('token').value = ''; $('limit').close(); toast('Token kept for this tab only.'); const next = parseTarget($('target').value); if (!next.error) open(next); };

// ---- Gallery ----
async function explore() {
  const { cities } = await galleryIndex();
  $('tries').replaceChildren('Try', ...cities.filter(c => c.featured).slice(0, 4).map(c => el('button', { className: 'link', onclick: () => open(parseTarget(c.name)) }, c.name)));
  const watch = new IntersectionObserver(entries => entries.forEach(async e => { if (!e.isIntersecting) return; watch.unobserve(e.target); const c = e.target.city, d = await gallerySnapshot(c.name); if (!d) return; const s = new Surface(300, 150), town = new City(d, { theme: c.theme, width: 300, height: 150, limit: 7, wide: false, milestones: milestoneIds(d).filter(m => m === 'skyscraper' || m === 'space') }); town.draw(s, { t: 9, x: Math.max(0, town.W - 300 >> 1) }); toCanvas(s, e.target.querySelector('canvas')); }), { rootMargin: '300px' });
  $('gallery').replaceChildren(...cities.map(c => { const b = el('button', { onclick: () => { apply({ theme: c.theme }); open(parseTarget(c.name)); } }, el('canvas', { width: 300, height: 150, 'aria-hidden': 'true' }), el('b', {}, c.name), el('span', {}, c.note)); b.city = c; watch.observe(b); return el('li', {}, b); }));
}

// ---- Keys and secrets ----
let typed = [];
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (document.body.classList.contains('focus')) $('full').click(); else if (stage.pinned !== null) { stage.pinned = null; tip(null); mark(); stage.wake(); } else if (stage.cam.z > 1) stage.look(stage.center(), 0, 1); }
  if (e.target.closest?.('input,select,textarea')) return;
  typed = [...typed, e.key.toLowerCase()].slice(-10);
  if (typed.join() === 'arrowup,arrowup,arrowdown,arrowdown,arrowleft,arrowright,arrowleft,arrowright,b,a') { stage.kaiju(); toast('Something is moving behind the towers.'); }
  if (typed.slice(-4).join('') === 'ship') { stage.party(); toast('Shipped.'); }
});
console.log('%c▟▙ Git After Dark %c\nThe moon does not like being poked. The water is not empty. Type "ship" when you ship.', 'color:#b79aff;font-weight:bold', 'color:inherit');

// ---- Start ----
stage.box = stage.measure();
if (offline) {
  document.body.classList.replace('home', 'city'); $('headline').textContent = 'Git After Dark'; $('privacy').textContent = 'Generated on your machine. This page makes no network requests.';
  embedded.modes = null; apply({ theme: themes[embedded.theme] ? embedded.theme : 'twilight' }); if (embedded.labels) $('labels').click(); $('load').textContent = 'Open another history file'; reveal(embedded, { instant: true });
} else { explore(); route(); }
