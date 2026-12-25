// Entry point of the GitHub Action. No dependencies, so there is nothing to bundle or install.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { draw } from '../src/draw.mjs';
import { GitHub } from '../src/github.js';
import { parseTarget, sameTarget, targetName } from '../src/input.js';
import { personality, stats } from '../src/insights.js';
import { REDRAW, cloneRepository } from '../src/local.js';
import { themeId, themeList } from '../src/themes.js';

/** Inputs arrive as text in the environment. Everything is checked before use. */
export function readInputs(env) {
  const get = (name, fallback = '') => (env['INPUT_' + name.toUpperCase()] ?? '').trim() || fallback;
  const whole = (name, fallback, low, high) => { const n = Number(get(name, String(fallback))); if (!Number.isInteger(n) || n < low || n > high) throw Error(`${name} must be a whole number from ${low} to ${high}`); return n; };
  const among = (name, list) => { const v = get(name, list[0]); if (!list.includes(v)) throw Error(`${name} must be one of: ${list.join(', ')}`); return v; };
  const flag = (name, fallback) => among(name, fallback ? ['true', 'false'] : ['false', 'true']) === 'true';
  const target = parseTarget(get('target', env.GITHUB_REPOSITORY)), theme = themeId(get('theme', 'twilight')), output = get('output', 'git-after-dark.svg');
  if (target.error) throw Error('target: ' + target.error);
  if (!theme) throw Error(`theme must be one of: ${themeList.map(t => t.id).join(', ')}`);
  if (!['.svg', '.gif', '.png'].includes(extname(output).toLowerCase())) throw Error('output must end in .svg, .gif or .png');
  return {
    target, theme, output, width: whole('width', 600, 240, 1600), height: whole('height', 224, 120, 900), limit: whole('buildings', 10, 3, 24), hour: whole('hour', 0, 0, 23),
    by: among('by', ['folders', 'contributors']), weather: among('weather', ['auto', 'clear', 'rain', 'snow']), transparent: flag('transparent', false), labels: flag('labels', false), caption: flag('caption', true), commit: flag('commit', true), token: get('token')
  };
}

/** The output has to stay inside the checkout, also when folders in it are links, and away from .git. */
export function safePath(root, output) {
  const base = realpathSync(root), file = resolve(base, output);
  let folder = dirname(file);
  while (!existsSync(folder)) folder = dirname(folder);
  const real = relative(base, join(realpathSync(folder), relative(folder, file)));
  if (!real || isAbsolute(real) || real.split(sep)[0] === '..' || real.split(sep)[0].toLowerCase() === '.git') throw Error('output must be a path inside the repository');
  return file;
}

export async function run(env = process.env, log = console.log) {
  const o = readInputs(env), root = env.GITHUB_WORKSPACE || process.cwd(), file = safePath(root, o.output), path = relative(realpathSync(root), file), client = new GitHub({ token: o.token, onStep: log });
  let data;
  if (o.target.type === 'user') data = await client.user(o.target.login);
  else {
    const { owner, repo } = o.target, home = sameTarget(o.target, parseTarget(env.GITHUB_REPOSITORY || ''));
    // A private repository may only be drawn inside itself. Anything else could publish it by accident.
    if (!home) { const { data: info } = await client.request(`/repos/${owner}/${repo}`).catch(e => { throw e.kind === 'missing' ? Error(`There is no public repository called ${owner}/${repo}.`) : e; }); if (info.private) throw Error(`${owner}/${repo} is private. Run the workflow inside that repository instead.`); }
    log(`Reading the full history of ${owner}/${repo}`);
    [data] = cloneRepository(owner, repo, { by: [o.by], limit: o.limit, token: home ? o.token : '' });
  }
  const picture = draw(data, extname(file).toLowerCase(), o), before = existsSync(file) ? readFileSync(file) : null, changed = !before || !before.equals(Buffer.from(picture));
  mkdirSync(dirname(file), { recursive: true });
  if (changed) writeFileSync(file, picture);
  const facts = stats(data), name = targetName(o.target), count = facts.commits ?? facts.sampled;
  log(`${changed ? 'Wrote' : 'No change in'} ${path}: ${count.toLocaleString('en-US')} ${facts.sampled ? 'sampled ' : ''}commits, ${personality(data, facts).name}`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `file=${path.replace(/[\r\n]/g, '')}\nchanged=${changed}\n`);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `### ${name}\n\n${count.toLocaleString('en-US')} ${facts.sampled ? 'sampled ' : ''}commits. ${personality(data, facts).name}.\n${(data.notes || []).map(n => `\n- ${n}`).join('')}\n`);
  if (changed && o.commit) push(root, path, log);
  return { file: path, changed, data };
}

function push(root, path, log) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const who = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];
  git('add', '--force', '--', path);
  if (!git('diff', '--cached', '--name-only', '--', path)) return;
  git(...who, 'commit', '--quiet', '-m', REDRAW, '--', path);
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  if (branch === 'HEAD') throw Error('The checkout is not on a branch, so there is nowhere to push. Set commit: false to handle the file yourself.');
  for (let attempt = 1; ; attempt++) {
    try { git('push', 'origin', 'HEAD:refs/heads/' + branch); break; }
    catch (e) {
      const why = String(e.stderr || e.message);
      if (/403|denied|not permitted|protected branch/i.test(why)) throw Error('GitHub refused the push. The workflow needs "permissions: contents: write", and the branch must accept pushes from Actions.');
      if (attempt === 3) throw Error('Could not push: ' + why.trim().split('\n').at(-1));
      git(...who, 'pull', '--rebase', '--quiet', 'origin', branch); // someone else pushed in the meantime
    }
  }
  log('Pushed to ' + branch);
}

if (process.env.GITHUB_ACTIONS && process.argv[1] && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url))) run().catch(e => { console.log('::error title=Git After Dark::' + String(e.message).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')); process.exitCode = 1; });
