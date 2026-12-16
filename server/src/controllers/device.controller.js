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

/** One step of the state machine. Never calls GitHub faster than GitHub's interval. */
async function advance(s) {
  if (FINAL.has(s.status)) return;
  if (s.expiresAt < Date.now()) return endSession(s, 'expired');
  if (Date.now() < s.nextPollAt) return;
  s.nextPollAt = Date.now() + s.interval * 1000;

  try {
    if (!s.token) {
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

  // One live session per creator: starting again cancels the old one.
  for (const s of sessions.values()) if (s.userId === String(req.user._id) && !FINAL.has(s.status)) await endSession(s, 'cancelled');

  const code = await priv.requestDeviceCode();
  const s = {
    id: crypto.randomBytes(12).toString('hex'),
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

module.exports = { start, poll, cancel, removeOne, _sessions: sessions, _advance: advance };
