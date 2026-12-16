/**
 * Generation pipeline:
 *   FETCH_PROFILE -> FETCH_REPOS -> SCORE -> FETCH_READMES (top 12 only) -> CONTRIBUTIONS
 *   -> AI_DESCRIBE -> BUILD_PORTFOLIO
 * Cache: a non-expired Snapshot means ZERO GitHub calls (every step reports cached:true).
 * Sync (force=true): conditional requests with stored ETags; 304s reuse the previous data.
 */
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { Snapshot, Portfolio, Generation, User } = require('../models');
const { GitHubClient } = require('./github.service');
const score = require('./score.service');
const ai = require('./ai.service');
const { mergeProjects, mergeField } = require('./merge.service');
const { cleanText, safeUrl } = require('../utils/sanitize');
const { decrypt } = require('../utils/crypto');
const { createJob, emit } = require('../utils/jobs');

const ttlMs = () => env.SNAPSHOT_TTL_HOURS * 60 * 60 * 1000;

/** Run fn over items with limited concurrency. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Pick the right GitHub client: the creator's own OAuth token if present (spends their quota), else the app token. */
async function clientFor(userId) {
  if (userId) {
    const u = await User.findById(userId).select('+githubToken');
    if (u?.githubToken) {
      try {
        return new GitHubClient({ token: decrypt(u.githubToken), tokenType: 'USER' });
      } catch { /* fall through to app token */ }
    }
  }
  return new GitHubClient();
}

/**
 * Fetch (or reuse) the snapshot for a username.
 * @returns {Promise<{ snapshot, cacheHit: boolean }>}
 */
async function getSnapshot(username, client, { force = false, step = () => {} } = {}) {
  const uname = username.toLowerCase();
  const previous = await Snapshot.findOne({ githubUsername: uname }).sort({ fetchedAt: -1 });

  if (previous && !force && previous.expiresAt > new Date()) {
    step('FETCH_PROFILE', 'done', { ms: 0, cached: true });
    step('FETCH_REPOS', 'done', { ms: 0, cached: true, count: previous.repos.length });
    step('FETCH_READMES', 'done', { ms: 0, cached: true, count: previous.repos.filter((r) => r.readmeExcerpt).length });
    step('CONTRIBUTIONS', 'done', { ms: 0, cached: true });
    return { snapshot: previous, cacheHit: true };
  }

  const etags = previous?.etags || {};
  let t = Date.now();
  step('FETCH_PROFILE', 'running');
  const prof = await client.getProfile(uname, etags.profile);
  const profile = prof.notModified ? previous.profile : prof.data;
  step('FETCH_PROFILE', 'done', { ms: Date.now() - t, notModified: !!prof.notModified });

  t = Date.now();
  step('FETCH_REPOS', 'running');
  const login = profile.login || uname;
  const reposRes = await client.listRepos(login, etags.repos);
  const prevById = new Map((previous?.repos || []).map((r) => [r.id, r]));
  let repos = score.markProfileRepo(reposRes.notModified ? previous.repos.map((r) => (r.toObject ? r.toObject() : r)) : reposRes.data, login);
  step('FETCH_REPOS', 'done', { ms: Date.now() - t, count: repos.length, notModified: !!reposRes.notModified });

  // Score without READMEs, then fetch READMEs only for the top ~12 candidates.
  t = Date.now();
  const now = Date.now();
  const candidates = score.pickReadmeCandidates(repos, now);
  step('FETCH_READMES', 'running', { total: candidates.length });
  const readmes = {};
  const readmeEtags = {};
  await mapLimit(candidates, 4, async (c) => {
    const prev = prevById.get(c.id);
    const r = await client.getReadme(login, c.name, prev?.etag);
    if (r.notModified) {
      readmes[c.id] = prev.readmeExcerpt || null;
      readmeEtags[c.id] = prev.etag;
    } else {
      readmes[c.id] = r.data;
      readmeEtags[c.id] = r.etag;
    }
  });
  repos = repos.map((r) => ({
    ...r,
    readmeExcerpt: readmes[r.id] ?? (prevById.get(r.id)?.readmeExcerpt || ''),
    etag: readmeEtags[r.id] || prevById.get(r.id)?.etag || '',
  }));
  step('FETCH_READMES', 'done', { ms: Date.now() - t, count: candidates.length });

  t = Date.now();
  step('CONTRIBUTIONS', 'running');
  let contributions = previous?.contributions || null;
  try {
    contributions = (await client.getContributions(login)) || contributions;
  } catch { /* heatmap is P1 and optional */ }
  step('CONTRIBUTIONS', 'done', { ms: Date.now() - t, available: !!contributions });

  const snapshot = await Snapshot.create({
    githubUsername: uname,
    profile,
    repos,
    languages: score.aggregateLanguages(repos),
    contributions,
    etags: { profile: prof.etag || etags.profile, repos: reposRes.etag || etags.repos },
    fetchedAt: new Date(),
    expiresAt: new Date(Date.now() + ttlMs()),
  });
  if (previous) await Snapshot.deleteMany({ githubUsername: uname, _id: { $ne: snapshot._id } });
  return { snapshot, cacheHit: false };
}

