/**
 * "Scan to include private repos" (GitHub Device Flow).
 *
 * POST /private/device         -> { id, userCode, verificationUri, expiresAt }   (laptop shows a QR + code)
 * GET  /private/device/:id     -> { status, ... }                                 (laptop polls every few seconds)
 * DELETE /private/device/:id   -> cancel
 *
 * Status: waiting -> (needs_install) -> done | wrong_account | denied | expired | error
 * The phone owner must be the SAME GitHub account as the portfolio, or nothing is saved.
 * The token lives only in this process's memory while waiting for the install step, and is
 * revoked as soon as the repos are read (or the session ends in any other way).
 */
const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { Portfolio } = require('../models');
const { toPublic } = require('../services/presenter');
const priv = require('../services/private.service');

const MAX_SAVED = 50;
const MAX_FAILURES = 4;
const sessions = new Map(); // id -> session

const FINAL = new Set(['done', 'wrong_account', 'denied', 'expired', 'error', 'cancelled']);

async function endSession(s, status, extra = {}) {
  Object.assign(s, { status, ...extra });
  if (s.token) {
    const t = s.token;
    s.token = null;
    await priv.revokeToken(t);
  }
}

/** Remove finished / expired sessions (and revoke any token they still hold). */
async function sweep() {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (s.expiresAt < now && !FINAL.has(s.status)) await endSession(s, 'expired');
    if (s.expiresAt + 10 * 60 * 1000 < now) sessions.delete(id);
  }
}

function view(s) {
  return {
    id: s.id,
    status: s.status,
    username: s.username,
    userCode: s.userCode,
    verificationUri: s.verificationUri,
    expiresAt: new Date(s.expiresAt).toISOString(),
    installUrl: s.status === 'needs_install' ? priv.installUrl() : undefined,
    scanUrl: s.scanUrl || undefined, // scan-only QR (phone can reach this server)
    phoneOpened: !!s.phoneOpened,
    installMode: !!s.installMode,
    login: s.login || undefined,
    count: s.count,
    message: s.message,
  };
}

async function save(s, data) {
  const portfolio = await Portfolio.findOne({ ownerId: s.userId });
  if (!portfolio || portfolio.githubUsername !== s.username) {
    return endSession(s, 'error', { message: 'Portfolio changed while waiting. Generate again and rescan.' });
  }
  portfolio.privateRepos = data.repos.slice(0, MAX_SAVED);
  portfolio.privateStats = {
    enabled: true,
    login: data.login,
    totalPrivate: data.stats.totalPrivate,
    contributions: data.stats.contributions,
    connectedAt: new Date(),
  };
  await portfolio.save();
  await endSession(s, 'done', { count: portfolio.privateRepos.length, render: toPublic(portfolio) });
}

/** Reads the shared repos with the token we hold; decides the next status. */
async function readWithToken(s) {
  const data = await priv.readPrivateData(s.token);
  s.login = data.login;
  if (data.login !== s.username) {
    return endSession(s, 'wrong_account', { message: `That phone approved as @${data.login}, not @${s.username}. Nothing was saved.` });
  }
  if (data.needsInstall) {
    s.status = 'needs_install';
    return;
  }
  return save(s, data);
}

/** Installation is the data source: read metadata via the app, save, done. */
async function finishWithInstallation(s, installationId) {
  const data = await priv.readViaInstallation(installationId);
  data.stats.contributions = s.contributions ?? null;
  return save(s, { ...data, login: s.verifiedLogin });
}

/** One step of the state machine. Never calls GitHub faster than GitHub's interval. */
async function advance(s) {
  if (FINAL.has(s.status)) return;
  if (s.expiresAt < Date.now()) return endSession(s, 'expired');
  if (Date.now() < s.nextPollAt) return;
  s.nextPollAt = Date.now() + s.interval * 1000;

  try {
    if (s.installMode && s.status === 'needs_install' && s.verifiedLogin) {
      const inst = await priv.findInstallation(s.username);
      if (inst && inst.login === s.username) await finishWithInstallation(s, inst.id);
      s.failures = 0;
      return;
    }
    if (!s.token) {
      if (!s.deviceCode) return; // scan-only session: the token arrives through the phone's redirect
      const r = await priv.pollDeviceToken(s.deviceCode);
      if (r.denied) return endSession(s, 'denied');
      if (r.expired) return endSession(s, 'expired');
      if (r.slowDown) {
        s.interval = Math.max(s.interval + 5, r.interval || 0);
        s.nextPollAt = Date.now() + s.interval * 1000;
        return;
      }
      if (r.pending) return;
      s.token = r.token;
    }
    await readWithToken(s);
    s.failures = 0;
  } catch (e) {
    s.failures = (s.failures || 0) + 1;
    if (s.failures >= MAX_FAILURES) await endSession(s, 'error', { message: e.message || 'GitHub is not responding. Try again later.' });
  }
}

