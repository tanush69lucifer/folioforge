/**
 * Private repos mode (optional, opt-in).
 *
 * Flow: user approves our read-only GitHub App on github.com -> we exchange the code for a
 * short-lived user token -> read private repo metadata (names, language, stars, dates) and the
 * private contribution count -> REVOKE the token immediately. The token is never stored.
 *
 * Every call here has a timeout and one retry. Nothing in this file is on the normal
 * generation path, so a failure here can never break a public-only portfolio.
 */
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { cleanText } = require('../utils/sanitize');

const MAX_REPOS = 200;
const PENDING_TTL_MS = 15 * 60 * 1000;
const pending = new Map(); // userId -> { repos, stats, expiresAt }   (selection screen data, never the token)

const isConfigured = () => !!(env.GHAPP_SLUG && env.GHAPP_CLIENT_ID && env.GHAPP_CLIENT_SECRET);
const installUrl = () => (env.GHAPP_SLUG ? `${env.GITHUB_WEB_BASE}/apps/${env.GHAPP_SLUG}/installations/new` : null);

function authorizeUrl(state, base = env.SERVER_URL) {
  const params = new URLSearchParams({
    client_id: env.GHAPP_CLIENT_ID,
    redirect_uri: `${base}/api/v1/private/callback`,
    state,
  });
  return `${env.GITHUB_WEB_BASE}/login/oauth/authorize?${params}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch with timeout + one retry on network errors / 5xx. Returns the Response or throws ApiError. */
async function ghFetch(url, opts = {}, { retries = 1 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(env.PRIVATE_TIMEOUT_MS) });
      if (res.status >= 500 && attempt < retries) {
        await sleep(400);
        continue;
      }
      return res;
    } catch {
      if (attempt < retries) {
        await sleep(400);
        continue;
      }
      throw new ApiError(503, 'GITHUB_UNAVAILABLE', 'GitHub is not reachable right now. Please try again.');
    }
  }
}

const apiHeaders = (token) => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
  'User-Agent': 'FolioForge-Portfolio-Generator',
  'X-GitHub-Api-Version': '2022-11-28',
});

async function exchangeCode(code) {
  const res = await ghFetch(`${env.GITHUB_WEB_BASE}/login/oauth/access_token`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.GHAPP_CLIENT_ID, client_secret: env.GHAPP_CLIENT_SECRET, code }),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.access_token) throw new ApiError(400, 'PRIVATE_CODE_INVALID', 'GitHub approval expired or was cancelled. Please try again.');
  return json.access_token;
}

/** Best effort: the token is deleted on GitHub's side right after we read the data. */
async function revokeToken(token) {
  try {
    const basic = Buffer.from(`${env.GHAPP_CLIENT_ID}:${env.GHAPP_CLIENT_SECRET}`).toString('base64');
    const res = await ghFetch(`${env.GITHUB_API_BASE}/applications/${env.GHAPP_CLIENT_ID}/token`, {
      method: 'DELETE',
      headers: { ...apiHeaders(token), Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token: token }),
    });
    if (res.status !== 204) console.warn(`[private] token revoke returned ${res.status} (token will still expire on its own)`);
    return res.status === 204;
  } catch {
    console.warn('[private] token revoke failed (token will still expire on its own)');
    return false;
  }
}

async function getJson(path, token) {
  const res = await ghFetch(`${env.GITHUB_API_BASE}${path}`, { headers: apiHeaders(token) });
  if (res.status === 401) throw new ApiError(401, 'PRIVATE_TOKEN_INVALID', 'GitHub approval expired. Please connect again.');
  if (res.status === 403 || res.status === 429) throw ApiError.tooMany('GITHUB_RATE_LIMITED', 'GitHub is rate limiting right now. Try again in a minute.');
  if (!res.ok) throw new ApiError(502, 'GITHUB_ERROR', `GitHub returned ${res.status}`);
  return res.json();
}

const shapeRepo = (r) => ({
  repoId: r.id,
  name: cleanText(r.name, 100),
  owner: cleanText(r.owner?.login || '', 39),
  description: cleanText(r.description || '', 300),
  language: r.language || '',
  stars: r.stargazers_count || 0,
  updatedAt: r.pushed_at || r.updated_at || null,
});

/** Private contributions (last year). Optional: null when GitHub doesn't give it. */
async function privateContributions(token) {
  try {
    const res = await ghFetch(`${env.GITHUB_API_BASE}/graphql`, {
      method: 'POST',
      headers: { ...apiHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'query { viewer { contributionsCollection { restrictedContributionsCount } } }' }),
    }, { retries: 0 });
    if (!res.ok) return null;
    const json = await res.json();
    const n = json?.data?.viewer?.contributionsCollection?.restrictedContributionsCount;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/**
 * Reads everything the user shared with the app.
 * @returns {{ needsInstall: boolean, repos: object[], stats: { totalPrivate, contributions } }}
 */
async function readPrivateData(token) {
  const me = await getJson('/user', token);
  const login = String(me.login || '').toLowerCase();
  const inst = await getJson('/user/installations?per_page=100', token);
  const installations = inst.installations || [];
  if (!installations.length) return { needsInstall: true, login, repos: [], stats: { totalPrivate: 0, contributions: null } };

  const seen = new Map();
  for (const i of installations) {
    for (let page = 1; page <= 4 && seen.size < MAX_REPOS; page++) {
      const data = await getJson(`/user/installations/${i.id}/repositories?per_page=100&page=${page}`, token);
      for (const r of data.repositories || []) if (r.private) seen.set(r.id, shapeRepo(r));
      if ((data.repositories || []).length < 100) break;
    }
  }
  const repos = [...seen.values()].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)).slice(0, MAX_REPOS);
  const contributions = await privateContributions(token);
  return { needsInstall: false, login, repos, stats: { totalPrivate: repos.length, contributions } };
}

/** Code -> token -> read -> revoke. The token never leaves this function. */
async function collect(code) {
  const token = await exchangeCode(code);
  try {
    return await readPrivateData(token);
  } finally {
    await revokeToken(token);
  }
}

// ---------------- App identity: read through the user's installation ----------------
const fs = require('fs');
const jwt = require('jsonwebtoken');
let cachedKey = null;

function privateKey() {
  if (cachedKey !== null) return cachedKey;
  try {
    cachedKey = env.GHAPP_PRIVATE_KEY || (env.GHAPP_PRIVATE_KEY_PATH ? fs.readFileSync(env.GHAPP_PRIVATE_KEY_PATH, 'utf8') : '');
  } catch (e) {
    console.warn(`[private] could not read GHAPP_PRIVATE_KEY_PATH: ${e.message}`);
    cachedKey = '';
  }
  return cachedKey;
}
const hasAppKey = () => !!(env.GHAPP_ID && privateKey());

/** Short-lived JWT (9 min) that proves "this request comes from the FolioForge app". */
function appJwt() {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ iat: now - 60, exp: now + 9 * 60, iss: String(env.GHAPP_ID) }, privateKey(), { algorithm: 'RS256' });
}

async function appGet(path) {
  const res = await ghFetch(`${env.GITHUB_API_BASE}${path}`, { headers: apiHeaders(appJwt()) });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(502, 'GITHUB_ERROR', `GitHub returned ${res.status}`);
  return res.json();
}

/** Has @username installed our app? -> { id, login } | null */
async function findInstallation(username) {
  const i = await appGet(`/users/${encodeURIComponent(username)}/installation`);
  return i ? { id: i.id, login: String(i.account?.login || '').toLowerCase() } : null;
}
/** Installation id -> owning account login. */
async function installationOwner(id) {
  const i = await appGet(`/app/installations/${encodeURIComponent(id)}`);
  return i ? { id: i.id, login: String(i.account?.login || '').toLowerCase() } : null;
}

/** Read private repos through the installation (metadata only), then revoke the 1-hour token. */
async function readViaInstallation(installationId) {
  const res = await ghFetch(`${env.GITHUB_API_BASE}/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
    method: 'POST',
    headers: { ...apiHeaders(appJwt()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ permissions: { metadata: 'read' } }),
  });
  const j = await res.json().catch(() => ({}));
  if (!j.token) throw new ApiError(502, 'GITHUB_ERROR', 'GitHub did not issue an installation token.');
  const token = j.token;
  try {
    const seen = new Map();
    for (let page = 1; page <= 4 && seen.size < MAX_REPOS; page++) {
      const data = await getJson(`/installation/repositories?per_page=100&page=${page}`, token);
      for (const r of data.repositories || []) if (r.private) seen.set(r.id, shapeRepo(r));
      if ((data.repositories || []).length < 100) break;
    }
    const repos = [...seen.values()].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)).slice(0, MAX_REPOS);
    return { repos, stats: { totalPrivate: repos.length, contributions: null } };
  } finally {
    ghFetch(`${env.GITHUB_API_BASE}/installation/token`, { method: 'DELETE', headers: apiHeaders(token) }, { retries: 0 }).catch(() => {});
  }
}

