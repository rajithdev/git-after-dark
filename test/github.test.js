import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHub, mirrors, tally } from '../src/github.js';
import { snapshot, lastDay } from '../src/history.js';
import { stats } from '../src/insights.js';

const NOW = Date.UTC(2026, 11, 26, 12), DAY = 864e5, iso = back => new Date(NOW - back * DAY).toISOString().replace('.000', '');
const commit = (i, login, back) => ({ sha: 'sha' + i, author: login ? { login } : null, commit: { author: { name: 'Name ' + i, date: iso(back) }, committer: { date: iso(back) } } });
const info = (extra = {}) => ({ full_name: 'ada/engine', html_url: 'https://github.com/ada/engine', private: false, created_at: iso(900), stargazers_count: 7, forks_count: 1, language: 'C', description: 'x', ...extra });

/** A stand-in for api.github.com. Routes are [pattern, answer]; the first match wins. */
function fake(routes, options = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const path = url.replace('https://api.github.com', ''); calls.push({ path, init });
    for (const [pattern, answer] of routes) {
      const m = pattern.exec(path); if (!m) continue;
      const { status = 200, body = null, headers = {} } = typeof answer === 'function' ? answer(m, init) : answer;
      return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
    }
    return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
  };
  return { calls, client: new GitHub({ fetch, now: () => NOW, wait: async () => {}, ...options }) };
}
const last = page => ({ link: `<https://api.github.com/x?per_page=100&page=2>; rel="next", <https://api.github.com/x?per_page=100&page=${page}>; rel="last"` });

