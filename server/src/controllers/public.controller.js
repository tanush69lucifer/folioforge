const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { visitorHash } = require('../utils/crypto');
const { Portfolio, Event, Template } = require('../models');
const { toPublic } = require('../services/presenter');
const { buildResume } = require('../services/pdf.service');
const publicCache = require('../utils/publicCache');

const today = () => new Date().toISOString().slice(0, 10);

/** Unpublished / taken-down / unknown slugs all return the SAME 404 (no existence leak). */
async function findPublished(slug) {
  const p = await Portfolio.findOne({ slug: String(slug).toLowerCase(), status: 'PUBLISHED' });
  if (!p) throw ApiError.notFound('Portfolio not found', 'PORTFOLIO_NOT_FOUND');
  return p;
}

function referrerHost(req) {
  const ref = req.body?.referrer || req.get('x-visitor-referrer') || '';
  try {
    const host = new URL(ref).hostname.replace(/^www\./, '');
    const own = new URL(env.CLIENT_URL).hostname;
    return host && host !== own ? host : 'direct';
  } catch {
    return 'direct';
  }
}

/** Server-side rendering of the public page calls this with the real visitor IP/UA forwarded in headers. */
function visitorOf(req) {
  const ip = req.get('x-visitor-ip') || req.ip;
  const ua = req.get('x-visitor-ua') || req.get('user-agent') || '';
  return visitorHash(ip, ua, today());
}

async function getPublic(req, res) {
  const slug = String(req.params.slug).toLowerCase();
  let cached = publicCache.get(slug);
  if (!cached) {
    const p = await findPublished(slug); // 404s are never cached
    cached = { body: JSON.stringify({ success: true, data: toPublic(p) }), id: p._id };
    publicCache.set(slug, cached.body, cached.id);
    res.set('X-Cache', 'MISS');
  } else {
    res.set('X-Cache', 'HIT');
  }
  if (req.query.track === '1') {
    const hash = visitorOf(req);
    const day = today();
    // A view counts once per visitor per day
    const exists = await Event.exists({ portfolioId: cached.id, type: 'VIEW', visitorHash: hash, day });
    if (!exists) await Event.create({ portfolioId: cached.id, type: 'VIEW', visitorHash: hash, day, referrer: referrerHost(req) });
  }
  res.status(200).type('application/json').send(cached.body);
}

async function resume(req, res) {
  const p = await findPublished(req.params.slug);
  const data = { ...toPublic(p), portfolioUrl: `${env.CLIENT_URL}/u/${p.slug}` };
  await Event.create({ portfolioId: p._id, type: 'RESUME_DOWNLOAD', visitorHash: visitorOf(req), day: today(), referrer: referrerHost(req) });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${p.slug}-resume.pdf"`);
  buildResume(data, res);
}

async function track(req, res) {
  const p = await findPublished(req.params.slug);
  const { type, projectId } = req.body;
  if (type === 'PROJECT_CLICK' && !p.projects.some((x) => String(x._id) === projectId)) throw ApiError.badRequest('Unknown project');
  const hash = visitorOf(req);
  const day = today();
  // A view is counted once per visitor per day (hash of IP + UA + date; raw IP never stored)
  if (type === 'VIEW' && (await Event.exists({ portfolioId: p._id, type: 'VIEW', visitorHash: hash, day }))) {
    return ok(res, { tracked: false, deduped: true });
  }
  await Event.create({ portfolioId: p._id, type, projectId: projectId || null, visitorHash: hash, day, referrer: referrerHost(req) });
  ok(res, { tracked: true }, 201);
}

async function sitemapList(req, res) {
  const items = await Portfolio.find({ status: 'PUBLISHED' }).select('slug updatedAt').sort('-updatedAt').limit(5000).lean();
  ok(res, items.map((x) => ({ slug: x.slug, updatedAt: x.updatedAt })));
}

async function showcase(req, res) {
  const items = await Portfolio.find({ status: 'PUBLISHED' }).sort('-publishedAt').limit(6);
  ok(res, items.map((p) => {
    const d = toPublic(p);
    return { slug: d.slug, name: d.name, headline: d.headline, avatarUrl: d.avatarUrl, templateId: d.templateId, accent: d.theme.accent, projects: d.featured.length, topLanguage: d.languages[0]?.name || '' };
  }));
}

async function templates(req, res) {
  ok(res, await Template.find({ isActive: true }).select('-__v').sort('key').lean());
}

module.exports = { getPublic, resume, track, sitemapList, showcase, templates };
