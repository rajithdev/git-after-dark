// Node only: read history with the git binary.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { autoDepth, logArgs, parseLog, DAY } from './history.js';

/** Commit message of the GitHub Action. Its own redraws never count as activity, or the city would change every night. */
export const REDRAW = 'Redraw the Git After Dark city';
const real = ['--invert-grep', '--grep=^' + REDRAW];
const history = [logArgs[0], ...real, ...logArgs.slice(1)];

const today = () => Math.floor(Date.now() / 1000 / DAY);
const git = (cwd, args, max = 64) => {
  try { return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: max * 1048576, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } }); }
  catch (e) {
    if (e.code === 'ENOENT') throw Error('git was not found, or the folder does not exist.');
    if (e.code === 'ENOBUFS') throw e;
    throw Error(String(e.stderr || e.message).trim().split('\n').at(-1).replace(/https:\/\/[^@\s/]*@/g, 'https://').replace(/^(fatal|error): /, ''));
  }
};

/** History of a working tree or bare repository on this machine. */
export function readRepository(path, { name, depth = 'auto', by = 'folders', limit = 10 } = {}) {
  const cwd = resolve(path || '.');
  let root;
  try { root = git(cwd, ['rev-parse', '--show-toplevel']).trimEnd(); } catch { root = git(cwd, ['rev-parse', '--absolute-git-dir']).trimEnd(); }
  const shallow = git(cwd, ['rev-parse', '--is-shallow-repository']).trim() === 'true';
  if (!git(cwd, ['rev-list', '-n', '1', '--all']).trim()) throw Error('This repository has no commits yet.');
  const data = parseLog(git(cwd, history), name || basename(root), depth, { by, limit, asOf: today() });
  if (shallow) { data.notes = ['This is a shallow clone, so older commits are missing. Run git fetch --unshallow for the full city.']; data.complete = false; }
  return data;
}

/** Full history of a public GitHub repository, without downloading any file contents. */
export function cloneRepository(owner, repo, { depth = 'auto', by = ['folders'], limit = 10, token = '' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'git-after-dark-'));
  try {
    const auth = token ? ['-c', 'http.https://github.com/.extraheader=AUTHORIZATION: basic ' + Buffer.from('x-access-token:' + token).toString('base64')] : [];
    git(dir, [...auth, 'clone', '--quiet', '--bare', '--single-branch', '--no-tags', '--filter=blob:none', `https://github.com/${owner}/${repo}.git`, 'repo']);
    const cwd = join(dir, 'repo');
    // Names only. Asking for line counts would fetch every version of every file.
    const raw = git(cwd, history.map(a => a === '--numstat' ? '--name-only' : a), 480), name = `${owner}/${repo}`, level = depth === 'auto' ? autoDepth(raw, true) : depth;
    const total = Number(git(cwd, ['rev-list', '--count', ...real, 'HEAD']).trim());
    return by.map(mode => { const data = parseLog(raw, name, level, { by: mode, limit, namesOnly: true, asOf: today() }), counted = data.rows.reduce((n, r) => n + r[1], 0); return { ...data, kind: 'repo', url: `https://github.com/${owner}/${repo}`, total, complete: true, notes: total > counted ? [`Merge commits are left out of the skyline: ${counted.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} commits are shown.`] : [] }; });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