/** Rank + AI. Returns ready-to-store project objects and copy. */
async function buildContent(snapshot, step = () => {}) {
  let t = Date.now();
  const repos = score.markProfileRepo(snapshot.repos.map((r) => (r.toObject ? r.toObject() : r)), snapshot.profile?.login);
  const { ranked, featured, excluded } = score.rankRepos(repos);
  step('SCORE', 'done', { ms: Date.now() - t, eligible: ranked.length, excluded: excluded.length, featured: featured.length });

  t = Date.now();
  step('AI_DESCRIBE', 'running', { done: 0, total: featured.length });
  const content = await ai.generateContent({ profile: snapshot.profile, projects: featured, languages: snapshot.languages });
  step('AI_DESCRIBE', 'done', { ms: Date.now() - t, done: featured.length, total: featured.length, provider: content.provider });

  const featuredIds = new Set(featured.map((f) => f.id));
  // Non-featured ranked repos get the offline writer (cheap) so "Other projects" still has descriptions.
  const projects = ranked.map((r, i) => {
    const c = content.projects[r.name] || ai.localDescribe(r);
    return {
      repoId: r.id,
      title: r.name,
      description: { value: c.description, isEdited: false },
      tags: c.tags,
      liveUrl: safeUrl(r.homepage),
      repoUrl: r.htmlUrl,
      language: r.language,
      stars: r.stars,
      visible: featuredIds.has(r.id) || i < 12,
      featured: featuredIds.has(r.id),
      order: i,
      score: r.score,
      aiSource: featuredIds.has(r.id) ? c.source || content.provider : 'local',
      lowConfidence: !!c.lowConfidence,
    };
  });
  return { projects, headline: content.headline, bio: content.bio, provider: content.provider, tokens: content.tokens, aiPending: content.aiPending };
}

/** Full unsaved pipeline used by /preview and as the core of generation. */
async function runPipeline(username, client, { force = false, step } = {}) {
  const { snapshot, cacheHit } = await getSnapshot(username, client, { force, step });
  const content = await buildContent(snapshot, step);
  return { snapshot, cacheHit, content };
}

function portfolioFieldsFrom(snapshot, content) {
  const p = snapshot.profile;
  return {
    githubUsername: snapshot.githubUsername,
    name: { value: cleanText(p.name || p.login, 80), isEdited: false },
    headline: { value: content.headline, isEdited: false },
    bio: { value: content.bio, isEdited: false },
    avatarUrl: p.avatarUrl,
    location: cleanText(p.location, 80),
    github: { profile: p, languages: snapshot.languages, contributions: snapshot.contributions },
    projects: content.projects,
    aiPending: content.aiPending,
    snapshotId: snapshot._id,
  };
}

/**
 * Starts a saved generation for a creator. Returns jobId immediately; progress is streamed over SSE.
 * Single job lock per user: a second request while GENERATING gets 409.
 */
async function startGeneration(user, username) {
  const uname = username.toLowerCase();
  let portfolio = await Portfolio.findOne({ ownerId: user._id });
  if (portfolio?.status === 'GENERATING') throw ApiError.conflict('GENERATION_IN_PROGRESS', 'A generation is already running');
  if (portfolio?.status === 'TAKEN_DOWN') throw ApiError.forbidden('This portfolio was taken down by an admin');

  if (!portfolio) portfolio = new Portfolio({ ownerId: user._id, status: 'DRAFT' });
  portfolio.status = 'GENERATING';
  portfolio.failureReason = undefined;
  await portfolio.save();

  const gen = await Generation.create({ userId: user._id, username: uname, kind: 'GENERATE', portfolioId: portfolio._id });
  const job = createJob(gen._id, user._id);
  runSavedJob({ job, gen, portfolio, user, uname }).catch((e) => console.error('[generation] unexpected', e));
  return { jobId: String(gen._id), portfolioId: String(portfolio._id) };
}

function stepRecorder(job, gen) {
  return (stepName, status, extra = {}) => {
    emit(job, 'step', { step: stepName, status, ...extra });
    if (status !== 'running') {
      gen.steps.push({ step: stepName, status, ms: extra.ms || 0, count: extra.count, error: extra.error });
    }
  };
}

