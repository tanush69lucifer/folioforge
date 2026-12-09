const ApiError = require('../utils/ApiError');
const { ok, paged, parseListQuery, escapeRegex } = require('../utils/respond');
const { User, Portfolio, Generation, ApiQuota, Template, Snapshot } = require('../models');
const { getLastQuota } = require('../services/github.service');
const gen = require('../services/generation.service');

async function stats(req, res) {
  const [users, creators, portfolios, published, takenDown, generations, agg, snapshots] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'CREATOR' }),
    Portfolio.countDocuments(),
    Portfolio.countDocuments({ status: 'PUBLISHED' }),
    Portfolio.countDocuments({ status: 'TAKEN_DOWN' }),
    Generation.countDocuments(),
    Generation.aggregate([{ $group: { _id: null, githubCalls: { $sum: '$githubCalls' }, cacheHits: { $sum: '$cacheHits' }, aiTokens: { $sum: '$aiTokens' }, failed: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } } } }]),
    Snapshot.countDocuments(),
  ]);
  const a = agg[0] || { githubCalls: 0, cacheHits: 0, aiTokens: 0, failed: 0 };
  const byProvider = await Generation.aggregate([{ $match: { aiProvider: { $exists: true } } }, { $group: { _id: '$aiProvider', count: { $sum: 1 } } }]);
  ok(res, {
    users, creators, portfolios, published, takenDown, generations,
    failedGenerations: a.failed,
    githubCalls: a.githubCalls,
    cacheHits: a.cacheHits,
    aiTokens: a.aiTokens,
    cachedSnapshots: snapshots,
    aiProviders: byProvider.map((x) => ({ provider: x._id, count: x.count })),
    quota: getLastQuota(),
  });
}

async function quota(req, res) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const samples = await ApiQuota.find({ sampledAt: { $gte: since } }).sort('sampledAt').limit(1000).lean();
  // Bucket to 30-minute points for the chart
  const buckets = {};
  for (const s of samples) {
    const k = new Date(Math.floor(s.sampledAt.getTime() / 1800000) * 1800000).toISOString();
    buckets[k] = { at: k, remaining: s.remaining, limit: s.limit, tokenType: s.tokenType };
  }
  ok(res, { latest: getLastQuota() || samples.at(-1) || null, series: Object.values(buckets) });
}

async function generations(req, res) {
  const { page, limit, skip, sort, search } = parseListQuery(req.query);
  const filter = {};
  if (search) filter.username = new RegExp(escapeRegex(search.toLowerCase()));
  if (['RUNNING', 'DONE', 'FAILED'].includes(req.query.status)) filter.status = req.query.status;
  const [items, total] = await Promise.all([Generation.find(filter).sort(sort).skip(skip).limit(limit).populate('userId', 'name email').lean(), Generation.countDocuments(filter)]);
  paged(res, items, { page, limit, total });
}

async function users(req, res) {
  const { page, limit, skip, sort, search } = parseListQuery(req.query);
  const filter = search ? { $or: [{ email: new RegExp(escapeRegex(search), 'i') }, { name: new RegExp(escapeRegex(search), 'i') }] } : {};
  const [items, total] = await Promise.all([User.find(filter).sort(sort).skip(skip).limit(limit), User.countDocuments(filter)]);
  paged(res, items.map((u) => u.toSafeJSON()), { page, limit, total });
}

async function updateUser(req, res) {
  const u = await User.findById(req.params.id);
  if (!u) throw ApiError.notFound('User not found');
  if (u.role === 'ADMIN') throw ApiError.forbidden('Admins cannot be disabled here');
  u.isActive = req.body.isActive;
  await u.save();
  ok(res, u.toSafeJSON(), 200, u.isActive ? 'User enabled' : 'User disabled');
}

async function portfolios(req, res) {
  const { page, limit, skip, sort, search } = parseListQuery(req.query);
  const filter = {};
  if (search) filter.$or = [{ slug: new RegExp(escapeRegex(search.toLowerCase())) }, { githubUsername: new RegExp(escapeRegex(search.toLowerCase())) }];
  if (req.query.status) filter.status = String(req.query.status);
  const [items, total] = await Promise.all([
    Portfolio.find(filter).select('slug githubUsername status templateId takedownReason updatedAt ownerId name').sort(sort).skip(skip).limit(limit).populate('ownerId', 'name email').lean(),
    Portfolio.countDocuments(filter),
  ]);
  paged(res, items, { page, limit, total });
}

/** Take down / restore with reason (PUBLISHED -> TAKEN_DOWN requires a reason; owner sees it on their dashboard). */
async function moderate(req, res) {
  const p = await Portfolio.findById(req.params.id);
  if (!p) throw ApiError.notFound('Portfolio not found');
  if (req.body.action === 'TAKE_DOWN') {
    p.status = 'TAKEN_DOWN';
    p.takedownReason = req.body.reason;
  } else {
    if (p.status !== 'TAKEN_DOWN') throw ApiError.conflict('NOT_TAKEN_DOWN', 'Portfolio is not taken down');
    p.status = 'READY';
    p.publishedAt = undefined;
    p.takedownReason = undefined;
  }
  await p.save();
  ok(res, p, 200, req.body.action === 'TAKE_DOWN' ? 'Portfolio taken down' : 'Portfolio restored (owner can re-publish)');
}

async function syncAny(req, res) {
  const { summary } = await gen.syncPortfolio(req.params.id, { bypassCooldown: true });
  ok(res, summary, 200, 'Synced');
}

async function listTemplates(req, res) {
  ok(res, await Template.find().sort('key').lean());
}

async function updateTemplate(req, res) {
  const t = await Template.findOneAndUpdate({ key: req.params.key }, { isActive: req.body.isActive }, { new: true });
  if (!t) throw ApiError.notFound('Template not found');
  ok(res, t);
}

module.exports = { stats, quota, generations, users, updateUser, portfolios, moderate, syncAny, listTemplates, updateTemplate };
