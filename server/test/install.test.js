const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

process.env.GHAPP_SLUG = 'folioforge-test';
process.env.GHAPP_CLIENT_ID = 'Iv1.test';
process.env.GHAPP_CLIENT_SECRET = 'secret';

const env = require('../src/config/env');
const priv = require('../src/services/private.service');
const device = require('../src/controllers/device.controller');
const pctrl = require('../src/controllers/private.controller');
const { Portfolio } = require('../src/models');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const realFetch = global.fetch;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const apiRes = () => { const r = {}; r.status = () => r; r.json = (b) => { r.body = b; }; return r; };
const pageRes = () => { const r = { html: '', url: null }; r.set = () => r; r.type = () => r; r.send = (h) => { r.html = h; }; r.redirect = (u) => { r.url = u; }; return r; };
const repo = (id, priv_ = true) => ({ id, name: `r${id}`, private: priv_, owner: { login: 'me' }, pushed_at: '2026-12-01T00:00:00Z' });

let portfolioDoc;
let calls;
let installed;
const origFindOne = Portfolio.findOne;

test.beforeEach(() => {
  env.GHAPP_ID = '6253861';
  env.GHAPP_PRIVATE_KEY = privateKey.export({ type: 'pkcs1', format: 'pem' });
  env.PRIVATE_PUBLIC_URL = 'https://ff.example.dev';
  priv._resetKey();
  device._sessions.clear();
  installed = false;
  portfolioDoc = { githubUsername: 'me', github: { profile: { login: 'me' }, languages: {} }, projects: [], sections: [], name: { value: 'Me' }, saved: 0, save: async function () { this.saved += 1; } };
  Portfolio.findOne = () => { const p = Promise.resolve(portfolioDoc); p.select = () => Promise.resolve(portfolioDoc); return p; };
});
test.afterEach(() => { global.fetch = realFetch; Portfolio.findOne = origFindOne; env.GHAPP_ID = ''; env.GHAPP_PRIVATE_KEY = ''; env.PRIVATE_PUBLIC_URL = ''; priv._resetKey(); });

/** Fake GitHub. Checks that app endpoints receive a valid RS256 app JWT. */
function github({ phoneLogin = 'me' } = {}) {
  calls = [];
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const auth = opts.headers?.Authorization || '';
    calls.push({ u, method: opts.method || 'GET', auth });
    const appCall = /\/users\/[^/]+\/installation$|\/app\/installations\//.test(u);
    if (appCall) {
      const p = jwt.verify(auth.replace('Bearer ', ''), publicKey, { algorithms: ['RS256'] });
      assert.equal(p.iss, '6253861');
    }
    if (u.endsWith('/login/device/code')) return json(200, { device_code: 'DEV', user_code: 'AAAA-BBBB', verification_uri: 'https://github.com/login/device', expires_in: 900, interval: 5 });
    if (u.endsWith('/users/me/installation')) return installed ? json(200, { id: 77, account: { login: 'Me' } }) : json(404, {});
    if (u.endsWith('/app/installations/77')) return json(200, { id: 77, account: { login: 'me' } });
    if (u.endsWith('/app/installations/77/access_tokens')) return json(201, { token: 'ghs_inst' });
    if (u.includes('/installation/repositories')) { assert.equal(auth, 'Bearer ghs_inst'); return json(200, { repositories: [repo(1), repo(2), repo(3, false)] }); }
    if (u.endsWith('/installation/token')) return new Response(null, { status: 204 });
    if (u.endsWith('/login/oauth/access_token')) return json(200, { access_token: 'ghu_user' });
    if (u.endsWith('/user')) return json(200, { login: phoneLogin });
    if (u.endsWith('/graphql')) return json(200, { data: { viewer: { contributionsCollection: { restrictedContributionsCount: 12 } } } });
    if (u.includes('/applications/')) return new Response(null, { status: 204 });
    return json(404, {});
  };
}

async function startSession(user = { _id: 'u1' }) {
  const r = apiRes();
  await device.start({ user, body: { username: 'me' } }, r);
  return { view: r.body.data, s: device._sessions.get(r.body.data.id) };
}
const scan = async (s) => { const r = pageRes(); await device.scanStart({ params: { token: s.scanToken } }, r); return r; };

