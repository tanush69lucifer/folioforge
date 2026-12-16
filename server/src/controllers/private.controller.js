const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { Portfolio } = require('../models');
const { toPublic } = require('../services/presenter');
const priv = require('../services/private.service');

const states = new Map(); // state -> { userId, exp }   (CSRF + ties the GitHub callback to the logged-in creator)
const back = (res, status, extra = '') => res.redirect(`${env.CLIENT_URL}/app/private?status=${status}${extra}`);

function savedView(p) {
  return {
    enabled: !!p?.privateStats?.enabled,
    totalPrivate: p?.privateStats?.totalPrivate || 0,
    contributions: p?.privateStats?.contributions ?? null,
    connectedAt: p?.privateStats?.connectedAt || null,
    repos: p?.privateRepos || [],
  };
}

/** GET /private/status — is the feature configured, and what is saved right now. */
async function status(req, res) {
  const p = await Portfolio.findOne({ ownerId: req.user._id }).select('privateRepos privateStats githubUsername');
  ok(res, {
    configured: priv.isConfigured(),
    installUrl: priv.installUrl(),
    hasPortfolio: !!p?.githubUsername,
    username: p?.githubUsername || '',
    pending: !!priv.getPending(req.user._id),
    saved: savedView(p),
  });
}

/** POST /private/start — returns the github.com approval URL (the browser navigates there). */
async function start(req, res) {
  if (!priv.isConfigured()) throw new ApiError(501, 'PRIVATE_NOT_CONFIGURED', 'Private repos mode is not set up on this server yet.');
  const state = crypto.randomBytes(16).toString('hex');
  states.set(state, { userId: String(req.user._id), exp: Date.now() + 10 * 60 * 1000 });
  ok(res, { url: priv.authorizeUrl(state) });
}

/** GET /private/callback — GitHub redirects here. Reads the data, revokes the token, sends the user back. */
async function callback(req, res) {
  const { code, state, error, setup_action: setupAction } = req.query;
  if (typeof state === 'string' && state.startsWith('scan_')) return require('./device.controller').scanCallback(req, res, state.slice(5));
  if (priv.hasAppKey() && req.query.installation_id && setupAction && !states.has(state)) return require('./device.controller').installCallback(req, res);
  if (error) return back(res, 'denied');

  const s = states.get(state);
  states.delete(state);
  if (!s || s.exp < Date.now()) {
    // Coming back from the "install app / choose repos" screen has no state: let the client restart the flow.
    return back(res, setupAction ? 'installed' : 'expired');
  }
  if (!code) return back(res, 'denied');

  try {
    const data = await priv.collect(String(code));
    if (data.needsInstall) return back(res, 'needs_install');
    priv.setPending(s.userId, data);
    return back(res, 'ok', `&count=${data.repos.length}`);
  } catch (e) {
    console.warn('[private] callback failed:', e.code || e.message);
    return back(res, 'error', `&code=${encodeURIComponent(e.code || 'PRIVATE_FAILED')}`);
  }
}

/** GET /private/pending — the checklist data (repo names etc.) waiting for the user's selection. */
async function getPending(req, res) {
  const p = priv.getPending(req.user._id);
  if (!p) throw ApiError.notFound('Nothing to review. Connect GitHub again to load your private repos.', 'PRIVATE_NOTHING_PENDING');
  const mine = await Portfolio.findOne({ ownerId: req.user._id }).select('privateRepos githubUsername');
  ok(res, {
    login: p.login,
    portfolioUsername: mine?.githubUsername || '',
    mismatch: !!mine?.githubUsername && p.login !== mine.githubUsername.toLowerCase(),
    repos: p.repos,
    stats: p.stats,
    selected: (mine?.privateRepos || []).map((r) => r.repoId),
    expiresAt: new Date(p.expiresAt).toISOString(),
  });
}

/** POST /private/select — saves ONLY the ticked repos (plus counts), then forgets the rest. */
async function select(req, res) {
  const p = priv.getPending(req.user._id);
  if (!p) throw ApiError.conflict('PRIVATE_EXPIRED', 'This review expired (15 min). Connect GitHub again.');
  const portfolio = await Portfolio.findOne({ ownerId: req.user._id });
  if (!portfolio?.githubUsername) throw ApiError.badRequest('Generate your portfolio first, then add private repos.');
  // Private repos can only be added to the portfolio of the SAME GitHub account that approved access.
  if (!p.login || p.login !== portfolio.githubUsername.toLowerCase()) {
    priv.clearPending(req.user._id);
    throw ApiError.forbidden(`You connected GitHub as @${p.login || 'unknown'}, but this portfolio is for @${portfolio.githubUsername}. Private repos can only be added to your own portfolio.`);
  }

  const wanted = new Set(req.body.repoIds);
  const chosen = p.repos.filter((r) => wanted.has(r.repoId));
  portfolio.privateRepos = chosen;
  portfolio.privateStats = {
    enabled: true,
    login: p.login,
    totalPrivate: req.body.showStats ? p.stats.totalPrivate : chosen.length,
    contributions: req.body.showStats ? p.stats.contributions : null,
    connectedAt: new Date(),
  };
  await portfolio.save();
  priv.clearPending(req.user._id);
  ok(res, { saved: savedView(portfolio), render: toPublic(portfolio) }, 200, `Saved ${chosen.length} private repo${chosen.length === 1 ? '' : 's'}`);
}

/** DELETE /private — "Remove my private data". */
async function remove(req, res) {
  priv.clearPending(req.user._id);
  const portfolio = await Portfolio.findOne({ ownerId: req.user._id });
  if (portfolio) {
    portfolio.privateRepos = [];
    portfolio.privateStats = { enabled: false, login: '', totalPrivate: 0, contributions: null, connectedAt: null };
    await portfolio.save();
  }
  ok(res, { saved: savedView(portfolio), render: portfolio ? toPublic(portfolio) : null }, 200, 'Private data removed');
}

module.exports = { status, start, callback, getPending, select, remove };
