const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { encrypt } = require('../utils/crypto');
const { signToken } = require('../middlewares/auth');
const { User, Portfolio } = require('../models');

const BCRYPT_COST = 12;
const oauthStates = new Map(); // state -> expiry (CSRF protection for OAuth)

async function register(req, res) {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) throw ApiError.conflict('EMAIL_TAKEN', 'An account with this email already exists');
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, BCRYPT_COST), role: 'CREATOR' });
  ok(res, { token: signToken(user), user: user.toSafeJSON() }, 201, 'Account created');
}

async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = user?.passwordHash && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  if (!user.isActive) throw ApiError.forbidden('This account has been disabled');
  ok(res, { token: signToken(user), user: user.toSafeJSON() }, 200, 'Logged in');
}

async function me(req, res) {
  const portfolio = await Portfolio.findOne({ ownerId: req.user._id }).select('status slug templateId lastSyncedAt');
  ok(res, { user: req.user.toSafeJSON(), portfolio });
}

function githubStart(req, res) {
  if (!env.GITHUB_CLIENT_ID) throw new ApiError(501, 'OAUTH_NOT_CONFIGURED', 'GitHub sign-in is not configured on this server');
  const state = crypto.randomBytes(16).toString('hex');
  oauthStates.set(state, Date.now() + 10 * 60 * 1000);
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: `${env.SERVER_URL}/api/v1/auth/github/callback`,
    scope: 'read:user user:email',
    state,
    allow_signup: 'true',
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
}

async function githubCallback(req, res) {
  const fail = (code) => res.redirect(`${env.CLIENT_URL}/login?error=${code}`);
  const { code, state } = req.query;
  const exp = oauthStates.get(state);
  oauthStates.delete(state);
  if (!code || !exp || exp < Date.now()) return fail('oauth_state');

  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code }),
  }).then((r) => r.json()).catch(() => null);
  if (!tokenRes?.access_token) return fail('oauth_token');

  const gh = { Authorization: `Bearer ${tokenRes.access_token}`, 'User-Agent': 'FolioForge' };
  const profile = await fetch('https://api.github.com/user', { headers: gh }).then((r) => r.json()).catch(() => null);
  if (!profile?.id) return fail('oauth_profile');
  let email = profile.email;
  if (!email) {
    const emails = await fetch('https://api.github.com/user/emails', { headers: gh }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    email = emails.find?.((e) => e.primary)?.email || `${profile.login}@users.noreply.github.com`;
  }

  let user = await User.findOne({ $or: [{ githubId: String(profile.id) }, { email: email.toLowerCase() }] });
  if (!user) user = new User({ name: profile.name || profile.login, email, role: 'CREATOR' });
  user.githubId = String(profile.id);
  user.githubUsername = profile.login.toLowerCase();
  user.githubToken = encrypt(tokenRes.access_token); // AES-256-GCM, never returned to the client
  await user.save();
  // Token is passed in the URL fragment (never sent to servers / logs).
  res.redirect(`${env.CLIENT_URL}/auth/callback#token=${signToken(user)}`);
}

module.exports = { register, login, me, githubStart, githubCallback };