/** Verified GitHub login of a user token (used as the identity proof), then revokes it. */
async function loginOf(userToken) {
  try {
    const me = await getJson('/user', userToken);
    const contributions = await privateContributions(userToken);
    return { login: String(me.login || '').toLowerCase(), contributions };
  } finally {
    await revokeToken(userToken);
  }
}

function installUrlWithState(state) {
  const u = installUrl();
  return u ? `${u}?state=${encodeURIComponent(state)}` : null;
}

// ---------------- Device Flow (QR + code on the owner's phone) ----------------
const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

/** Step 1: ask GitHub for a user code. No secret needed for device flow. */
async function requestDeviceCode() {
  const res = await ghFetch(`${env.GITHUB_WEB_BASE}/login/device/code`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.GHAPP_CLIENT_ID }),
  });
  const j = await res.json().catch(() => ({}));
  if (j.error === 'device_flow_disabled') throw new ApiError(501, 'DEVICE_FLOW_DISABLED', 'Turn on "Enable Device Flow" in the GitHub App settings.');
  if (!j.device_code) throw new ApiError(502, 'GITHUB_ERROR', 'GitHub did not return a code. Try again.');
  return {
    deviceCode: j.device_code,
    userCode: j.user_code,
    verificationUri: j.verification_uri || `${env.GITHUB_WEB_BASE}/login/device`,
    expiresIn: j.expires_in || 900,
    interval: j.interval || 5,
  };
}

