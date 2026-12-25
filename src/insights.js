// Plain facts about a dataset. Every function returns null when the data cannot support an answer.
import { snapshot, lastDay, dateOf } from './history.js';
import { landmarks } from './landmarks.js';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const num = n => n.toLocaleString('en-US');
export const hourName = h => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');

/** Longest run of consecutive days with a commit. Needs real daily data. */
export function longestStreak(days) {
  let best = { length: 0, from: 0 }, run = 0, previous = null;
  for (const [day, n] of days) {
    if (!n) continue;
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    if (run > best.length) best = { length: run, from: day - run + 1 };
    previous = day;
  }
  return best;
}
/** Years since creation when today falls within three days of the date, else 0. */
export function anniversary(created, today) {
  if (!created || !today) return 0;
  const from = new Date(created * 864e5), now = new Date(today * 864e5);
  for (const year of [now.getUTCFullYear() - 1, now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
    const day = Date.UTC(year, from.getUTCMonth(), from.getUTCDate()) / 864e5;
    if (Math.abs(day - today) <= 3 && year > from.getUTCFullYear()) return year - from.getUTCFullYear();
  }
  return 0;
}

export function stats(data) {
  const end = lastDay(data), { commits: counted, areas } = snapshot(data, end), start = data.first ?? data.rows[0]?.[0] ?? end;
  const daily = !data.step && data.complete !== false && !data.still ? data.rows.map(r => [r[0], r[1]]) : data.lastYear || null;
  const streak = daily ? longestStreak(daily) : null;
  const known = data.sampled ? null : data.total ?? counted;
  let peak = null;
  if (data.hours && data.hoursFrom >= 10) {
    const byHour = Array.from({ length: 24 }, (_, h) => DAYS.reduce((n, _d, d) => n + data.hours[d * 24 + h], 0)), byDay = DAYS.map((_, d) => data.hours.slice(d * 24, d * 24 + 24).reduce((a, b) => a + b, 0));
    peak = { hour: byHour.indexOf(Math.max(...byHour)), day: byDay.indexOf(Math.max(...byDay)), dayName: DAYS[byDay.indexOf(Math.max(...byDay))], byHour, byDay, from: data.hoursFrom, note: data.hoursNote || null };
  }
  const busiest = areas.filter(a => a.count).sort((a, b) => b.count - a.count)[0] || null;
  return {
    commits: known, counted, sampled: data.sampled || 0, start, end, people: data.people ?? null, streak: streak?.length ? { ...streak, scope: daily === data.lastYear ? 'in the last 12 months' : 'all time' } : null,
    peak, busiest, languages: data.languages || [], areas: areas.filter(a => a.count).length + (data.omitted || 0), active: data.rows.length, anniversary: data.kind === 'user' ? 0 : anniversary(data.created ?? start, data.asOf), quiet: data.asOf && data.rows.length ? data.asOf - data.rows.at(-1)[0] : 0
  };
}

/** Which landmarks this history has earned, with progress towards the rest. */
export function achievements(data, s = stats(data)) {
  const facts = { commits: s.commits ?? s.counted, streak: s.streak?.length || 0, people: s.people || 0, anniversary: s.anniversary };
  return landmarks.map(l => ({ id: l.id, name: l.name, rule: l.rule, earned: l.need(facts), progress: l.goal ? Math.min(1, facts.commits / l.goal) : l.id === 'lighthouse' ? Math.min(1, facts.streak / 14) : l.id === 'wheel' ? Math.min(1, facts.people / 10) : facts.anniversary ? 1 : 0 }));
}
export const milestoneIds = data => achievements(data).filter(a => a.earned).map(a => a.id);

/** A playful title backed by the number that earned it. */
export function personality(data, s = stats(data)) {
  const found = [], add = (id, name, score, line, because) => found.push({ id, name, score, line, because });
  if (s.peak && s.peak.from >= 20) {
    const total = s.peak.byHour.reduce((a, b) => a + b, 0), share = list => list.reduce((n, h) => n + s.peak.byHour[h], 0) / total, pct = v => Math.round(v * 100) + '%', scope = `of ${num(s.peak.from)} commits`;
    const late = share([22, 23, 0, 1, 2, 3, 4]), early = share([5, 6, 7, 8]), office = share([9, 10, 11, 12, 13, 14, 15, 16, 17]), weekend = (s.peak.byDay[0] + s.peak.byDay[6]) / total;
    add('night', 'Night Owl', late / .29, 'The city hums loudest when everyone else has logged off.', `${pct(late)} ${scope} landed between 10 pm and 5 am`);
    add('early', 'Early Bird', early / .24, 'First lights on, first coffee gone, first commit in.', `${pct(early)} ${scope} landed between 5 and 9 am`);
    add('weekend', 'Weekend Warrior', weekend / .36, 'Saturday is not a day off. It is a head start.', `${pct(weekend)} ${scope} landed on a weekend`);
    add('office', 'Nine to Fiver', office / .72 * (1 - weekend), 'Regular hours, tidy streets, trains on time.', `${pct(office)} ${scope} landed between 9 am and 6 pm`);
  }
  const weeks = new Set(data.rows.map(r => Math.floor(r[0] / 7))), span = Math.max(1, Math.ceil((s.end - s.start + 1) / 7)), steady = weeks.size / span;
  if (!data.sampled && !data.still && data.complete !== false && span >= 12) {
    add('steady', 'Consistent Builder', steady / .74, 'Brick by brick, week after week.', `Active in ${num(weeks.size)} of ${num(span)} weeks`);
    const top = [...data.rows].sort((a, b) => b[1] - a[1]).slice(0, Math.max(1, Math.round(data.rows.length * .1))).reduce((n, r) => n + r[1], 0) / Math.max(1, s.counted);
    if (!data.step && data.rows.length >= 20) add('sprint', 'Sprinter', top / .52, 'Quiet for ages, then a whole district overnight.', `The busiest tenth of active days holds ${Math.round(top * 100)}% of commits`);
  }
  if (data.kind === 'user') { add('polyglot', 'Polyglot', s.languages.length / 7, 'Every street sign in a different language.', `${s.languages.length} main languages across public repositories`); if (s.areas >= 12 && !data.org) add('planner', 'City Planner', s.areas / 34, 'Always breaking ground somewhere new.', `Commits spread over ${num(s.areas)} repositories`); }
  if (s.people >= 40) add('metropolis', 'Metropolis', Math.min(1.6, s.people / 130), 'So many builders that nobody knows all the shortcuts.', `${data.peopleCapped ? 'At least ' : ''}${num(s.people)} contributors`);
  if (data.asOf && s.quiet > 365) add('sleeping', 'Sleeping City', 1 + Math.min(.6, s.quiet / 2500), 'The lights are low, but the streets are still there.', `No commits since ${dateOf(s.end - s.quiet)}`);
  found.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  const best = found[0];
  if (!best || best.score < .55) return s.counted < 20 ? { id: 'fresh', name: 'Fresh Foundations', line: 'Every skyline starts with one lamp post.', because: `${num(s.counted)} ${s.counted === 1 ? 'commit' : 'commits'} so far` } : best ? { ...best } : { id: 'quiet', name: 'Quiet Architect', line: 'Lets the skyline do the talking.', because: `${num(s.counted)} commits on record` };
  return best;
}
