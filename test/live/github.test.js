// Talks to the real GitHub API. Run with GITHUB_TOKEN set: npm run test:live
import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHub } from '../../src/github.js';
import { cloneRepository } from '../../src/local.js';
import { stats } from '../../src/insights.js';

const token = process.env.GITHUB_TOKEN || '', options = { concurrency: true, skip: token ? false : 'GITHUB_TOKEN is not set' }, client = () => new GitHub({ token }), sum = d => d.rows.reduce((n, r) => n + r[1], 0);
test('real repositories', options, async t => {
  await Promise.all([
    t.test('renamed and large: facebook/react', async () => { const d = await client().repo('facebook', 'react', { by: 'contributors' }); assert.equal(d.name, 'react/react'); assert.ok(d.total > 21000 && d.peopleCapped && !d.complete && d.notes.length); }),
    t.test('small and complete: octocat/Spoon-Knife', async () => { const d = await client().repo('octocat', 'Spoon-Knife', { by: 'contributors' }); assert.equal(d.total, 3); assert.equal(sum(d), 3); }),
    t.test('API and git agree on the number of commits', async () => { const api = await client().repo('sindresorhus', 'is', { by: 'contributors' }), [git] = cloneRepository('sindresorhus', 'is'); assert.equal(api.total, git.total); assert.ok(sum(git) <= git.total); }),
    t.test('very large: torvalds/linux', async () => { const d = await client().repo('torvalds', 'linux', { by: 'contributors' }); assert.ok(d.total > 1.3e6); }),
    t.test('a person', async () => { const d = await client().user('torvalds'); assert.equal(d.names[0], 'linux'); assert.ok(stats(d).commits > 30000); }),
    t.test('an organisation is sampled and says so', async () => { const d = await client().user('vercel'); assert.ok(d.sampled ? stats(d).commits === null && /Sampled|Read/.test(d.notes.join()) : d.complete); }),
    t.test('missing repository', () => assert.rejects(client().repo('rajithdev', 'this-does-not-exist-0'), { kind: 'missing' })),
    t.test('missing person', () => assert.rejects(client().user('this-user-does-not-exist-0x'), { kind: 'missing' }))
  ]);
});
