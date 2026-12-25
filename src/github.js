// GitHub client. Runs in the browser without a token and in Node with one.
// Every number it returns was counted by GitHub or by us from commits GitHub returned. When a limit
// cuts a list short, the dataset says so in `notes`.
import { DAY, clean, dayOf, localHour } from './history.js';
import { langOf, mainLanguage } from './languages.js';

const API = 'https://api.github.com';
const BUILDINGS = 24;
const plural = (n, word) => n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's');

export class GitHubError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra); }
}
const pause = (ms, signal) => new Promise((resolve, reject) => {
  const id = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); reject(new GitHubError('cancelled', 'Cancelled')); }, { once: true });
});
const lastPage = link => Number(/[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(link || '')?.[1] || 1);

export class GitHub {
  constructor({ token = '', fetch: get = globalThis.fetch.bind(globalThis), signal, onStep = () => {}, wait = pause, now = Date.now } = {}) {
    Object.assign(this, { token, get, signal, onStep, wait, now });
    this.rate = { core: null, search: null };
  }
  get today() { return Math.floor(this.now() / 1000 / DAY); }

  async request(path, { body, allow = [] } = {}) {
    let response;
    const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    const timer = AbortSignal.timeout?.(body ? 45000 : 25000), signal = this.signal && timer && AbortSignal.any ? AbortSignal.any([this.signal, timer]) : this.signal || timer;
    try { response = await this.get(API + path, { headers, signal, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) }); }
    catch (e) {
      if (this.signal?.aborted) throw new GitHubError('cancelled', 'Cancelled');
      throw new GitHubError('network', e?.name === 'TimeoutError' ? 'GitHub took too long to answer. Try again in a moment.' : 'Could not reach GitHub. Check your connection, or whether an extension blocks api.github.com.');
    }
    const h = name => response.headers.get(name), bucket = h('x-ratelimit-resource') || (path.startsWith('/search') ? 'search' : 'core');
    if (h('x-ratelimit-remaining') !== null) this.rate[bucket] = { limit: Number(h('x-ratelimit-limit')), remaining: Number(h('x-ratelimit-remaining')), reset: Number(h('x-ratelimit-reset')) * 1000 };
    const { status } = response;
    if (status === 202 || status === 204 || allow.includes(status)) return { status, data: null, link: '' };
    if (response.ok) {
      try { return { status, data: await response.json(), link: h('link') || '' }; }
      catch { throw this.signal?.aborted ? new GitHubError('cancelled', 'Cancelled') : new GitHubError('network', 'GitHub’s answer was cut off. Try again in a moment.'); }
    }
    let message = '';
    try { message = String((await response.json()).message || '').slice(0, 200); } catch { /* not JSON */ }
    if (status === 401) throw new GitHubError('token', 'GitHub rejected that access token. It may have expired.');
    if (status === 429 || status === 403 && (h('x-ratelimit-remaining') === '0' || h('retry-after') || /rate limit/i.test(message))) {
      const reset = h('retry-after') ? this.now() + Number(h('retry-after')) * 1000 : Number(h('x-ratelimit-reset') || 0) * 1000 || this.now() + 60000;
      throw new GitHubError('limit', bucket === 'search' ? 'GitHub allows ten searches a minute without a token.' : this.token ? 'This token has used its hourly GitHub allowance.' : 'GitHub allows 60 requests an hour from one network without a token, and they are used up.', { reset, bucket });
    }
    if (status === 404) throw new GitHubError('missing', 'Not found');
    if (status === 409) throw new GitHubError('empty', 'This repository has no commits yet.');
    if (status === 451) throw new GitHubError('blocked', 'GitHub has taken this repository down for legal reasons.');
    throw new GitHubError(status >= 500 ? 'server' : 'request', status >= 500 ? 'GitHub is having trouble right now. Try again shortly.' : message || 'GitHub answered with an error (' + status + ').', { status });
  }
  /** Statistics are computed on demand. GitHub answers 202 until they are ready. */
  async stats(path, tries = 5) {
    for (let i = 0; i < tries; i++) {
      const { status, data } = await this.request(path, { allow: [422] });
      if (status !== 202) return Array.isArray(data) ? data : null;
      if (i === tries - 1) break;
      if (i === 0) this.onStep('GitHub is counting commits');
      await this.wait([1200, 2000, 3200, 4500][i] || 4500, this.signal);
    }
    return null;
  }

  // ---- Repositories ----

  async repo(owner, name, { by = 'auto' } = {}) {
    this.onStep('Finding ' + owner + '/' + name);
    let info;
    try { ({ data: info } = await this.request(`/repos/${owner}/${name}`)); }
    catch (e) { if (e.kind === 'missing') throw new GitHubError('missing', `There is no public repository called ${owner}/${name}. It may be private, renamed or misspelled.`); throw e; }
    if (info.private && !this.token) throw new GitHubError('missing', 'That repository is private.');
    const path = '/repos/' + info.full_name.split('/').map(encodeURIComponent).join('/');
    this.onStep('Reading the newest commits');
    const first = await this.request(path + '/commits?per_page=100'), pages = lastPage(first.link);
    if (!first.data?.length) throw new GitHubError('empty', 'This repository has no commits yet.');
    const base = {
      name: info.full_name, kind: 'repo', url: info.html_url, private: !!info.private, created: dayOf(info.created_at), asOf: this.today, stars: info.stargazers_count, forks: info.forks_count,
      fork: !!info.fork, archived: !!info.archived, description: clean(info.description || '').slice(0, 200), language: info.language, source: 'GitHub API', lines: false, omitted: 0, notes: []
    };
    if (info.fork) base.notes.push('This is a fork, so its history includes commits made upstream.');
    this.onStep('Mixing the paint');
    const { data: languages } = await this.request(path + '/languages');
    const bytes = Object.entries(languages || {});
    base.languages = bytes.slice(0, 8); base.languageUnit = 'bytes';

    let commits = first.data, complete = pages === 1;
    if (pages > 1 && pages <= 3) { for (let page = 2; page <= pages; page++) commits = commits.concat((await this.request(`${path}/commits?per_page=100&page=${page}`)).data || []); complete = true; }
    if (complete) base.total = commits.length;
    else { this.onStep('Walking back to the first commit'); const tail = await this.request(`${path}/commits?per_page=100&page=${pages}`); base.total = (pages - 1) * 100 + tail.data.length; base.first = dayOf(tail.data.at(-1)?.commit.committer.date || info.created_at); }

    const byPeople = complete ? this.peopleFromCommits(base, commits) : await this.peopleFromStats(base, path, commits);
    const wantFolders = by === 'folders' || by === 'auto' && byPeople.names.length < 3;
    const extra = await this.habits(path, complete ? commits : null);
    Object.assign(base, extra); Object.assign(byPeople, extra);
    if (!wantFolders) return byPeople;
    try { return await this.folders(base, path, byPeople); }
    catch (e) { if (by === 'folders' || e.kind === 'cancelled') throw e; return byPeople; }
  }

  /** Day by day activity and working hours. Both are optional extras. */
  async habits(path, commits) {
    const out = {};
    try {
      this.onStep('Checking who works late');
      const card = await this.stats(path + '/stats/punch_card', commits ? 2 : 4);
      if (card?.length === 168) { out.hours = card.map(c => c[2]); out.hoursFrom = out.hours.reduce((a, b) => a + b, 0); }
      if (!commits) { const weeks = await this.stats(path + '/stats/commit_activity', 3); if (weeks) out.lastYear = weeks.flatMap(w => w.days.map((n, i) => [Math.floor(w.week / DAY) + i, n])).filter(d => d[1]); }
    } catch (e) { if (e.kind === 'cancelled') throw e; }
    return out;
  }

  peopleFromCommits(base, commits) {
    const list = commits.map(c => [dayOf(c.commit.committer?.date || c.commit.author.date), clean(c.author?.login || c.commit.author?.name || 'unknown')]);
    const built = tally(list);
    return { ...base, ...built, by: 'contributors', langs: built.names.map(() => null), people: built.names.length + built.omitted, daily: true, complete: true };
  }

  async peopleFromStats(base, path, recent) {
    this.onStep('Counting every contributor, week by week');
    const stats = await this.stats(path + '/stats/contributors');
    if (!stats?.length) {
      const sample = this.peopleFromCommits(base, recent);
      return { ...sample, complete: false, daily: false, people: null, notes: [...base.notes, `GitHub had no statistics ready, so this shows only the newest ${plural(recent.length, 'commit')} of ${base.total.toLocaleString('en-US')}. Try again in a minute for the full history.`] };
    }
    const list = stats.filter(s => s.total).sort((a, b) => b.total - a.total || (String(a.author?.login) < String(b.author?.login) ? -1 : 1)), top = list.slice(0, BUILDINGS), weeks = new Map();
    list.forEach((person, id) => person.weeks.forEach(w => {
      if (!w.c) return;
      const day = Math.floor(w.w / DAY);
      if (!weeks.has(day)) weeks.set(day, [day, 0, []]);
      const row = weeks.get(day);
      row[1] += w.c;
      if (id < top.length) row[2].push([id, w.c, w.a, w.d]);
    }));
    const counted = list.reduce((n, p) => n + p.total, 0), notes = [...base.notes], capped = stats.length >= 100 && stats.length % 100 === 0;
    if (capped) notes.push(`GitHub lists the top ${stats.length} contributors. Together they made ${counted.toLocaleString('en-US')} of the ${base.total.toLocaleString('en-US')} commits; the rest are not in the skyline.`);
    else if (counted < base.total) notes.push(`Contributor statistics leave out merge commits: ${counted.toLocaleString('en-US')} of ${base.total.toLocaleString('en-US')} commits are in the skyline.`);
    notes.push('The timeline moves in weekly steps, which is how GitHub reports it.');
    return { ...base, notes, by: 'contributors', names: top.map(p => clean(p.author?.login || 'unknown')), langs: top.map(() => null), rows: [...weeks.values()].sort((a, b) => a[0] - b[0]), omitted: list.length - top.length, people: list.length, peopleCapped: capped, step: 7, complete: !capped };
  }

  async folders(base, path, people) {
    this.onStep('Surveying the folders');
    const deep = base.languages.reduce((n, l) => n + l[1], 0) < 25e6;
    const { data } = await this.request(`${path}/git/trees/HEAD${deep ? '?recursive=1' : ''}`), tree = data?.tree || [], notes = [...base.notes];
    const size = new Map(), langs = new Map();
    const pick = depth => {
      size.clear(); langs.clear();
      for (const item of tree) {
        const parts = item.path.split('/');
        if (item.type === 'tree') { if (!deep && depth === 1) size.set(item.path, 1); continue; }
        parts.pop();
        const key = parts.slice(0, depth).join('/');
        if (!key) continue;
        size.set(key, (size.get(key) || 0) + 1);
        const lang = langOf(item.path);
        if (lang) { if (!langs.has(key)) langs.set(key, {}); langs.get(key)[lang] = (langs.get(key)[lang] || 0) + Math.min(item.size || 1, 2e5); }
      }
      return size.size;
    };
    let depth = 1;
    if (deep) while (depth < 3 && pick(depth) < 5) depth++;
    pick(depth);
    let names = [...size.keys()].sort((a, b) => size.get(b) - size.get(a) || (a < b ? -1 : 1)), files = false;
    if (names.length < 3) { names = tree.filter(i => i.type === 'blob').map(i => i.path).sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1)); files = true; }
    // One request per folder. Leave a reserve so the visitor can still open another city.
    const room = this.rate.core ? this.rate.core.remaining - (this.token ? 50 : 6) : 12, budget = Math.max(0, Math.min(this.token ? 20 : 12, room));
    if (budget < Math.min(3, names.length)) throw new GitHubError('limit', 'Folder view needs one request per folder, and this network has too few left this hour.', { reset: this.rate.core?.reset, bucket: 'core' });
    const picked = names.slice(0, budget);
    if (names.length > picked.length) notes.push(`Showing the ${picked.length} largest of ${names.length} ${files ? 'files' : 'folders'} by file count, to stay inside GitHub's request limit.`);
    let done = 0, whole = true;
    const areas = await Promise.all(picked.map(async key => {
      const { data: list, link } = await this.request(`${path}/commits?per_page=100&path=${encodeURIComponent(key)}`), pages = lastPage(link);
      this.onStep(`Surveying ${files ? 'file' : 'folder'} ${++done} of ${picked.length}`);
      let count = list.length;
      if (pages > 1) { whole = false; const end = await this.request(`${path}/commits?per_page=100&page=${pages}&path=${encodeURIComponent(key)}`).catch(e => { if (e.kind === 'limit') return null; throw e; }); count = end ? (pages - 1) * 100 + end.data.length : (pages - 1) * 100; if (!end) notes.push(`${key}/ has at least ${count.toLocaleString('en-US')} commits. The request limit stopped an exact count.`); }
      return { key, count, shas: list.map(c => [c.sha, dayOf(c.commit.committer.date)]) };
    }));
    const order = areas.filter(a => a.count).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
    if (!order.length) throw new GitHubError('empty', 'No folder history found.');
    const result = { ...people, ...base, notes, by: files ? 'files' : 'folders', depth, people: people.people, omitted: names.length - order.length, names: order.map(a => a.key + (files ? '' : '/')), langs: order.map(a => files ? langOf(a.key) : langs.has(a.key) ? mainLanguage(langs.get(a.key)) : null) };
    if (whole) {
      const days = new Map(people.rows.map(r => [r[0], [r[0], r[1], []]]));
      order.forEach((area, id) => { const hits = new Map(); area.shas.forEach(([, day]) => hits.set(day, (hits.get(day) || 0) + 1)); hits.forEach((n, day) => { if (!days.has(day)) days.set(day, [day, 0, []]); days.get(day)[2].push([id, n, 0, 0]); }); });
      if (!people.complete || !people.daily) days.forEach(row => { if (!row[2].length) days.delete(row[0]); else row[1] = Math.max(row[1], ...row[2].map(e => e[1])); });
      result.rows = [...days.values()].sort((a, b) => a[0] - b[0]); delete result.step;
    } else {
      result.rows = people.rows.map(r => [r[0], r[1], []]);
      result.totals = order.map(a => [a.count, a.shas[0]?.[1] ?? null, a.shas.filter(s => this.today - s[1] < 30).length]);
      result.still = true;
      notes.push('Folder totals are exact, but GitHub does not offer their full history here. Switch to Contributors to play the timeline, or use the command line for both.');
    }
    return result;
  }

  // ---- People and organisations ----

  async user(login) {
    this.onStep('Finding ' + login);
    let info;
    try { ({ data: info } = await this.request('/users/' + login)); }
    catch (e) { if (e.kind === 'missing') throw new GitHubError('missing', `There is no GitHub account called ${login}.`); throw e; }
    this.onStep('Listing public repositories');
    const repos = [];
    for (let page = 1; page <= (this.token ? 10 : 3); page++) { const { data } = await this.request(`/users/${info.login}/repos?per_page=100&sort=pushed&page=${page}`); repos.push(...data.filter(r => !r.private)); if (data.length < 100) break; }
    const org = info.type === 'Organization', languages = {};
    for (const r of repos) if (r.language && !r.fork) languages[r.language] = (languages[r.language] || 0) + 1;
    const base = {
      name: info.login, kind: 'user', org, by: 'repos', url: info.html_url, created: dayOf(info.created_at), asOf: this.today, title: clean(info.name || '').slice(0, 80), publicRepos: info.public_repos, stars: repos.reduce((n, r) => n + (r.fork ? 0 : r.stargazers_count), 0),
      languages: Object.entries(languages).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8), languageUnit: 'repositories', source: 'GitHub API', lines: false, notes: []
    };
    if (info.public_repos > repos.length) base.notes.push(`Language and star totals cover the ${repos.length} most recently updated of ${info.public_repos} public repositories.`);
    const known = new Map(repos.map(r => [r.full_name.toLowerCase(), r]));
    return this.token && !org ? this.calendar(base, known) : this.sampledCommits(base, known);
  }

  /** Commit search, public repositories only. Complete up to 1,000 commits, an even sample beyond that. */
  async sampledCommits(base, known, { searches = 9 } = {}) {
    const scope = (base.org ? '' : 'author:' + base.name + '+') + 'user:' + base.name + '+is:public', found = new Map();
    const search = async (range, page, order = 'desc') => {
      const { data } = await this.request(`/search/commits?q=${scope}${range}&per_page=100&sort=committer-date&order=${order}&page=${page}`, { allow: [422] });
      for (const c of data?.items || []) if (c.repository && !c.repository.private) found.set(c.repository.full_name + c.sha, c);
      return data || { total_count: 0, items: [], incomplete_results: false };
    };
    this.onStep('Collecting public commits');
    const first = await search('', 1), total = first.total_count;
    let cut = first.incomplete_results, stopped = false, used = 1;
    const windows = total > searches * 100;
    try {
      if (!windows) for (let page = 2; (page - 1) * 100 < total; page++) { this.onStep(`Collecting public commits, ${Math.min(total, page * 100)} of ${total}`); cut = (await search('', page)).incomplete_results || cut; used++; }
      else {
        // Start at the first commit rather than at sign-up, so no window is wasted on empty years.
        const oldest = (await search('', 1, 'asc')).items.map(c => dayOf(c.commit.committer.date)).filter(d => d >= base.created - 3650), begin = Math.min(...oldest, base.asOf - 1); used++;
        const parts = searches - 2, span = (base.asOf - begin + 1) / parts, day = d => new Date(d * DAY * 1000).toISOString().slice(0, 10);
        for (let i = 0; i < parts; i++) { this.onStep(`Sampling year by year, ${i + 1} of ${parts}`); await search(`+committer-date:${day(Math.floor(begin + i * span))}..${day(Math.floor(begin + (i + 1) * span) - 1)}`, 1); used++; }
      }
    } catch (e) { if (e.kind !== 'limit') throw e; stopped = true; }
    const commits = [...found.values()], notes = [...base.notes];
    if (!commits.length) throw new GitHubError('empty', base.publicRepos ? `GitHub search finds no public commits by ${base.name} in their own repositories.` : `${base.name} has no public repositories yet.`);
    const hours = new Array(168).fill(0), list = [];
    for (const c of commits) {
      const repo = c.repository.full_name, when = c.commit.committer.date;
      list.push([dayOf(when), clean(repo.toLowerCase().startsWith(base.name.toLowerCase() + '/') ? repo.slice(base.name.length + 1) : repo)]);
      const made = c.commit.author.date, offset = /([+-]\d\d):?(\d\d)$/.exec(made);
      hours[localHour(Date.parse(made) / 1000, offset ? offset[1] + offset[2] : '+0000')]++;
    }
    const built = tally(list), exact = !windows && !stopped && !cut;
    if (!exact) notes.push(windows ? `Sampled ${commits.length.toLocaleString('en-US')} commits spread evenly across the account's life. Heights compare repositories within that sample; they are not totals.` : `Read ${commits.length.toLocaleString('en-US')} commits before GitHub's search limit. Heights are based on those.`);
    notes.push(base.org ? 'Counts public repositories owned by this organisation.' : 'Counts commits in public repositories this person owns. Work in other people’s repositories needs a token or the GitHub Action.');
    return { ...base, ...built, notes, total: exact ? commits.length : null, sampled: exact ? 0 : commits.length, complete: exact, daily: exact, hours, hoursFrom: commits.length, langs: built.names.map(n => known.get((n.includes('/') ? n : base.name + '/' + n).toLowerCase())?.language || null), searches: used };
  }

  /** With a token, GitHub's own contribution data covers every public repository, day by day. */
  async calendar(base, known) {
    const query = async (text, variables) => {
      const { data } = await this.request('/graphql', { body: { query: text, variables } });
      if (data.errors?.length && !data.data?.user) throw new GitHubError(data.errors[0].type === 'RATE_LIMITED' ? 'limit' : 'request', String(data.errors[0].message).slice(0, 200));
      return data.data.user;
    };
    this.onStep('Opening the contribution calendar');
    const { contributionsCollection: { contributionYears: years } } = await query('query($login:String!){user(login:$login){contributionsCollection{contributionYears}}}', { login: base.name });
    const list = [], langs = new Map(), notes = [...base.notes], windows = [];
    // Ninety-day windows, because each repository returns at most a hundred active days.
    for (const year of [...years].sort()) for (let q = 0; q < 4; q++) { const from = Date.UTC(year, q * 3, 1), to = Date.UTC(year, q * 3 + 3, 1) - 1000; if (from <= this.now() && to >= base.created * DAY * 1000) windows.push([new Date(from).toISOString(), new Date(to).toISOString()]); }
    let crowded = false;
    const stars = new Map(), parts = [];
    for (let i = 0; i < windows.length; i += 4) parts.push(windows.slice(i, i + 4));
    const read = async part => {
      try { await readWindows(part); }
      catch (e) { // busy accounts can be too much for one query, so ask again in halves
        if (part.length < 2 || !['network', 'server', 'request'].includes(e.kind)) throw e;
        const half = part.length >> 1; await read(part.slice(0, half)); await read(part.slice(half));
      }
    };
    const readWindows = async part => {
      this.onStep('Reading ' + part[0][0].slice(0, 4));
      const user = await query(`query($login:String!){user(login:$login){${part.map(([from, to], n) => `w${n}:contributionsCollection(from:"${from}",to:"${to}"){commitContributionsByRepository(maxRepositories:100){repository{nameWithOwner isPrivate stargazerCount primaryLanguage{name}} contributions(first:100){nodes{occurredAt commitCount}}}}`).join(' ')}}}`, { login: base.name });
      for (const w of Object.values(user)) {
        if (w.commitContributionsByRepository.length >= 100) crowded = true;
        for (const { repository: r, contributions } of w.commitContributionsByRepository) {
          if (r.isPrivate) continue;
          const own = r.nameWithOwner.toLowerCase().startsWith(base.name.toLowerCase() + '/'), key = clean(own ? r.nameWithOwner.slice(base.name.length + 1) : r.nameWithOwner);
          stars.set(key, r.stargazerCount);
          if (r.primaryLanguage) langs.set(key, r.primaryLanguage.name);
          for (const n of contributions.nodes) list.push([dayOf(n.occurredAt), key, n.commitCount]);
        }
      }
    };
    // Three at a time: quick, and well inside GitHub's concurrency guidance.
    await Promise.all([0, 1, 2].map(async lane => { for (let i = lane; i < parts.length; i += 3) await read(parts[i]); }));
    if (!list.length) throw new GitHubError('empty', `GitHub shows no public commits by ${base.name} yet.`);
    if (crowded) notes.push('Some quarters touched more than 100 repositories. The quietest ones are missing.');
    notes.push('Counts commits in public repositories that GitHub credits to this account.');
    const copies = mirrors(list, stars), kept = list.filter(l => !copies.has(l[1])), built = tally(kept), extra = {};
    if (copies.size) notes.push(`Left out ${plural(copies.size, 'mirrored or translated copy').replace('copys', 'copies')} that repeat the same commits as another repository.`);
    try {
      this.onStep('Checking who works late');
      const { data } = await this.request(`/search/commits?q=author:${base.name}+user:${base.name}+is:public&per_page=100&sort=author-date`, { allow: [422] }), hours = new Array(168).fill(0);
      const items = (data?.items || []).filter(c => !c.repository?.private);
      for (const c of items) { const offset = /([+-]\d\d):?(\d\d)$/.exec(c.commit.author.date); hours[localHour(Date.parse(c.commit.author.date) / 1000, offset ? offset[1] + offset[2] : '+0000')]++; }
      if (items.length) Object.assign(extra, { hours, hoursFrom: items.length, hoursNote: `newest ${items.length} commits` });
    } catch (e) { if (e.kind === 'cancelled') throw e; }
    const total = kept.reduce((n, l) => n + l[2], 0);
    return { ...base, ...built, ...extra, notes, total, complete: !crowded, daily: true, langs: built.names.map(n => langs.get(n) || known.get((base.name + '/' + n).toLowerCase())?.language || null) };
  }
}

