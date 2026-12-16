const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GHAPP_SLUG = 'folioforge-test';
process.env.GHAPP_CLIENT_ID = 'Iv1.test';
process.env.GHAPP_CLIENT_SECRET = 'secret';

const priv = require('../src/services/private.service');
const device = require('../src/controllers/device.controller');
const { Portfolio } = require('../src/models');

const realFetch = global.fetch;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const res = () => { const r = {}; r.status = () => r; r.json = (b) => { r.body = b; }; return r; };
const repo = (id) => ({ id, name: `r${id}`, private: true, owner: { login: 'me' }, pushed_at: '2026-12-01T00:00:00Z' });

let portfolioDoc;
const origFindOne = Portfolio.findOne;
test.beforeEach(() => {
  portfolioDoc = { githubUsername: 'me', github: { profile: { login: 'me' }, languages: {} }, projects: [], sections: [], name: { value: 'Me' }, saved: 0, save: async function () { this.saved += 1; } };
  Portfolio.findOne = () => { const p = Promise.resolve(portfolioDoc); p.select = () => Promise.resolve(portfolioDoc); return p; };
  device._sessions.clear();
});
test.afterEach(() => { global.fetch = realFetch; Portfolio.findOne = origFindOne; });

/** Fake GitHub with a scripted token endpoint. */
function github({ tokenReplies, login = 'me', installs = [{ id: 1 }], repos = [repo(1), repo(2)] }) {
  const calls = [];
  let i = 0;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ u, method: opts.method || 'GET' });
    if (u.endsWith('/login/device/code')) return json(200, { device_code: 'DEV', user_code: 'WDJB-MJHT', verification_uri: 'https://github.com/login/device', expires_in: 900, interval: 5 });
    if (u.endsWith('/login/oauth/access_token')) return json(200, tokenReplies[Math.min(i++, tokenReplies.length - 1)]);
    if (u.endsWith('/user')) return json(200, { login });
    if (u.includes('/user/installations?')) return json(200, { installations: typeof installs === 'function' ? installs() : installs });
    if (u.includes('/repositories')) return json(200, { repositories: repos });
    if (u.endsWith('/graphql')) return json(200, { data: { viewer: { contributionsCollection: { restrictedContributionsCount: 9 } } } });
    if (u.includes('/applications/')) return new Response(null, { status: 204 });
    return json(404, {});
  };
  return calls;
}

async function startSession(username = 'me') {
  const r = res();
  await device.start({ user: { _id: 'u1' }, body: { username } }, r);
  const s = device._sessions.get(r.body.data.id);
  return { view: r.body.data, s };
}
const tick = async (s) => { s.nextPollAt = 0; await device._advance(s); };

test('start: returns a user code + verification link, never the device code', async () => {
  github({ tokenReplies: [{ error: 'authorization_pending' }] });
  const { view } = await startSession();
  assert.equal(view.userCode, 'WDJB-MJHT');
  assert.equal(view.verificationUri, 'https://github.com/login/device');
  assert.equal(view.status, 'waiting');
  assert.ok(!JSON.stringify(view).includes('DEV'));
});

test('start: refuses a username that is not this portfolio', async () => {
  github({ tokenReplies: [] });
  await assert.rejects(device.start({ user: { _id: 'u1' }, body: { username: 'someone-else' } }, res()), (e) => e.status === 400);
});

test('happy path: pending -> approved -> repos auto-saved -> token revoked', async () => {
  const calls = github({ tokenReplies: [{ error: 'authorization_pending' }, { access_token: 'ghu_1' }] });
  const { s } = await startSession();
  await tick(s);
  assert.equal(s.status, 'waiting');
  await tick(s);
  assert.equal(s.status, 'done');
  assert.equal(s.count, 2);
  assert.equal(portfolioDoc.privateRepos.length, 2);
  assert.equal(portfolioDoc.privateStats.login, 'me');
  assert.equal(portfolioDoc.privateStats.contributions, 9);
  assert.equal(s.token, null);
  assert.ok(calls.some((c) => c.u.includes('/applications/') && c.method === 'DELETE'));
});

