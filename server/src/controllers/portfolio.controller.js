const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { cleanText, safeUrl } = require('../utils/sanitize');
const { suggestSlugs } = require('../utils/slug');
const { Portfolio, Template, Event } = require('../models');
const gen = require('../services/generation.service');
const { toPublic } = require('../services/presenter');

async function loadMine(req) {
  const p = await Portfolio.findOne({ ownerId: req.user._id });
  if (!p) throw ApiError.notFound('You have not generated a portfolio yet', 'NO_PORTFOLIO');
  return p;
}

const editable = (field, value) => (field?.value === value ? field : { value, isEdited: true });

async function getMine(req, res) {
  const p = await loadMine(req);
  ok(res, { portfolio: p, render: toPublic(p), publicUrl: p.slug ? `${env.CLIENT_URL}/u/${p.slug}` : null });
}

/** Apply a validated patch. Any text the user changes is flagged isEdited so sync never overwrites it. */
async function applyPatch(p, body) {
  if (body.name !== undefined) p.name = editable(p.name, cleanText(body.name, 80));
  if (body.headline !== undefined) p.headline = editable(p.headline, cleanText(body.headline, 120));
  if (body.bio !== undefined) p.bio = editable(p.bio, cleanText(body.bio, 600));
  if (body.email !== undefined) p.email = body.email;
  if (body.location !== undefined) p.location = cleanText(body.location, 80);
  if (body.templateId !== undefined) {
    const t = await Template.findOne({ key: body.templateId, isActive: true });
    if (!t) throw ApiError.badRequest(`Unknown or disabled template '${body.templateId}'`);
    p.templateId = body.templateId;
  }
  if (body.theme) p.theme = { ...(p.theme?.toObject?.() || p.theme || {}), ...body.theme };
  if (body.sections) p.sections = body.sections;

  if (body.projects) {
    const existing = new Map(p.projects.map((x) => [String(x._id), x]));
    p.projects = body.projects.map((inp, i) => {
      const old = inp._id ? existing.get(inp._id) : null;
      if (inp._id && !old) throw ApiError.badRequest(`Project ${inp._id} does not belong to this portfolio`);
      const base = old ? old.toObject() : { repoId: null, aiSource: 'manual', description: { value: '', isEdited: true } };
      const desc = inp.description !== undefined ? cleanText(inp.description, 400) : base.description.value;
      const tags = inp.tags ? inp.tags.map((t) => cleanText(t, 30)) : base.tags || [];
      return {
        ...base,
        title: cleanText(inp.title, 100),
        description: old ? editable(base.description, desc) : { value: desc, isEdited: true },
        tags,
        tagsEdited: base.tagsEdited || (old ? JSON.stringify(tags) !== JSON.stringify(base.tags) : true),
        liveUrl: inp.liveUrl !== undefined ? safeUrl(inp.liveUrl) : base.liveUrl,
        repoUrl: inp.repoUrl !== undefined ? safeUrl(inp.repoUrl) : base.repoUrl,
        image: inp.image !== undefined ? safeUrl(inp.image) : base.image,
        visible: inp.visible ?? base.visible ?? true,
        featured: inp.featured ?? base.featured ?? false,
        order: inp.order ?? i,
      };
    });
  }
  await p.save();
  return p;
}

async function updateMine(req, res) {
  const p = await loadMine(req);
  if (p.status === 'GENERATING') throw ApiError.conflict('GENERATION_IN_PROGRESS', 'Wait for generation to finish before editing');
  await applyPatch(p, req.body);
  ok(res, { portfolio: p, render: toPublic(p) }, 200, 'Saved');
}

/** PATCH /portfolios/:id — ownership enforced server-side (another creator's token -> 403). */
async function updateById(req, res) {
  const p = await Portfolio.findById(req.params.id);
  if (!p) throw ApiError.notFound('Portfolio not found');
  if (String(p.ownerId) !== String(req.user._id)) throw ApiError.forbidden('You can only edit your own portfolio');
  await applyPatch(p, req.body);
  ok(res, { portfolio: p, render: toPublic(p) }, 200, 'Saved');
}

async function getById(req, res) {
  const p = await Portfolio.findById(req.params.id);
  if (!p) throw ApiError.notFound('Portfolio not found');
  if (String(p.ownerId) !== String(req.user._id) && req.user.role !== 'ADMIN') throw ApiError.forbidden();
  ok(res, { portfolio: p });
}

