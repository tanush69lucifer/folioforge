const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GHAPP_SLUG = 'folioforge-test';
process.env.GHAPP_CLIENT_ID = 'Iv1.test';
process.env.GHAPP_CLIENT_SECRET = 'secret';
process.env.PRIVATE_TIMEOUT_MS = '200';

const priv = require('../src/services/private.service');
const { toPublic } = require('../src/services/presenter');
const { buildResume } = require('../src/services/pdf.service');

const realFetch = global.fetch;
const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const repo = (id, o = {}) => ({ id, name: `repo${id}`, private: true, owner: { login: 'me' }, description: `desc ${id}`, language: 'Java', stargazers_count: id, pushed_at: `2026-12-${String(10 + id).padStart(2, '0')}T00:00:00Z`, ...o });

/** Fake GitHub: records calls, answers by URL. */
function fakeGitHub(routes, login = 'me') {
  const calls = [];
  global.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || 'GET', body: opts.body });
    if (String(url).endsWith('/user')) return json(200, { login });
    for (const [match, fn] of routes) if (String(url).includes(match)) return fn(opts);
    return json(404, {});
  };
  return calls;
}

test.afterEach(() => { global.fetch = realFetch; });

test('collect: exchanges code, keeps only private repos, then REVOKES the token', async () => {
  const calls = fakeGitHub([
    ['/login/oauth/access_token', () => json(200, { access_token: 'ghu_TOKEN' })],
    ['/user/installations?', () => json(200, { installations: [{ id: 7 }] })],
    ['/user/installations/7/repositories', () => json(200, { repositories: [repo(1), repo(2, { private: false }), repo(3)] })],
    ['/graphql', () => json(200, { data: { viewer: { contributionsCollection: { restrictedContributionsCount: 42 } } } })],
    ['/applications/Iv1.test/token', () => new Response(null, { status: 204 })],
  ]);
  const out = await priv.collect('CODE');
  assert.equal(out.needsInstall, false);
  assert.deepEqual(out.repos.map((r) => r.name), ['repo3', 'repo1']); // newest first, public repo dropped
  assert.equal(out.stats.totalPrivate, 2);
  assert.equal(out.stats.contributions, 42);
  const revoke = calls.find((c) => c.url.includes('/applications/Iv1.test/token'));
  assert.ok(revoke, 'token must be revoked');
  assert.equal(revoke.method, 'DELETE');
  assert.equal(JSON.parse(revoke.body).access_token, 'ghu_TOKEN');
  assert.ok(!JSON.stringify(out).includes('ghu_TOKEN'), 'token never appears in returned data');
});

test('collect: token is revoked even when reading fails', async () => {
  const calls = fakeGitHub([
    ['/login/oauth/access_token', () => json(200, { access_token: 'ghu_X' })],
    ['/user/installations?', () => json(401, {})],
    ['/applications/Iv1.test/token', () => new Response(null, { status: 204 })],
  ]);
  await assert.rejects(priv.collect('CODE'), (e) => e.code === 'PRIVATE_TOKEN_INVALID');
  assert.ok(calls.some((c) => c.method === 'DELETE'));
});

test('collect: no installation -> needsInstall (and still revokes)', async () => {
  const calls = fakeGitHub([
    ['/login/oauth/access_token', () => json(200, { access_token: 'ghu_Y' })],
    ['/user/installations?', () => json(200, { installations: [] })],
    ['/applications/Iv1.test/token', () => new Response(null, { status: 204 })],
  ]);
  const out = await priv.collect('CODE');
  assert.equal(out.needsInstall, true);
  assert.ok(calls.some((c) => c.method === 'DELETE'));
});

test('bad / expired code -> clear error, no further calls', async () => {
  const calls = fakeGitHub([['/login/oauth/access_token', () => json(200, { error: 'bad_verification_code' })]]);
  await assert.rejects(priv.collect('OLD'), (e) => e.code === 'PRIVATE_CODE_INVALID');
  assert.equal(calls.length, 1);
});

test('ghFetch retries once on 5xx, then succeeds', async () => {
  let n = 0;
  global.fetch = async () => (++n === 1 ? json(502, {}) : json(200, { ok: true }));
  const res = await priv.ghFetch('https://api.github.com/x');
  assert.equal(res.status, 200);
  assert.equal(n, 2);
});

test('ghFetch: network down twice -> GITHUB_UNAVAILABLE (no crash)', async () => {
  global.fetch = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(priv.ghFetch('https://api.github.com/x'), (e) => e.code === 'GITHUB_UNAVAILABLE' && e.status === 503);
});