test('respects GitHub interval: polling early does not call GitHub', async () => {
  const calls = github({ tokenReplies: [{ error: 'authorization_pending' }] });
  const { s } = await startSession();
  const before = calls.length;
  await device._advance(s); // nextPollAt is ~5s in the future
  assert.equal(calls.length, before);
});

test('slow_down increases the interval', async () => {
  github({ tokenReplies: [{ error: 'slow_down', interval: 10 }] });
  const { s } = await startSession();
  await tick(s);
  assert.ok(s.interval >= 10);
  assert.equal(s.status, 'waiting');
});

test('wrong phone account: nothing saved, token revoked', async () => {
  const calls = github({ tokenReplies: [{ access_token: 'ghu_2' }], login: 'intruder' });
  const { s } = await startSession();
  await tick(s);
  assert.equal(s.status, 'wrong_account');
  assert.match(s.message, /@intruder/);
  assert.equal(portfolioDoc.saved, 0);
  assert.ok(calls.some((c) => c.method === 'DELETE'));
});

test('app not installed yet: waits for install, then saves and revokes', async () => {
  let installed = false;
  const calls = github({ tokenReplies: [{ access_token: 'ghu_3' }], installs: () => (installed ? [{ id: 1 }] : []) });
  const { s } = await startSession();
  await tick(s);
  assert.equal(s.status, 'needs_install');
  assert.ok(s.token, 'token kept in memory only while waiting for install');
  installed = true;
  await tick(s);
  assert.equal(s.status, 'done');
  assert.equal(s.token, null);
  assert.ok(calls.some((c) => c.method === 'DELETE'));
});

test('user taps Cancel on GitHub -> denied', async () => {
  github({ tokenReplies: [{ error: 'access_denied' }] });
  const { s } = await startSession();
  await tick(s);
  assert.equal(s.status, 'denied');
});

test('code expires -> expired', async () => {
  github({ tokenReplies: [{ error: 'expired_token' }] });
  const { s } = await startSession();
  await tick(s);
  assert.equal(s.status, 'expired');
});

test('GitHub flaky: a few failures keep waiting, then a clear error', async () => {
  const { s } = await (async () => { github({ tokenReplies: [{ error: 'authorization_pending' }] }); return startSession(); })();
  global.fetch = async () => { throw new TypeError('down'); };
  for (let i = 0; i < 3; i++) { await tick(s); assert.equal(s.status, 'waiting'); }
  await tick(s);
  assert.equal(s.status, 'error');
});

test('starting again cancels the previous session', async () => {
  github({ tokenReplies: [{ error: 'authorization_pending' }] });
  const a = await startSession();
  const b = await startSession();
  assert.equal(a.s.status, 'cancelled');
  assert.equal(b.s.status, 'waiting');
});

test('poll by another user is refused', async () => {
  github({ tokenReplies: [{ error: 'authorization_pending' }] });
  const { view } = await startSession();
  await assert.rejects(device.poll({ user: { _id: 'other' }, params: { id: view.id } }, res()), (e) => e.status === 404);
});

test('device flow disabled in app settings -> clear message', async () => {
  global.fetch = async () => json(200, { error: 'device_flow_disabled' });
  await assert.rejects(startSession(), (e) => e.code === 'DEVICE_FLOW_DISABLED');
});

// ---- scan-only mode (PRIVATE_PUBLIC_URL set) ----
const env = require('../src/config/env');
const pctrl = require('../src/controllers/private.controller');
const pageRes = () => { const r = { html: '', url: null }; r.set = () => r; r.type = () => r; r.send = (h) => { r.html = h; }; r.redirect = (u) => { r.url = u; }; return r; };