async function start(req, res) {
  if (!priv.isConfigured()) throw new ApiError(501, 'PRIVATE_NOT_CONFIGURED', 'Private repos mode is not set up on this server yet.');
  await sweep();
  const username = req.body.username.toLowerCase();
  const portfolio = await Portfolio.findOne({ ownerId: req.user._id }).select('githubUsername');
  if (!portfolio?.githubUsername) throw ApiError.badRequest('Generate the portfolio first, then add private repos.');
  if (portfolio.githubUsername !== username) throw ApiError.badRequest(`Your portfolio is for @${portfolio.githubUsername}. Generate @${username} first.`);

  // Own GitHub account (signed in to FolioForge with it) + app already installed -> no scan at all.
  if (priv.hasAppKey() && req.user.githubId && String(req.user.githubUsername || '').toLowerCase() === username) {
    const inst = await priv.findInstallation(username).catch(() => null);
    if (inst && inst.login === username) {
      const own = { id: crypto.randomBytes(12).toString('hex'), userId: String(req.user._id), username, status: 'waiting', verifiedLogin: username, expiresAt: Date.now() + 60000, interval: 5 };
      sessions.set(own.id, own);
      await finishWithInstallation(own, inst.id);
      return ok(res, { ...view(own), auto: true, render: own.render }, 201);
    }
  }

  // One live session per creator: starting again cancels the old one.
  for (const s of sessions.values()) if (s.userId === String(req.user._id) && !FINAL.has(s.status)) await endSession(s, 'cancelled');

  const scan = !!env.PRIVATE_PUBLIC_URL;
  let code = { deviceCode: null, userCode: null, verificationUri: null, expiresIn: 900, interval: 5 };
  try {
    code = await priv.requestDeviceCode();
  } catch (e) {
    if (!scan) throw e; // with scan mode the typed code is only a fallback
  }
  const scanToken = scan ? crypto.randomBytes(16).toString('hex') : null;
  const installMode = scan && priv.hasAppKey();
  const s = {
    id: crypto.randomBytes(12).toString('hex'),
    scanToken,
    installMode,
    scanUrl: scan ? `${env.PRIVATE_PUBLIC_URL}/api/v1/private/scan/${scanToken}` : null,
    userId: String(req.user._id),
    username,
    deviceCode: code.deviceCode,
    userCode: code.userCode,
    verificationUri: code.verificationUri,
    interval: code.interval,
    nextPollAt: Date.now() + code.interval * 1000,
    expiresAt: Date.now() + code.expiresIn * 1000,
    status: 'waiting',
    token: null,
  };
  sessions.set(s.id, s);
  ok(res, view(s), 201);
}

function own(req) {
  const s = sessions.get(req.params.id);
  if (!s || s.userId !== String(req.user._id)) throw ApiError.notFound('This QR session is not available. Start again.', 'DEVICE_SESSION_NOT_FOUND');
  return s;
}

async function poll(req, res) {
  const s = own(req);
  await advance(s);
  ok(res, { ...view(s), render: s.status === 'done' ? s.render : undefined });
}

async function cancel(req, res) {
  const s = own(req);
  if (!FINAL.has(s.status)) await endSession(s, 'cancelled');
  ok(res, view(s));
}

/** DELETE /private/repos/:repoId — hide one private repo from the portfolio. */
async function removeOne(req, res) {
  const id = Number(req.params.repoId);
  const portfolio = await Portfolio.findOne({ ownerId: req.user._id });
  if (!portfolio) throw ApiError.notFound('Portfolio not found');
  portfolio.privateRepos = (portfolio.privateRepos || []).filter((r) => r.repoId !== id);
  await portfolio.save();
  ok(res, { repos: portfolio.privateRepos, render: toPublic(portfolio) }, 200, 'Removed');
}

// ---------------- Scan-only (phone opens a link, taps Authorize, done) ----------------

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function phonePage(res, { icon, title, text, link }) {
  res.set('Cache-Control', 'no-store').type('html').send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>FolioForge</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e5e7eb;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}