test('first time: scan -> one "Install" tap -> done (no separate Authorize screen)', async () => {
  github();
  const { s } = await startSession();
  const r1 = await scan(s);
  const u = new URL(r1.url);
  assert.equal(u.pathname, '/apps/folioforge-test/installations/new');
  assert.equal(u.searchParams.get('state'), `scan_${s.scanToken}`);
  installed = true; // user tapped Install (with "Request user authorization during installation")
  const r2 = pageRes();
  await pctrl.callback({ query: { code: 'C', state: `scan_${s.scanToken}`, installation_id: '77', setup_action: 'install' } }, r2);
  assert.equal(s.status, 'done');
  assert.match(r2.html, /2 private repos added/);
  assert.deepEqual(portfolioDoc.privateRepos.map((x) => x.name).sort(), ['r1', 'r2']);
  assert.equal(portfolioDoc.privateStats.login, 'me');
  assert.equal(portfolioDoc.privateStats.contributions, 12);
  assert.ok(calls.some((c) => c.u.includes('/applications/') && c.method === 'DELETE'), 'user token revoked');
  assert.ok(calls.some((c) => c.u.endsWith('/installation/token') && c.method === 'DELETE'), 'installation token revoked');
});

test('GitHub drops state after install: matched by the installing account', async () => {
  github();
  const { s } = await startSession();
  await scan(s);
  installed = true;
  const r = pageRes();
  await pctrl.callback({ query: { code: 'C', installation_id: '77', setup_action: 'install' } }, r);
  assert.equal(s.status, 'done');
});

test('every time after: scan -> silent check -> done (zero taps)', async () => {
  github();
  installed = true;
  const { s } = await startSession();
  const r1 = await scan(s);
  assert.match(r1.url, /\/login\/oauth\/authorize\?/, 'goes to authorize, which GitHub auto-approves for a returning user');
  const r2 = pageRes();
  await pctrl.callback({ query: { code: 'C', state: `scan_${s.scanToken}` } }, r2);
  assert.equal(s.status, 'done');
  assert.equal(portfolioDoc.privateRepos.length, 2);
});

test('someone else scans: wrong account, nothing saved, no installation read', async () => {
  github({ phoneLogin: 'stranger' });
  installed = true;
  const { s } = await startSession();
  await scan(s);
  const r = pageRes();
  await pctrl.callback({ query: { code: 'C', state: `scan_${s.scanToken}` } }, r);
  assert.equal(s.status, 'wrong_account');
  assert.equal(portfolioDoc.saved, 0);
  assert.ok(!calls.some((c) => c.u.includes('/access_tokens')));
});

test('own account (signed in to FolioForge with GitHub) + installed: no scan at all', async () => {
  github();
  installed = true;
  const { view } = await startSession({ _id: 'u1', githubId: '123', githubUsername: 'me' });
  assert.equal(view.status, 'done');
  assert.equal(view.auto, true);
  assert.equal(portfolioDoc.privateRepos.length, 2);
});

test('signed in as a different GitHub account: never auto, QR required', async () => {
  github();
  installed = true;
  const { view } = await startSession({ _id: 'u1', githubId: '999', githubUsername: 'someone-else' });
  assert.equal(view.status, 'waiting');
  assert.ok(view.scanUrl);
  assert.equal(portfolioDoc.saved, 0);
});

test('email/password account (no GitHub sign-in): never auto', async () => {
  github();
  installed = true;
  const { view } = await startSession({ _id: 'u1' });
  assert.equal(view.status, 'waiting');
});

test('installed but redirect lost: laptop finishes once identity was verified', async () => {
  github();
  const { s } = await startSession();
  await scan(s);
  const r = pageRes();
  await pctrl.callback({ query: { code: 'C', state: `scan_${s.scanToken}` } }, r); // verified, not installed yet
  assert.equal(s.status, 'needs_install');
  assert.match(r.url, /installations\/new\?state=scan_/);
  installed = true;
  s.nextPollAt = 0;
  await device._advance(s);
  assert.equal(s.status, 'done');
});

test('no private key configured: falls back to the previous scan flow', async () => {
  env.GHAPP_PRIVATE_KEY = '';
  priv._resetKey();
  github();
  const { s } = await startSession();
  assert.equal(s.installMode, false);
});