test('a small repository is counted commit by commit', async () => {
  const list = [commit(3, 'ada', 1), commit(2, 'bob', 2), commit(1, 'ada', 400)];
  const { client, calls } = fake([[/\/commits\?per_page=100$/, { body: list }], [/languages/, { body: { C: 90, Shell: 10 } }], [/punch_card/, { status: 202 }], [/git\/trees/, { body: { tree: [{ path: 'src/a.c', type: 'blob', size: 9 }, { path: 'lib/b.c', type: 'blob', size: 9 }, { path: 'doc/c.md', type: 'blob', size: 9 }] } }], [/path=(\w+)/, m => ({ body: m[1] === 'src' ? list : list.slice(0, 1) })], [/\/repos\/ada\/engine$/, { body: info() }]]);
  const people = await client.repo('ada', 'engine', { by: 'contributors' });
  assert.equal(people.total, 3);
  assert.deepEqual(people.names, ['ada', 'bob']);
  assert.ok(people.complete && people.daily);
  assert.equal(snapshot(people, lastDay(people)).commits, 3);
  const folders = await client.repo('ada', 'engine', { by: 'folders' });
  assert.deepEqual(folders.names, ['src/', 'doc/', 'lib/']);
  assert.equal(folders.rows.reduce((n, r) => n + r[1], 0), 3);
  assert.ok(calls.every(c => !c.init.headers.Authorization), 'no token means no header');
});
test('a large repository uses contributor statistics and says what is missing', async () => {
  const week = back => Math.floor((NOW - back * DAY) / 1000 / 86400 / 7) * 7 * 86400;
  const people = Array.from({ length: 100 }, (_, i) => ({ total: 100 - i, author: { login: 'p' + i }, weeks: [{ w: week(700), c: 99 - i, a: 5, d: 1 }, { w: week(10), c: 1, a: 1, d: 0 }] }));
  let asked = 0;
  const { client } = fake([[/commits\?per_page=100&page=90$/, { body: [commit(1, 'p0', 890)] }], [/commits\?per_page=100$/, { body: Array.from({ length: 100 }, (_, i) => commit(i, 'p1', 1)), headers: last(90) }], [/languages/, { body: { C: 5 } }], [/stats\/contributors/, () => ++asked < 3 ? { status: 202 } : { body: people }], [/stats\//, { status: 202 }], [/engine$/, { body: info() }]]);
  const d = await client.repo('ada', 'engine', { by: 'contributors' });
  assert.equal(asked, 3, 'waits while GitHub is counting');
  assert.equal(d.total, 8901);
  assert.equal(d.names.length, 24);
  assert.equal(d.omitted, 76);
  assert.ok(d.peopleCapped && !d.complete);
  assert.match(d.notes.join(' '), /top 100 contributors.*5,050 of the 8,901 commits/);
  assert.match(d.notes.join(' '), /weekly steps/);
  assert.equal(stats(d).commits, 8901);
  assert.equal(stats(d).streak, null, 'weekly data cannot prove a daily streak');
});
test('without statistics the newest commits are shown and labelled', async () => {
  const { client } = fake([[/page=9$/, { body: [commit(1, 'x', 800)] }], [/commits\?per_page=100$/, { body: [commit(5, 'ada', 1), commit(6, 'ada', 2)], headers: last(9) }], [/languages/, { body: {} }], [/stats\//, { status: 202 }], [/engine$/, { body: info() }]]);
  const d = await client.repo('ada', 'engine', { by: 'contributors' });
  assert.equal(d.complete, false);
  assert.match(d.notes.join(' '), /newest 2 commits of 801/);
});
test('errors become sentences with a kind the page can act on', async () => {
  const reset = Math.floor(NOW / 1000) + 1800, cases = [
    [{ status: 404, body: { message: 'Not Found' } }, 'missing', /no public repository/],
    [{ status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset), 'x-ratelimit-resource': 'core' } }, 'limit', /60 requests an hour/],
    [{ status: 403, body: { message: 'You have exceeded a secondary rate limit' }, headers: { 'retry-after': '60' } }, 'limit', /./],
    [{ status: 401, body: {} }, 'token', /token/], [{ status: 451, body: {} }, 'blocked', /legal/], [{ status: 502, body: {} }, 'server', /trouble/]
  ];
  for (const [answer, kind, words] of cases) await assert.rejects(fake([[/./, answer]]).client.repo('a', 'b'), e => { assert.equal(e.kind, kind); assert.match(e.message, words); if (kind === 'limit') assert.ok(e.reset > NOW); return true; });
  await assert.rejects(fake([[/commits/, { status: 409, body: { message: 'Git Repository is empty.' } }], [/./, { body: info() }]]).client.repo('a', 'b'), { kind: 'empty' });
  await assert.rejects(fake([[/./, { body: info({ private: true }) }]]).client.repo('a', 'b'), { kind: 'missing' });
  await assert.rejects(new GitHub({ fetch: async () => { throw TypeError('Failed to fetch'); } }).user('a'), { kind: 'network' });
  const stop = new AbortController(); stop.abort();
  await assert.rejects(new GitHub({ signal: stop.signal, fetch: async () => { throw new DOMException('x', 'AbortError'); } }).user('a'), { kind: 'cancelled' });
});
const found = (repo, i, back, hidden = false) => ({ sha: 's' + i, repository: { full_name: repo, private: hidden }, commit: { author: { date: iso(back) }, committer: { date: iso(back) } } });
const account = { login: 'ada', html_url: 'https://github.com/ada', created_at: iso(2000), public_repos: 2, name: 'Ada' }, owned = [{ full_name: 'ada/one', private: false, language: 'C', stargazers_count: 3 }, { full_name: 'ada/secret', private: true, language: 'Rust', stargazers_count: 90 }];

test('a profile only ever counts public work', async () => {
  const { client, calls } = fake([[/search\/commits/, { body: { total_count: 3, items: [found('ada/one', 1, 5), found('ada/one', 2, 9), found('ada/secret', 3, 3, true)] } }], [/users\/ada\/repos/, { body: owned }], [/users\/ada$/, { body: account }]]);
  const d = await client.user('ada');
  assert.deepEqual(d.names, ['one']);
  assert.equal(d.total, 2);
  assert.equal(d.stars, 3);
  assert.doesNotMatch(JSON.stringify(d), /secret|Rust/);
  assert.ok(calls.filter(c => c.path.includes('/search/')).every(c => /is:public/.test(c.path) && /user:ada/.test(c.path)));
});
test('a busy profile is sampled, never extrapolated', async () => {
  let n = 0;
  const { client } = fake([[/search\/commits/, () => ({ body: { total_count: 48211, items: Array.from({ length: 100 }, (_, i) => found('ada/one', ++n, 1 + (n * 7) % 1900)) } })], [/users\/ada\/repos/, { body: owned }], [/users\/ada$/, { body: account }]]);
  const d = await client.user('ada');
  assert.equal(d.total, null);
  assert.equal(d.sampled, n);
  assert.equal(stats(d).commits, null);
  assert.doesNotMatch(JSON.stringify(d), /48211|48,211/);
  assert.match(d.notes.join(' '), /^.*Sampled 9?\d+ commits spread evenly/);
});
test('hitting the search limit half way keeps what was read', async () => {
  let n = 0;
  const { client } = fake([[/search\/commits/, () => ++n > 2 ? { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1', 'x-ratelimit-resource': 'search' } } : { body: { total_count: 500, items: Array.from({ length: 100 }, (_, i) => found('ada/one', n * 1000 + i, i + n)) } }], [/users\/ada\/repos/, { body: owned }], [/users\/ada$/, { body: account }]]);
  const d = await client.user('ada');
  assert.equal(d.sampled, 200);
  assert.equal(d.complete, false);
  assert.match(d.notes.join(' '), /Read 200 commits before GitHub/);
});
test('with a token, private repositories are dropped from the calendar and slow queries are split', async () => {
  let slow = 0;
  const node = (name, isPrivate, commitCount) => ({ repository: { nameWithOwner: name, isPrivate, stargazerCount: 1, primaryLanguage: { name: 'C' } }, contributions: { nodes: [{ occurredAt: iso(3), commitCount }] } });
  const { client, calls } = fake([[/graphql/, (m, init) => { const { query } = JSON.parse(init.body); if (/contributionYears/.test(query)) return { body: { data: { user: { contributionsCollection: { contributionYears: [2026] } } } } }; const windows = [...query.matchAll(/w(\d):/g)]; if (windows.length > 2) { slow++; return { status: 502, body: {} }; } return { body: { data: { user: Object.fromEntries(windows.map(([, k]) => ['w' + k, { commitContributionsByRepository: /10-01/.test(query) && k === '1' ? [node('ada/one', false, 4), node('ada/secret', true, 50), node('other/lib', false, 2)] : [] }])) } } }; }], [/search/, { body: { items: [] } }], [/users\/ada\/repos/, { body: owned }], [/users\/ada$/, { body: account }]], { token: 'not-a-real-token' });
  const d = await client.user('ada');
  assert.equal(slow, 1);
  assert.equal(d.total, 6);
  assert.deepEqual(d.names, ['one', 'other/lib']);
  assert.doesNotMatch(JSON.stringify(d), /secret|not-a-real-token/);
  assert.ok(calls.every(c => !c.path.includes('not-a-real-token')));
});
test('empty accounts and organisations are told apart from missing ones', async () => {
  await assert.rejects(fake([[/search/, { body: { total_count: 0, items: [] } }], [/repos\?/, { body: [] }], [/users\/ada$/, { body: { ...account, public_repos: 0 } }]]).client.user('ada'), e => e.kind === 'empty' && /no public repositories yet/.test(e.message));
  await assert.rejects(fake([]).client.user('ada'), e => e.kind === 'missing' && /no GitHub account/.test(e.message));
});
test('tally and mirror detection', () => {
  const t = tally([[1, 'a'], [1, 'a'], [2, 'b'], [2, 'c', 5]], 2);
  assert.deepEqual([t.names, t.omitted], [['c', 'a'], 1]);
  assert.deepEqual(t.rows, [[1, 2, [[1, 2, 0, 0]]], [2, 6, [[0, 5, 0, 0]]]]);
  const days = Array.from({ length: 20 }, (_, i) => i * 3), list = [...days.map(d => [d, 'real', d % 4 + 1]), ...days.map(d => [d, 'copy', d % 4 + 1]), ...days.map(d => [d + 1, 'other', 1])];
  assert.deepEqual([...mirrors(list, new Map([['real', 900], ['copy', 2]]))], ['copy']);
});