.c{max-width:360px}.i{font-size:56px}h1{font-size:22px;margin:8px 0}p{color:#9ca3af}a{color:#a3e635}</style></head>
<body><div class="c"><div class="i">${icon}</div><h1>${esc(title)}</h1><p>${esc(text)}</p>${link ? `<p><a href="${esc(link)}">Continue</a></p>` : ''}</div></body></html>`);
}
const byScanToken = (t) => [...sessions.values()].find((x) => x.scanToken && x.scanToken === t);

/** GET /private/scan/:token — the QR target. Sends the phone to GitHub's Authorize screen. */
async function scanStart(req, res) {
  const s = byScanToken(req.params.token);
  if (!s || FINAL.has(s.status) || s.expiresAt < Date.now()) {
    return phonePage(res, { icon: '⌛', title: 'This QR has expired', text: 'Ask for a new QR on the laptop and scan again.' });
  }
  s.phoneOpened = true;
  if (s.installMode) {
    const inst = await priv.findInstallation(s.username).catch(() => null);
    s.installationId = inst && inst.login === s.username ? inst.id : null;
    // Installed before -> silent identity check (GitHub skips the screen). First time -> one "Install" tap.
    return res.redirect(s.installationId
      ? priv.authorizeUrl(`scan_${s.scanToken}`, env.PRIVATE_PUBLIC_URL)
      : priv.installUrlWithState(`scan_${s.scanToken}`));
  }
  if (s.status === 'needs_install') return res.redirect(priv.installUrl());
  res.redirect(priv.authorizeUrl(`scan_${s.scanToken}`, env.PRIVATE_PUBLIC_URL));
}

/** Called from /private/callback when state = scan_<token>. Runs on the phone's request. */
async function scanCallback(req, res, token) {
  const s = byScanToken(token);
  if (!s || FINAL.has(s.status)) return phonePage(res, { icon: '⌛', title: 'This QR has expired', text: 'Ask for a new QR on the laptop.' });
  if (req.query.error || !req.query.code) {
    await endSession(s, 'denied');
    return phonePage(res, { icon: '✋', title: 'Cancelled', text: 'Nothing was read or saved.' });
  }
  try {
    if (s.installMode) {
      await installModeCallback(s, req);
      return phoneResult(res, s);
    }
    const t = await priv.exchangeCode(String(req.query.code));
    if (s.token) await priv.revokeToken(s.token);
    s.token = t;
    await readWithToken(s);
  } catch (e) {
    await endSession(s, 'error', { message: e.message || 'GitHub did not respond.' });
  }
  return phoneResult(res, s);
}

async function installModeCallback(s, req) {
  const userToken = await priv.exchangeCode(String(req.query.code));
  const { login, contributions } = await priv.loginOf(userToken); // revokes the user token
  if (login !== s.username) {
    return endSession(s, 'wrong_account', { message: `That phone is signed in to GitHub as @${login}, not @${s.username}. Nothing was saved.` });
  }
  s.verifiedLogin = login;
  s.contributions = contributions;
  let instId = null;
  if (req.query.installation_id) {
    const owner = await priv.installationOwner(req.query.installation_id).catch(() => null);
    if (owner && owner.login === login) instId = owner.id;
  }
  if (!instId) {
    const inst = await priv.findInstallation(login).catch(() => null);
    if (inst && inst.login === login) instId = inst.id;
  }
  if (!instId) { s.status = 'needs_install'; return; }
  await finishWithInstallation(s, instId);
}

function phoneResult(res, s) {
  if (s.status === 'needs_install') return res.redirect(s.installMode ? priv.installUrlWithState(`scan_${s.scanToken}`) : priv.installUrl());
  if (s.status === 'done') return phonePage(res, { icon: '✅', title: `${s.count} private repo${s.count === 1 ? '' : 's'} added`, text: 'All set. Look at the laptop. You can close this tab.' });
  if (s.status === 'wrong_account') return phonePage(res, { icon: '⚠️', title: 'Wrong GitHub account', text: s.message });
  return phonePage(res, { icon: '⚠️', title: 'Something went wrong', text: s.message || 'Try a new QR.' });
}

/** /private/callback with installation_id but no usable state: match the waiting session by the installing account. */
async function installCallback(req, res) {
  const owner = await priv.installationOwner(req.query.installation_id).catch(() => null);
  const s = owner && [...sessions.values()]
    .filter((x) => x.installMode && !FINAL.has(x.status) && x.username === owner.login && x.phoneOpened)
    .sort((a, b) => b.expiresAt - a.expiresAt)[0];
  if (!s) return phonePage(res, { icon: '✅', title: 'Installed', text: 'Go back to the laptop and scan the QR again. It will finish instantly.' });
  if (!req.query.code) {
    s.status = 'needs_install';
    return phonePage(res, { icon: '✅', title: 'Installed', text: 'Scan the QR on the laptop once more to finish.' });
  }
  try {
    await installModeCallback(s, req);
  } catch (e) {
    await endSession(s, 'error', { message: e.message || 'GitHub did not respond.' });
  }
  return phoneResult(res, s);
}

/** GET /private/phone/installed — GitHub's Setup URL after "Install". */
async function installedPage(req, res) {
  phonePage(res, { icon: '✅', title: 'Installed', text: 'Your laptop will show your private repos in a few seconds. You can close this tab.', link: `${env.CLIENT_URL}/app/private?status=installed` });
}

module.exports = { start, poll, cancel, removeOne, scanStart, scanCallback, installCallback, installedPage, _sessions: sessions, _advance: advance };
