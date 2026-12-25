// Where datasets come from: ready-made snapshots, this browser's cache, then GitHub.
import { GitHub, GitHubError } from '../src/github.js';
import { targetName } from '../src/input.js';

const PREFIX = 'gad1:', FRESH = 6 * 36e5, KEEP = 14;
let token = '', gallery = null;
export const setToken = value => { token = value; };
export const hasToken = () => !!token;
export const limits = { core: null };

/** The gallery index maps lower-case names, including old ones, to files. */
export async function galleryIndex() {
  gallery ??= fetch('gallery/index.json').then(r => r.ok ? r.json() : { cities: [] }).catch(() => ({ cities: [] }));
  return gallery;
}
export async function gallerySnapshot(name, by) {
  const city = (await galleryIndex()).cities.find(c => c.names.includes(name.toLowerCase()));
  const file = city && (city.files[by] || !by && Object.values(city.files)[0]);
  if (!file) return null;
  const response = await fetch('gallery/' + file).catch(() => null);
  return response?.ok ? { ...await response.json(), snapshot: true, modes: Object.keys(city.files) } : null;
}

const key = (name, by) => PREFIX + name.toLowerCase() + '|' + (by || 'auto');
function read(name, by) { try { const hit = JSON.parse(localStorage.getItem(key(name, by))); return hit && Date.now() - hit.at < FRESH ? hit.data : null; } catch { return null; } }
function write(name, by, data) {
  if (data.private) return; // private work stays out of storage
  try {
    const mine = Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => [k, Number(/^\{"at":(\d+)/.exec(localStorage.getItem(k))?.[1] || 0)]).sort((a, b) => a[1] - b[1]);
    while (mine.length >= KEEP) localStorage.removeItem(mine.shift()[0]);
    localStorage.setItem(key(name, by), JSON.stringify({ at: Date.now(), data }));
  } catch { /* storage is full or switched off; the city still works */ }
}

/** `live` skips snapshots and cache. */
export async function load(target, { by = '', live = false, signal, onStep } = {}) {
  const name = targetName(target), mode = target.type === 'repo' ? by : '';
  if (!live) { const ready = await gallerySnapshot(name, mode) || read(name, mode); if (ready) return ready; }
  const client = new GitHub({ token, signal, onStep });
  try {
    const data = target.type === 'repo' ? await client.repo(target.owner, target.repo, { by: by || 'auto' }) : await client.user(target.login);
    if (data.kind === 'repo') data.modes = ['folders', 'contributors'];
    write(name, mode, data); if (!mode && data.kind === 'repo') write(name, data.by === 'files' ? 'folders' : data.by, data);
    return data;
  } catch (e) {
    if (e.kind === 'limit') { const ready = await gallerySnapshot(name, mode); if (ready) return ready; }
    throw e instanceof GitHubError ? e : Object.assign(new GitHubError('bug', 'Something went wrong while drawing this city. Please report it.'), { cause: e });
  } finally { limits.core = client.rate.core || limits.core; }
}