async function runSavedJob({ job, gen, portfolio, user, uname }) {
  const client = await clientFor(user._id);
  const step = stepRecorder(job, gen);
  const started = Date.now();
  try {
    const { snapshot, cacheHit, content } = await runPipeline(uname, client, { step });
    let t = Date.now();
    step('BUILD_PORTFOLIO', 'running');
    const fields = portfolioFieldsFrom(snapshot, content);
    if (portfolio.githubUsername && portfolio.githubUsername !== uname) {
      // Different GitHub account: private repos belonged to the old one, never carry them over.
      portfolio.privateRepos = [];
      portfolio.privateStats = { enabled: false, login: '', totalPrivate: 0, contributions: null, connectedAt: null };
    }
    const isFirst = !portfolio.projects?.length;
    if (isFirst) {
      Object.assign(portfolio, fields);
    } else {
      // Re-generation keeps manual edits exactly like sync does.
      Object.assign(portfolio, {
        ...fields,
        name: mergeField(portfolio.name, fields.name.value),
        headline: mergeField(portfolio.headline, fields.headline.value),
        bio: mergeField(portfolio.bio, fields.bio.value),
        projects: mergeProjects(portfolio.projects.map((x) => x.toObject()), fields.projects),
      });
    }
    if (!portfolio.slug) portfolio.slug = await availableSlug(uname, portfolio._id);
    portfolio.status = portfolio.publishedAt && portfolio.status !== 'TAKEN_DOWN' ? 'PUBLISHED' : 'READY';
    portfolio.lastSyncedAt = new Date();
    await portfolio.save();
    if (!user.githubUsername) {
      await User.updateOne({ _id: user._id, githubUsername: { $exists: false } }, { githubUsername: uname }).catch(() => {});
    }
    step('BUILD_PORTFOLIO', 'done', { ms: Date.now() - t });

    Object.assign(gen, {
      status: 'DONE',
      githubCalls: client.calls,
      cacheHits: cacheHit ? 1 : 0,
      aiTokens: content.tokens,
      aiProvider: content.provider,
      finishedAt: new Date(),
    });
    await gen.save();
    emit(job, 'complete', {
      portfolioId: String(portfolio._id),
      slug: portfolio.slug,
      featured: content.projects.filter((p) => p.featured).length,
      githubCalls: client.calls,
      notModified: client.notModified,
      cacheHits: cacheHit ? 1 : 0,
      aiProvider: content.provider,
      aiPending: content.aiPending,
      totalMs: Date.now() - started,
    });
  } catch (err) {
    const code = err.code || 'GENERATION_FAILED';
    const message = err.status ? err.message : 'Generation failed unexpectedly';
    portfolio.status = portfolio.projects?.length ? (portfolio.publishedAt ? 'PUBLISHED' : 'READY') : 'FAILED';
    portfolio.failureReason = message;
    await portfolio.save().catch(() => {});
    Object.assign(gen, { status: 'FAILED', error: { code, message }, githubCalls: client.calls, finishedAt: new Date() });
    await gen.save().catch(() => {});
    emit(job, 'error', { code, message, details: err.details });
    if (!err.status) console.error('[generation]', err);
  }
}

async function availableSlug(base, selfId) {
  const { toSlug, suggestSlugs } = require('../utils/slug');
  const slug = toSlug(base);
  const taken = async (s) => !!(await Portfolio.exists({ slug: s, _id: { $ne: selfId } }));
  if (!(await taken(slug))) return slug;
  const [first] = await suggestSlugs(slug, taken);
  return first || `${slug.slice(0, 20)}-${Date.now().toString(36).slice(-6)}`;
}

/**
 * Sync: conditional re-fetch + merge that preserves isEdited fields.
 * Lock: atomic findOneAndUpdate on syncLock -> a concurrent click gets 409 SYNC_IN_PROGRESS.
 */