test('contributions are optional: GraphQL failure gives null, repos still load', async () => {
  fakeGitHub([
    ['/login/oauth/access_token', () => json(200, { access_token: 't' })],
    ['/user/installations?', () => json(200, { installations: [{ id: 1 }] })],
    ['/user/installations/1/repositories', () => json(200, { repositories: [repo(5)] })],
    ['/graphql', () => json(500, {})],
    ['/applications/', () => new Response(null, { status: 204 })],
  ]);
  const out = await priv.collect('C');
  assert.equal(out.repos.length, 1);
  assert.equal(out.stats.contributions, null);
});

test('revoke failure is logged, never thrown', async () => {
  global.fetch = async () => { throw new TypeError('down'); };
  assert.equal(await priv.revokeToken('t'), false);
});

test('pending store expires and clears', () => {
  priv.setPending('u1', { repos: [], stats: {} });
  assert.ok(priv.getPending('u1'));
  priv.clearPending('u1');
  assert.equal(priv.getPending('u1'), null);
});

test('authorize URL points at github.com with our callback + state', () => {
  const u = new URL(priv.authorizeUrl('abc'));
  assert.equal(u.origin, 'https://github.com');
  assert.equal(u.searchParams.get('client_id'), 'Iv1.test');
  assert.equal(u.searchParams.get('state'), 'abc');
  assert.match(u.searchParams.get('redirect_uri'), /\/api\/v1\/private\/callback$/);
  assert.equal(priv.installUrl(), 'https://github.com/apps/folioforge-test/installations/new');
});

const basePortfolio = (o = {}) => ({ _id: 'p1', slug: 'me', status: 'PUBLISHED', name: { value: 'Me' }, github: { profile: { login: 'me' }, languages: {} }, projects: [], sections: [], ...o });

test('presenter: private repos hidden unless enabled; never expose a link', () => {
  const off = toPublic(basePortfolio({ privateRepos: [{ repoId: 1, name: 'secret' }], privateStats: { enabled: false, login: 'me' } }));
  assert.deepEqual(off.privateProjects, []);
  assert.equal(off.privateStats, null);
  const on = toPublic(basePortfolio({ privateRepos: [{ repoId: 1, name: 'secret', language: 'Go' }], privateStats: { enabled: true, login: 'me', totalPrivate: 4, contributions: 10 } }));
  assert.equal(on.privateProjects[0].title, 'secret');
  assert.equal(on.privateProjects[0].repoUrl, undefined);
  assert.deepEqual(on.privateStats, { totalPrivate: 4, contributions: 10 });
});

test('pdf: resume lists private projects and stays one page', async () => {
  const { PassThrough } = require('stream');
  const data = toPublic(basePortfolio({ privateRepos: [{ repoId: 1, name: 'secret-api', language: 'Java' }], privateStats: { enabled: true, login: 'me', totalPrivate: 1 } }));
  const out = new PassThrough();
  const chunks = [];
  out.on('data', (c) => chunks.push(c));
  const done = new Promise((r) => out.on('end', r));
  buildResume(data, out);
  await done;
  const pdf = Buffer.concat(chunks).toString('latin1');
  assert.equal((pdf.match(/\/Type \/Page\b/g) || []).length, 1);
});

// ---- controller: callback routing (no DB needed) ----
const ctrl = require('../src/controllers/private.controller');
const fakeRes = () => { const r = { url: null, body: null }; r.redirect = (u) => { r.url = u; }; r.status = () => r; r.json = (b) => { r.body = b; }; return r; };
const startFor = async (userId) => {
  const res = fakeRes();
  await ctrl.start({ user: { _id: userId } }, res);
  return new URL(res.body.data.url).searchParams.get('state');
};

test('callback: user cancels on GitHub -> status=denied', async () => {
  const res = fakeRes();
  await ctrl.callback({ query: { error: 'access_denied' } }, res);
  assert.match(res.url, /status=denied/);
});

test('callback: back from "install app" screen without state -> status=installed (client restarts)', async () => {
  const res = fakeRes();
  await ctrl.callback({ query: { code: 'x', setup_action: 'install', installation_id: '9' } }, res);
  assert.match(res.url, /status=installed/);
});

test('callback: forged / reused state -> status=expired', async () => {
  const res = fakeRes();
  await ctrl.callback({ query: { code: 'x', state: 'nope' } }, res);
  assert.match(res.url, /status=expired/);
});

