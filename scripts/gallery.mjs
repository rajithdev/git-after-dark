// Builds the snapshots behind Explore. Folder history comes from a full, content-free clone.
// Usage: GITHUB_TOKEN=... node scripts/gallery.mjs [name ...]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { GitHub } from '../src/github.js';
import { cloneRepository } from '../src/local.js';

const cities = [
  { name: 'react/react', also: ['facebook/react'], theme: 'midnight-tokyo', note: 'Thirteen years of user interfaces', featured: true },
  { name: 'sindresorhus', theme: 'aurora', note: 'A thousand small packages', featured: true },
  { name: 'vuejs/core', theme: 'winter', note: 'Vue 3, from scratch', featured: true },
  { name: 'torvalds', theme: 'monochrome', note: 'One very tall building', featured: true },
  { name: 'sveltejs/svelte', theme: 'sunset', note: 'The compiler that disappears' },
  { name: 'astral-sh/ruff', theme: 'cyberpunk', note: 'Fast linter, fast skyline' },
  { name: 'godotengine/godot', theme: 'retro', note: 'A game engine in sixteen colours' },
  { name: 'neovim/neovim', theme: 'twilight', note: 'An old town, renovated' },
  { name: 'rajithdev/git-after-dark', theme: 'ember', note: 'The city that draws the cities' }
];
const out = new URL('../web/gallery/', import.meta.url), only = process.argv.slice(2), token = process.env.GITHUB_TOKEN;
if (!token) throw Error('Set GITHUB_TOKEN. It is used for reading public data only.');
mkdirSync(out, { recursive: true });
const slug = name => name.toLowerCase().replace(/[^\w.-]/g, '-');
const entry = city => { const files = {}; for (const mode of ['folders', 'contributors', 'repos']) { const file = `${slug(city.name)}.${mode}.json`; if (existsSync(new URL(file, out))) files[mode] = file; } return Object.keys(files).length ? { name: city.name, names: [city.name, ...(city.also || [])].map(n => n.toLowerCase()), theme: city.theme, note: city.note, featured: !!city.featured, files } : null; };

await Promise.all(cities.filter(c => !only.length || only.includes(c.name)).map(async city => {
  const save = (mode, data) => writeFileSync(new URL(`${slug(city.name)}.${mode}.json`, out), JSON.stringify(data));
  try {
    const client = new GitHub({ token });
    if (!city.name.includes('/')) save('repos', await client.user(city.name));
    else {
      const [owner, repo] = city.name.split('/'), people = await client.repo(owner, repo, { by: 'contributors' });
      const [folders] = cloneRepository(owner, repo, { limit: 24 });
      // Dates, stars and hours describe the repository, so both views share them.
      const { created, stars, forks, description, language, languages, languageUnit, people: count, peopleCapped } = people;
      save('folders', { ...folders, created, stars, forks, description, language, languages, languageUnit, people: count, peopleCapped, source: 'git clone' });
      save('contributors', people);
    }
    console.log('built', city.name);
  } catch (e) { console.error('skipped', city.name, e.message); } // an older snapshot, if any, stays
}));
writeFileSync(new URL('index.json', out), JSON.stringify({ built: new Date().toISOString().slice(0, 10), cities: cities.map(entry).filter(Boolean) }, null, 1));
