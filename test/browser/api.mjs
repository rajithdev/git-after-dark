// A small, predictable GitHub for browser tests. Nothing in these tests touches the real API.
const DAY = 864e5, iso = back => new Date(Date.now() - back * DAY).toISOString();
const headers = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Link, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Resource, X-RateLimit-Limit, Retry-After' };
const people = ['ada', 'grace', 'linus', '<img src=x onerror=alert(1)>'];
const commits = Array.from({ length: 80 }, (_, i) => ({ sha: 'c' + i, author: { login: people[i % 4] }, commit: { author: { name: 'n', date: iso(i * 3) }, committer: { date: iso(i * 3) } } }));
const folders = { src: 60, docs: 25, test: 15, tools: 8, assets: 4, examples: 2 };
const info = name => ({ full_name: name, html_url: 'https://github.com/' + name, private: false, created_at: iso(400), stargazers_count: 1234, forks_count: 5, language: 'JavaScript', description: '<script>alert(1)</script>' });

/** `state.mode` picks an answer: ok, missing, limit, offline, empty, slow. `state.calls` lists every request. */
export async function mockGitHub(page, state = {}) {
  Object.assign(state, { mode: state.mode || 'ok', calls: [] });
  await page.route('https://api.github.com/**', async route => {
    const request = route.request(), path = request.url().replace('https://api.github.com', ''), send = (body, status = 200, extra = {}) => route.fulfill({ status, headers: { ...headers, 'x-ratelimit-remaining': '41', 'x-ratelimit-limit': '60', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800), 'x-ratelimit-resource': 'core', ...extra }, contentType: 'application/json', body: JSON.stringify(body) });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...headers, 'access-control-allow-headers': '*, Authorization, X-GitHub-Api-Version', 'access-control-allow-methods': 'GET, POST' } });
    state.calls.push({ path, authorization: await request.headerValue('authorization') });
    if (state.mode === 'offline') return route.abort('internetdisconnected');
    if (state.mode === 'limit' && !state.calls.at(-1).authorization) return send({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' });
    if (state.mode === 'missing') return send({ message: 'Not Found' }, 404);
    if (state.mode === 'slow') await new Promise(r => setTimeout(r, 1500));
    const repo = /^\/repos\/([^/]+\/[^/?]+)(.*)$/.exec(path);
    if (repo) {
      const [, name, rest] = repo, folder = /[?&]path=(\w+)/.exec(rest)?.[1];
      if (!rest) return send(info(name));
      if (rest.startsWith('/commits') && state.mode === 'empty') return send({ message: 'Git Repository is empty.' }, 409);
      if (folder) return send(commits.slice(0, folders[folder] ?? 1));
      if (rest.startsWith('/commits')) return send(commits);
      if (rest.startsWith('/languages')) return send({ JavaScript: 9000, CSS: 900 });
      if (rest.startsWith('/git/trees')) return send({ tree: Object.keys(folders).flatMap(f => [{ path: f + '/index.js', type: 'blob', size: 10 }, { path: f + '/a.css', type: 'blob', size: 5 }]) });
      return send([]);
    }
    if (/^\/users\/[^/]+\/repos/.test(path)) return send([{ full_name: 'ada/engine', private: false, language: 'C', stargazers_count: 4 }, { full_name: 'ada/notes', private: false, language: 'Python', stargazers_count: 2 }]);
    if (path.startsWith('/users/')) return send({ login: 'ada', html_url: 'https://github.com/ada', created_at: iso(900), public_repos: 2, name: 'Ada' });
    if (path.startsWith('/search/commits')) return send({ total_count: 80, items: commits.map((c, i) => ({ ...c, repository: { full_name: i % 3 ? 'ada/engine' : 'ada/notes', private: false } })) });
    return send({ message: 'Not Found' }, 404);
  });
  return state;
}
/** Fails a test when the page logs an error. Pass patterns for the ones a test provokes on purpose. */
export function watch(page, allowed = []) {
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !allowed.some(a => a.test(m.text()))) problems.push(m.text()); });
  return problems;
}
export const settled = page => page.waitForFunction(() => document.body.classList.contains('city') && !document.getElementById('plate').hidden && document.getElementById('work').hidden);
/** Pixels of the live canvas, thinned out. */
export const pixels = (page, id = 'city') => page.evaluate(id => { const c = document.getElementById(id), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 7, colors = new Set(); for (let i = 0; i < d.length; i += 52) { h = h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 | 0; colors.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); } return { hash: h, colors: colors.size }; }, id);