test('callback: happy path stores pending for the right user; state is single-use', async () => {
  const orig = priv.collect;
  priv.collect = async () => ({ needsInstall: false, repos: [{ repoId: 1, name: 'a' }], stats: { totalPrivate: 1, contributions: null } });
  try {
    const state = await startFor('user-42');
    const res = fakeRes();
    await ctrl.callback({ query: { code: 'c', state } }, res);
    assert.match(res.url, /status=ok&count=1/);
    assert.equal(priv.getPending('user-42').repos[0].name, 'a');
    const again = fakeRes();
    await ctrl.callback({ query: { code: 'c', state } }, again);
    assert.match(again.url, /status=expired/);
  } finally {
    priv.collect = orig;
    priv.clearPending('user-42');
  }
});

test('callback: GitHub failure -> status=error with code, server does not crash', async () => {
  const orig = priv.collect;
  priv.collect = async () => { const e = new Error('down'); e.code = 'GITHUB_UNAVAILABLE'; throw e; };
  try {
    const state = await startFor('user-7');
    const res = fakeRes();
    await ctrl.callback({ query: { code: 'c', state } }, res);
    assert.match(res.url, /status=error&code=GITHUB_UNAVAILABLE/);
  } finally {
    priv.collect = orig;
  }
});

// ---- account binding: private repos never show on someone else's portfolio ----
test('collect returns the approving GitHub login', async () => {
  fakeGitHub([
    ['/login/oauth/access_token', () => json(200, { access_token: 't' })],
    ['/user/installations?', () => json(200, { installations: [{ id: 1 }] })],
    ['/user/installations/1/repositories', () => json(200, { repositories: [repo(1)] })],
    ['/graphql', () => json(200, {})],
    ['/applications/', () => new Response(null, { status: 204 })],
  ], 'Tanush69Lucifer');
  const out = await priv.collect('C');
  assert.equal(out.login, 'tanush69lucifer');
});

test('presenter hides private repos when they belong to a different GitHub account', () => {
  const other = toPublic(basePortfolio({ githubUsername: 'someone-else', github: { profile: { login: 'someone-else' }, languages: {} },
    privateRepos: [{ repoId: 1, name: 'secret' }], privateStats: { enabled: true, login: 'me', totalPrivate: 1 } }));
  assert.deepEqual(other.privateProjects, []);
  assert.equal(other.privateStats, null);
  const legacy = toPublic(basePortfolio({ privateRepos: [{ repoId: 1, name: 'secret' }], privateStats: { enabled: true, totalPrivate: 1 } }));
  assert.deepEqual(legacy.privateProjects, [], 'no approving login recorded -> never shown');
});

test('select: refuses to save when the approving account differs from the portfolio account', async () => {
  const { Portfolio } = require('../src/models');
  const orig = Portfolio.findOne;
  let saved = false;
  Portfolio.findOne = async () => ({ githubUsername: 'someone-else', save: async () => { saved = true; } });
  priv.setPending('u-x', { login: 'me', repos: [{ repoId: 1, name: 'a' }], stats: { totalPrivate: 1, contributions: null } });
  try {
    await assert.rejects(ctrl.select({ user: { _id: 'u-x' }, body: { repoIds: [1], showStats: true } }, fakeRes()), (e) => e.status === 403 && /@me/.test(e.message));
    assert.equal(saved, false);
    assert.equal(priv.getPending('u-x'), null, 'pending list is dropped');
  } finally {
    Portfolio.findOne = orig;
  }
});

test('select: saves for the matching account and records the login', async () => {
  const { Portfolio } = require('../src/models');
  const orig = Portfolio.findOne;
  const doc = { githubUsername: 'me', github: { profile: { login: 'me' }, languages: {} }, projects: [], sections: [], name: { value: 'Me' }, save: async () => {} };
  Portfolio.findOne = async () => doc;
  priv.setPending('u-y', { login: 'me', repos: [{ repoId: 1, name: 'a' }, { repoId: 2, name: 'b' }], stats: { totalPrivate: 2, contributions: 5 } });
  try {
    const res = fakeRes();
    await ctrl.select({ user: { _id: 'u-y' }, body: { repoIds: [2], showStats: true } }, res);
    assert.deepEqual(doc.privateRepos.map((r) => r.name), ['b']);
    assert.equal(doc.privateStats.login, 'me');
    assert.deepEqual(res.body.data.render.privateProjects.map((r) => r.title), ['b']);
  } finally {
    Portfolio.findOne = orig;
  }
});
