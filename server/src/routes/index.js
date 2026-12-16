const express = require('express');
const h = require('../utils/asyncHandler');
const validate = require('../middlewares/validate');
const v = require('../validators');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { authLimiter, previewLimiter, generationLimiter, eventLimiter } = require('../middlewares/rateLimit');
const auth = require('../controllers/auth.controller');
const gen = require('../controllers/generation.controller');
const pf = require('../controllers/portfolio.controller');
const pub = require('../controllers/public.controller');
const admin = require('../controllers/admin.controller');
const priv = require('../controllers/private.controller');
const device = require('../controllers/device.controller');

const r = express.Router();
const creator = [requireAuth, requireRole('CREATOR')];
const adminOnly = [requireAuth, requireRole('ADMIN')];

r.get('/health', (req, res) => res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } }));

// ---- Auth ----
r.post('/auth/register', authLimiter, validate(v.register), h(auth.register));
r.post('/auth/login', authLimiter, validate(v.login), h(auth.login));
r.get('/auth/me', requireAuth, h(auth.me));
r.get('/auth/github', authLimiter, h(auth.githubStart));
r.get('/auth/github/callback', h(auth.githubCallback));

// ---- Generation ----
r.post('/generations', creator, generationLimiter, validate(v.usernameBody), h(gen.start));
r.get('/generations/:jobId/stream', requireAuth, h(gen.stream));
r.get('/generations/:jobId', requireAuth, h(gen.getOne));
r.post('/preview', previewLimiter, validate(v.usernameBody), h(gen.preview));

// ---- Creator portfolio ----
r.get('/portfolios/me', creator, h(pf.getMine));
r.patch('/portfolios/me', creator, validate(v.updatePortfolio), h(pf.updateMine));
r.post('/portfolios/me/sync', creator, h(pf.sync));
r.post('/portfolios/me/publish', creator, validate(v.publish), h(pf.publish));
r.post('/portfolios/me/unpublish', creator, h(pf.unpublish));
r.post('/portfolios/me/ai/retry', creator, generationLimiter, h(pf.retryAI));
r.get('/portfolios/me/analytics', creator, h(pf.analytics));
r.get('/portfolios/slug-check', creator, h(pf.checkSlug));
r.get('/portfolios/:id', requireAuth, h(pf.getById));
r.patch('/portfolios/:id', creator, validate(v.updatePortfolio), h(pf.updateById));

// ---- Private repos (optional, opt-in) ----
r.get('/private/status', creator, h(priv.status));
r.post('/private/start', creator, authLimiter, h(priv.start));
r.get('/private/callback', h(priv.callback));
r.get('/private/pending', creator, h(priv.getPending));
r.post('/private/select', creator, validate(v.privateSelect), h(priv.select));
r.delete('/private', creator, h(priv.remove));
r.post('/private/device', creator, authLimiter, validate(v.usernameBody), h(device.start));
r.get('/private/device/:id', creator, h(device.poll));
r.delete('/private/device/:id', creator, h(device.cancel));
r.delete('/private/repos/:repoId', creator, h(device.removeOne));
r.get('/private/scan/:token', h(device.scanStart));
r.get('/private/phone/installed', h(device.installedPage));

// ---- Public ----
r.get('/public/portfolios', h(pub.showcase));
r.get('/public/sitemap', h(pub.sitemapList));
r.get('/public/portfolios/:slug', h(pub.getPublic));
r.get('/public/portfolios/:slug/resume.pdf', h(pub.resume));
r.post('/public/portfolios/:slug/events', eventLimiter, validate(v.trackEvent), h(pub.track));
r.get('/templates', h(pub.templates));

// ---- Admin ----
r.get('/admin/stats', adminOnly, h(admin.stats));
r.get('/admin/quota', adminOnly, h(admin.quota));
r.get('/admin/generations', adminOnly, h(admin.generations));
r.get('/admin/users', adminOnly, h(admin.users));
r.patch('/admin/users/:id', adminOnly, validate(v.userAdmin), h(admin.updateUser));
r.get('/admin/portfolios', adminOnly, h(admin.portfolios));
r.patch('/admin/portfolios/:id', adminOnly, validate(v.takedown), h(admin.moderate));
r.post('/admin/portfolios/:id/sync', adminOnly, h(admin.syncAny));
r.get('/admin/templates', adminOnly, h(admin.listTemplates));
r.patch('/admin/templates/:key', adminOnly, validate(v.templateAdmin), h(admin.updateTemplate));

module.exports = r;