async function scanSession(opts) {
  env.PRIVATE_PUBLIC_URL = 'https://ff.example.dev';
  github(opts);
  const out = await startSession();
  return out;
}
test.afterEach(() => { env.PRIVATE_PUBLIC_URL = ''; });

test('scan: start returns a scan URL on the public host', async () => {
  const { view } = await scanSession({ tokenReplies: [{ error: 'authorization_pending' }] });
  assert.match(view.scanUrl, /^https:\/\/ff\.example\.dev\/api\/v1\/private\/scan\/[a-f0-9]{32}$/);
});

test('scan: QR link sends the phone to GitHub Authorize with a scan_ state on the public callback', async () => {
  const { view, s } = await scanSession({ tokenReplies: [{ error: 'authorization_pending' }] });
  const r = pageRes();
  await device.scanStart({ params: { token: view.scanUrl.split('/').pop() } }, r);
  const u = new URL(r.url);
  assert.equal(u.searchParams.get('state'), `scan_${s.scanToken}`);
  assert.equal(u.searchParams.get('redirect_uri'), 'https://ff.example.dev/api/v1/private/callback');
  assert.equal(s.phoneOpened, true);
});

test('scan: phone approves -> repos saved, token revoked, phone sees success page', async () => {
  const { s } = await scanSession({ tokenReplies: [{ access_token: 'ghu_scan' }] });
  const calls = [];
  const prev = global.fetch;
  global.fetch = async (u, o) => { calls.push({ u: String(u), method: o?.method || 'GET' }); return prev(u, o); };
  const r = pageRes();
  await pctrl.callback({ query: { code: 'C', state: `scan_${s.scanToken}` } }, r);
  assert.equal(s.status, 'done');
  assert.match(r.html, /2 private repos added/);
  assert.equal(portfolioDoc.privateRepos.length, 2);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.u.includes('/applications/')));
});

test('scan: not installed yet -> phone is sent to the install page, laptop waits', async () => {
  let installed = false;
  const { s } = await scanSession({ tokenReplies: [{ access_token: 'ghu_i' }], installs: () => (installed ? [{ id: 1 }] : []) });
  const r = pageRes();
  await pctrl.callback({ query: { code: 'C', state: `scan_${s.scanToken}` } }, r);
  assert.equal(s.status, 'needs_install');
  assert.equal(r.url, 'https://github.com/apps/folioforge-test/installations/new');
  installed = true;
  await tick(s);
  assert.equal(s.status, 'done');
});

test('scan: someone else scans -> wrong account page, nothing saved', async () => {
  const { s } = await scanSession({ tokenReplies: [{ access_token: 't' }], login: 'stranger' });
  const r = pageRes();
  await pctrl.callback({ query: { code: 'C', state: `scan_${s.scanToken}` } }, r);
  assert.equal(s.status, 'wrong_account');
  assert.match(r.html, /Wrong GitHub account/);
  assert.equal(portfolioDoc.saved, 0);
});

test('scan: cancelled on GitHub / old QR -> friendly phone pages', async () => {
  const { s } = await scanSession({ tokenReplies: [{ error: 'authorization_pending' }] });
  const r = pageRes();
  await pctrl.callback({ query: { error: 'access_denied', state: `scan_${s.scanToken}` } }, r);
  assert.equal(s.status, 'denied');
  const r2 = pageRes();
  await device.scanStart({ params: { token: s.scanToken } }, r2);
  assert.match(r2.html, /expired/);
});

test('scan: works even if Device Flow is off (code is only a fallback)', async () => {
  env.PRIVATE_PUBLIC_URL = 'https://ff.example.dev';
  global.fetch = async (u) => (String(u).endsWith('/login/device/code') ? json(200, { error: 'device_flow_disabled' }) : json(404, {}));
  const { view, s } = await startSession();
  assert.ok(view.scanUrl);
  assert.equal(view.userCode, null);
  await tick(s); // no device code -> no GitHub call, keeps waiting
  assert.equal(s.status, 'waiting');
});