/** [[day, key, count = 1]] to names, rows and the number of areas left out. */
export function tally(list, limit = BUILDINGS) {
  const totals = new Map(), days = new Map();
  for (const [day, key, n = 1] of list) {
    totals.set(key, (totals.get(key) || 0) + n);
    if (!days.has(day)) days.set(day, [0, new Map()]);
    const row = days.get(day);
    row[0] += n; row[1].set(key, (row[1].get(key) || 0) + n);
  }
  const sorted = [...totals.keys()].sort((a, b) => totals.get(b) - totals.get(a) || (a < b ? -1 : 1)), names = sorted.slice(0, limit), ids = new Map(names.map((n, i) => [n, i]));
  const rows = [...days].sort((a, b) => a[0] - b[0]).map(([day, [n, hits]]) => [day, n, [...hits].filter(([k]) => ids.has(k)).map(([k, c]) => [ids.get(k), c, 0, 0]).sort((a, b) => a[0] - b[0])]);
  return { names, rows, omitted: sorted.length - names.length };
}

/**
 * GitHub credits a commit once per repository, so a translated or mirrored copy repeats a person's work.
 * Repositories with nearly the same calendar are the same work; the most starred one stays.
 */
export function mirrors(list, stars = new Map()) {
  const calendars = new Map(), drop = new Set();
  for (const [day, key, n = 1] of list) { if (!calendars.has(key)) calendars.set(key, new Set()); calendars.get(key).add(day + ':' + n); }
  const ranked = [...calendars].filter(([, days]) => days.size >= 8).sort((a, b) => (stars.get(b[0]) || 0) - (stars.get(a[0]) || 0) || b[1].size - a[1].size || (a[0] < b[0] ? -1 : 1)), kept = [];
  for (const [key, days] of ranked) {
    const twin = kept.some(other => { let same = 0; for (const d of days) if (other.has(d)) same++; return same / days.size > .6; });
    if (twin) drop.add(key); else kept.push(days);
  }
  return drop;
}
