import test from 'node:test';
import assert from 'node:assert/strict';
import { achievements, anniversary, longestStreak, milestoneIds, personality, stats } from '../src/insights.js';

const day = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
const make = (days, extra = {}) => ({ name: 'x', names: ['src/'], langs: [null], omitted: 0, by: 'folders', rows: days.map(([d, n]) => [d, n, [[0, n, 0, 0]]]), asOf: days.at(-1)[0], ...extra });
const hours = f => { const h = new Array(168).fill(0); f(h); return { hours: h, hoursFrom: h.reduce((a, b) => a + b, 0) }; };

test('streaks need consecutive days', () => {
  assert.deepEqual(longestStreak([[1, 1], [2, 1], [4, 1], [5, 2], [6, 1], [9, 1]]), { length: 3, from: 4 });
  assert.deepEqual(longestStreak([[1, 0]]), { length: 0, from: 0 });
});
test('anniversaries, across new year and never in the first year', () => {
  assert.equal(anniversary(day(2020, 5, 10), day(2026, 5, 11)), 6);
  assert.equal(anniversary(day(2020, 12, 31), day(2027, 1, 2)), 6);
  assert.equal(anniversary(day(2026, 5, 10), day(2026, 5, 10)), 0);
  assert.equal(anniversary(day(2020, 5, 10), day(2026, 8, 1)), 0);
  assert.equal(anniversary(day(2024, 2, 29), day(2026, 3, 1)), 2);
});
test('landmarks unlock exactly at their thresholds', () => {
  const at = (n, more) => milestoneIds(make([[1, n]], more));
  assert.deepEqual(at(99), []);
  assert.deepEqual(at(100), ['clock']);
  assert.deepEqual(at(500), ['clock', 'station']);
  assert.deepEqual(at(1000), ['clock', 'station', 'skyscraper']);
  assert.deepEqual(at(5000), ['clock', 'station', 'skyscraper', 'airport']);
  assert.deepEqual(at(10000, { people: 10 }), ['clock', 'station', 'skyscraper', 'airport', 'space', 'wheel']);
  assert.ok(milestoneIds(make(Array.from({ length: 14 }, (_, i) => [i, 1]))).includes('lighthouse'));
  assert.ok(milestoneIds(make([[day(2020, 1, 5), 1], [day(2026, 1, 5), 1]], { created: day(2020, 1, 5), kind: 'repo' })).includes('fireworks'));
  assert.ok(achievements(make([[1, 50]])).every(a => a.progress >= 0 && a.progress <= 1));
});
test('sampled data never claims a total', () => {
  const s = stats(make([[1, 40]], { sampled: 40, total: null, complete: false }));
  assert.equal(s.commits, null);
  assert.equal(s.streak, null);
});
test('characters come with the number that earned them', () => {
  const who = (extra, days = [[1, 30]]) => personality(make(days, extra));
  const owl = who(hours(h => { h[2 * 24 + 23] = 60; h[3 * 24 + 14] = 40; }));
  assert.equal(owl.id, 'night'); assert.match(owl.because, /60% of 100 commits/);
  assert.equal(who(hours(h => { h[6 * 24 + 14] = 60; h[3 * 24 + 14] = 40; })).id, 'weekend');
  assert.equal(who(hours(h => { h[3 * 24 + 6] = 60; h[3 * 24 + 14] = 40; })).id, 'early');
  assert.equal(who(hours(h => { for (let d = 1; d < 6; d++) h[d * 24 + 11] = 20; })).id, 'office');
  assert.equal(who({}, Array.from({ length: 40 }, (_, i) => [i * 7, 3])).id, 'steady');
  assert.equal(who({}, [[1, 2]]).id, 'fresh');
  assert.equal(who({ asOf: 2000 }, [[1, 200]]).id, 'sleeping');
});
