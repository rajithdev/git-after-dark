import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTarget, sameTarget, targetName } from '../src/input.js';

const repo = (owner, name) => ({ type: 'repo', owner, repo: name });

test('accepts the ways people paste a repository', () => {
  for (const text of ['facebook/react', ' facebook/react ', 'https://github.com/facebook/react', 'http://www.github.com/facebook/react/', 'github.com/facebook/react', 'https://github.com/facebook/react.git', 'git@github.com:facebook/react.git', 'ssh://git@github.com/facebook/react.git', 'https://github.com/facebook/react/tree/main/packages?tab=readme#top', 'https://github.com/facebook/react/issues/1'])
    assert.deepEqual(parseTarget(text), repo('facebook', 'react'), text);
  assert.deepEqual(parseTarget('a/.github'), repo('a', '.github'));
});
test('accepts profiles and organisations', () => {
  for (const text of ['torvalds', '@torvalds', 'https://github.com/torvalds', 'github.com/torvalds/', 'https://github.com/torvalds?tab=repositories']) assert.deepEqual(parseTarget(text), { type: 'user', login: 'torvalds' }, text);
  assert.deepEqual(parseTarget('https://github.com/orgs/vercel/repositories'), { type: 'user', login: 'vercel' });
  assert.deepEqual(parseTarget('https://github.com/orgs/vercel'), { type: 'user', login: 'vercel' });
});
test('refuses everything that is not a plain GitHub name', () => {
  for (const text of ['', '   ', null, undefined, 'https://gitlab.com/a/b', 'javascript:alert(1)', 'data:text/html,x', 'a/..', '../../etc/passwd', 'a/b/c', '-dash', 'dash-', 'two--dashes', 'a'.repeat(40), 'x'.repeat(301), '<img src=x>', 'a/<b>', 'a b/c', 'a/b c', 'a/b%2Fc', 'https://github.com/', 'https://github.com/features', 'https://github.com.evil.example/a/b', 'https://evil.example/github.com/a/b', 'user\u0000/x', 'аpple/x'])
    assert.ok(parseTarget(text).error, JSON.stringify(text));
});
test('names compare without case', () => {
  assert.ok(sameTarget(parseTarget('Facebook/React'), parseTarget('facebook/react')));
  assert.ok(!sameTarget(parseTarget('facebook'), parseTarget('facebook/react')));
  assert.equal(targetName(parseTarget('@Ada')), 'Ada');
});