async function syncPortfolio(portfolioId, { bypassCooldown = false } = {}) {
  const cooldownMs = env.SYNC_COOLDOWN_MINUTES * 60 * 1000;
  const current = await Portfolio.findById(portfolioId);
  if (!current) throw ApiError.notFound('Portfolio not found');
  if (!current.githubUsername) throw ApiError.badRequest('Generate your portfolio before syncing');
  if (!bypassCooldown && current.lastSyncedAt && Date.now() - current.lastSyncedAt.getTime() < cooldownMs) {
    const waitMin = Math.ceil((cooldownMs - (Date.now() - current.lastSyncedAt.getTime())) / 60000);
    throw ApiError.tooMany('SYNC_COOLDOWN', `You can sync once every ${env.SYNC_COOLDOWN_MINUTES} minutes. Try again in ${waitMin} min.`, { retryInMinutes: waitMin });
  }
  const locked = await Portfolio.findOneAndUpdate({ _id: portfolioId, syncLock: { $ne: true } }, { syncLock: true }, { new: true });
  if (!locked) throw ApiError.conflict('SYNC_IN_PROGRESS', 'A sync is already running for this portfolio');

  const gen = await Generation.create({ userId: locked.ownerId, username: locked.githubUsername, kind: 'SYNC', portfolioId: locked._id });
  const client = await clientFor(locked.ownerId);
  const steps = [];
  const step = (s, status, extra = {}) => status !== 'running' && steps.push({ step: s, status, ms: extra.ms || 0, count: extra.count });
  try {
    const { snapshot, content } = await runPipeline(locked.githubUsername, client, { force: true, step });
    const before = new Set(locked.projects.filter((p) => p.repoId !== null).map((p) => p.repoId));
    const merged = mergeProjects(locked.projects.map((x) => x.toObject()), content.projects);
    const fields = portfolioFieldsFrom(snapshot, content);
    locked.set({
      name: mergeField(locked.name, fields.name.value),
      headline: mergeField(locked.headline, fields.headline.value),
      bio: mergeField(locked.bio, fields.bio.value),
      avatarUrl: fields.avatarUrl,
      github: fields.github,
      projects: merged,
      snapshotId: snapshot._id,
      aiPending: content.aiPending,
      lastSyncedAt: new Date(),
      syncLock: false,
    });
    await locked.save();
    const added = merged.filter((p) => p.repoId !== null && !before.has(p.repoId)).length;
    const missing = merged.filter((p) => p.missing).length;
    Object.assign(gen, { status: 'DONE', steps, githubCalls: client.calls, aiTokens: content.tokens, aiProvider: content.provider, finishedAt: new Date() });
    await gen.save();
    return { portfolio: locked, summary: { added, missing, githubCalls: client.calls, notModified: client.notModified } };
  } catch (err) {
    await Portfolio.updateOne({ _id: portfolioId }, { syncLock: false });
    Object.assign(gen, { status: 'FAILED', steps, error: { code: err.code || 'SYNC_FAILED', message: err.message }, githubCalls: client.calls, finishedAt: new Date() });
    await gen.save().catch(() => {});
    throw err;
  }
}

/** Preview for visitors: unsaved portfolio (snapshot is still cached to protect the rate limit). */
async function previewFor(username) {
  const client = new GitHubClient();
  const steps = [];
  const step = (s, status, extra = {}) => status !== 'running' && steps.push({ step: s, status, ...extra });
  const gen = await Generation.create({ username: username.toLowerCase(), kind: 'PREVIEW' });
  try {
    const { snapshot, cacheHit, content } = await runPipeline(username, client, { step });
    const fields = portfolioFieldsFrom(snapshot, content);
    Object.assign(gen, { status: 'DONE', steps, githubCalls: client.calls, cacheHits: cacheHit ? 1 : 0, aiTokens: content.tokens, aiProvider: content.provider, finishedAt: new Date() });
    await gen.save();
    return { fields, steps, stats: { githubCalls: client.calls, cacheHit, aiProvider: content.provider } };
  } catch (err) {
    Object.assign(gen, { status: 'FAILED', steps, error: { code: err.code, message: err.message }, githubCalls: client.calls, finishedAt: new Date() });
    await gen.save().catch(() => {});
    throw err;
  }
}

/** Re-run only the AI step for featured projects (banner "AI descriptions pending — retry"). Never touches edited fields. */
async function retryAI(portfolio) {
  const featured = portfolio.projects.filter((p) => p.featured && p.repoId !== null);
  const snap = portfolio.snapshotId ? await Snapshot.findById(portfolio.snapshotId) : null;
  const repoInfo = new Map((snap?.repos || []).map((r) => [r.id, r]));
  const content = await ai.generateContent({
    profile: portfolio.github?.profile || {},
    languages: portfolio.github?.languages || {},
    projects: featured.map((p) => ({ ...(repoInfo.get(p.repoId)?.toObject?.() || {}), name: p.title, language: p.language, stars: p.stars })),
  });
  for (const p of portfolio.projects) {
    const c = content.projects[p.title];
    if (!c || !p.featured) continue;
    if (!p.description.isEdited) p.description = { value: c.description, isEdited: false };
    if (!p.tagsEdited) p.tags = c.tags;
    p.aiSource = c.source;
  }
  portfolio.headline = mergeField(portfolio.headline, content.headline);
  portfolio.bio = mergeField(portfolio.bio, content.bio);
  portfolio.aiPending = content.aiPending;
  await portfolio.save();
  return { provider: content.provider, aiPending: content.aiPending };
}

module.exports = { getSnapshot, buildContent, runPipeline, startGeneration, syncPortfolio, previewFor, retryAI, portfolioFieldsFrom, availableSlug, mapLimit };
