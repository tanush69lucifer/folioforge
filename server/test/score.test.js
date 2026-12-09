const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('../src/services/score.service');

const NOW = new Date('2026-12-09T00:00:00Z').getTime();
const daysAgo = (d) => new Date(NOW - d * 86400000);
const repo = (o) => ({ id: Math.random(), name: 'r', stars: 0, size: 100, topics: [], homepage: '', isFork: false, archived: false, pushedAt: daysAgo(1), ...o });

test('forks, archived and empty repos are excluded', () => {
  assert.equal(s.scoreRepo(repo({ isFork: true }), null, NOW), null);
  assert.equal(s.scoreRepo(repo({ archived: true }), null, NOW), null);
  assert.equal(s.scoreRepo(repo({ size: 0 }), null, NOW), null);
});

test('star score saturates at 100 stars', () => {
  assert.equal(s.starScore(100), 1);
  assert.equal(s.starScore(5000), 1);
  assert.equal(s.starScore(0), 0);
});

test('recency is 1 under 30 days and 0 at 2 years', () => {
  assert.equal(s.recency(daysAgo(10), NOW), 1);
  assert.equal(s.recency(daysAgo(730), NOW), 0);
  const mid = s.recency(daysAgo(380), NOW);
  assert.ok(mid > 0.49 && mid < 0.51);
});

test('readme quality rewards length, headings, images and setup section', () => {
  assert.equal(s.readmeQuality(''), 0);
  const good = `# App\n\n${'x'.repeat(1600)}\n\n![s](a.png)\n\n## Installation\nnpm i`;
  assert.equal(s.readmeQuality(good), 1);
});

test('PS example: homepage + 40 stars + fresh README ranks first; fork excluded', () => {
  const readme = `# Chat\n\n${'Real time chat. '.repeat(120)}\n![s](a.png)\n## Setup\nnpm i`;
  const repos = [
    repo({ id: 1, name: 'chat-app', stars: 40, pushedAt: daysAgo(12), homepage: 'https://x.app', topics: ['react'] }),
    repo({ id: 2, name: 'dsa-notes', stars: 15, pushedAt: daysAgo(90) }),
    repo({ id: 3, name: 'react', stars: 0, pushedAt: daysAgo(700), isFork: true }),
  ];
  const { featured, excluded } = s.rankRepos(repos, { 1: readme, 2: '# notes' }, NOW);
  assert.equal(featured[0].name, 'chat-app');
  assert.ok(featured[0].score >= 80);
  assert.equal(excluded.length, 1);
  assert.equal(excluded[0].name, 'react');
});

test('top 6 only, ties broken by most recent push', () => {
  const repos = Array.from({ length: 10 }, (_, i) => repo({ id: i, name: `r${i}`, pushedAt: daysAgo(40 + i) }));
  const { featured } = s.rankRepos(repos, {}, NOW);
  assert.equal(featured.length, 6);
  assert.equal(featured[0].name, 'r0');
});

test('readme candidates capped at 12', () => {
  const repos = Array.from({ length: 40 }, (_, i) => repo({ id: i, stars: i }));
  assert.equal(s.pickReadmeCandidates(repos, NOW).length, 12);
});

test('languages: non-fork only, top 6 + Other', () => {
  const langs = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((l, i) => repo({ language: l, size: 100 - i }));
  langs.push(repo({ language: 'Forked', isFork: true, size: 9999 }));
  const out = s.aggregateLanguages(langs);
  assert.equal(Object.keys(out).length, 7);
  assert.ok(out.Other > 0);
  assert.equal(out.Forked, undefined);
});

test('profile README repo (<login>/<login>) is never ranked as a project', () => {
  const repos = s.markProfileRepo([repo({ id: 1, name: 'Tanush69Lucifer', stars: 50 }), repo({ id: 2, name: 'app' })], 'tanush69lucifer');
  const { ranked, excluded } = s.rankRepos(repos, {}, NOW);
  assert.deepEqual(ranked.map((r) => r.name), ['app']);
  assert.equal(excluded[0].name, 'Tanush69Lucifer');
});