async function sync(req, res) {
  const p = await loadMine(req);
  if (p.status === 'TAKEN_DOWN') throw ApiError.forbidden('This portfolio was taken down by an admin');
  const { portfolio, summary } = await gen.syncPortfolio(p._id);
  ok(res, { portfolio, render: toPublic(portfolio), summary }, 200, `Synced: ${summary.added} new, ${summary.missing} missing`);
}

async function publish(req, res) {
  const p = await loadMine(req);
  if (p.status === 'TAKEN_DOWN') throw ApiError.forbidden(`Taken down by admin: ${p.takedownReason || 'policy violation'}`);
  if (!['READY', 'PUBLISHED'].includes(p.status)) throw ApiError.conflict('NOT_READY', `Portfolio is ${p.status}; generate it first`);
  const slug = req.body.slug || p.slug;
  if (!slug) throw ApiError.badRequest('Choose a slug');
  const taken = async (s) => !!(await Portfolio.exists({ slug: s, _id: { $ne: p._id } }));
  if (await taken(slug)) {
    throw ApiError.conflict('SLUG_TAKEN', `'${slug}' is already taken`, { suggestions: await suggestSlugs(slug, taken) });
  }
  p.slug = slug;
  p.status = 'PUBLISHED';
  p.publishedAt = p.publishedAt || new Date();
  await p.save();
  ok(res, { portfolio: p, publicUrl: `${env.CLIENT_URL}/u/${p.slug}` }, 200, 'Published');
}

async function unpublish(req, res) {
  const p = await loadMine(req);
  if (p.status !== 'PUBLISHED') throw ApiError.conflict('NOT_PUBLISHED', 'Portfolio is not published');
  p.status = 'READY';
  p.publishedAt = undefined;
  await p.save();
  ok(res, { portfolio: p }, 200, 'Unpublished');
}

async function checkSlug(req, res) {
  const slug = String(req.query.slug || '').toLowerCase();
  if (!/^[a-z0-9-]{3,30}$/.test(slug)) return ok(res, { slug, available: false, reason: 'INVALID' });
  const mine = await Portfolio.findOne({ ownerId: req.user._id }).select('_id');
  const taken = async (s) => !!(await Portfolio.exists({ slug: s, _id: { $ne: mine?._id } }));
  const isTaken = await taken(slug);
  ok(res, { slug, available: !isTaken, suggestions: isTaken ? await suggestSlugs(slug, taken) : [] });
}

async function retryAI(req, res) {
  const p = await loadMine(req);
  const r = await gen.retryAI(p);
  ok(res, { portfolio: p, render: toPublic(p), ...r }, 200, r.aiPending ? 'AI still unavailable — kept fallback descriptions' : 'AI descriptions updated');
}

/** Analytics series: views per day (30d), downloads, top clicked projects, referrers. */
async function analytics(req, res) {
  const p = await loadMine(req);
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const match = { portfolioId: p._id, at: { $gte: since } };
  const [byDay, totals, topProjects, referrers] = await Promise.all([
    Event.aggregate([{ $match: { ...match, type: 'VIEW' } }, { $group: { _id: '$day', views: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Event.aggregate([{ $match: { portfolioId: p._id } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    Event.aggregate([{ $match: { ...match, type: 'PROJECT_CLICK' } }, { $group: { _id: '$projectId', clicks: { $sum: 1 } } }, { $sort: { clicks: -1 } }, { $limit: 5 }]),
    Event.aggregate([{ $match: { ...match, type: 'VIEW' } }, { $group: { _id: '$referrer', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 6 }]),
  ]);
  const days = [];
  const map = Object.fromEntries(byDay.map((d) => [d._id, d.views]));
  for (let i = 29; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    days.push({ day: d, views: map[d] || 0 });
  }
  const titleOf = Object.fromEntries(p.projects.map((x) => [String(x._id), x.title]));
  const t = Object.fromEntries(totals.map((x) => [x._id, x.count]));
  ok(res, {
    viewsPerDay: days,
    totals: { views: t.VIEW || 0, resumeDownloads: t.RESUME_DOWNLOAD || 0, projectClicks: t.PROJECT_CLICK || 0 },
    topProjects: topProjects.map((x) => ({ projectId: x._id, title: titleOf[x._id] || 'Unknown', clicks: x.clicks })),
    referrers: referrers.map((r) => ({ referrer: r._id || 'direct', count: r.count })),
  });
}

module.exports = { getMine, updateMine, updateById, getById, sync, publish, unpublish, checkSlug, retryAI, analytics };