/** Step 2: one poll. Returns { token } | { pending } | { slowDown } | { expired } | { denied }. */
async function pollDeviceToken(deviceCode) {
  const res = await ghFetch(`${env.GITHUB_WEB_BASE}/login/oauth/access_token`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.GHAPP_CLIENT_ID, device_code: deviceCode, grant_type: DEVICE_GRANT }),
  }, { retries: 0 });
  const j = await res.json().catch(() => ({}));
  if (j.access_token) return { token: j.access_token };
  if (j.error === 'authorization_pending') return { pending: true };
  if (j.error === 'slow_down') return { slowDown: true, interval: j.interval };
  if (j.error === 'expired_token') return { expired: true };
  if (j.error === 'access_denied') return { denied: true };
  return { pending: true, warning: j.error || `status ${res.status}` };
}

function setPending(userId, data) {
  pending.set(String(userId), { ...data, expiresAt: Date.now() + PENDING_TTL_MS });
}
function getPending(userId) {
  const p = pending.get(String(userId));
  if (!p) return null;
  if (p.expiresAt < Date.now()) {
    pending.delete(String(userId));
    return null;
  }
  return p;
}
const clearPending = (userId) => pending.delete(String(userId));

module.exports = {
  isConfigured, installUrl, authorizeUrl, ghFetch, exchangeCode, revokeToken, readPrivateData, collect,
  setPending, getPending, clearPending, shapeRepo, requestDeviceCode, pollDeviceToken,
  hasAppKey, appJwt, findInstallation, installationOwner, readViaInstallation, loginOf, installUrlWithState,
  _resetKey: () => { cachedKey = null; },
};
