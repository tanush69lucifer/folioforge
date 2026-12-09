/**
 * Project score (0..100) — pure functions, no I/O. Documented in README.
 *   excluded if fork || archived || size === 0
 *   score = 30 * log10(stars + 1) / log10(101)   // 0..30, saturates at 100 stars
 *         + 25 * recency(pushedAt)              // 1.0 if < 30 days, linear to 0 at 2 years
 *         + 20 * readmeQuality                  // 0..1: length, headings, images, setup section
 *         + 15 * (homepage ? 1 : 0)
 *         + 10 * (topics.length > 0 ? 1 : 0)
 *   featured = top 6 by score (ties -> most recent pushedAt)
 */
const DAY = 24 * 60 * 60 * 1000;
const FEATURED_COUNT = 6;
const README_CANDIDATES = 12;

const isExcluded = (repo) => !!(repo.isFork || repo.archived || !repo.size || repo.isProfileReadme);

/** The special <login>/<login> repo is a profile README, not a project — mark it so it is never ranked. */
function markProfileRepo(repos, login) {
  const l = String(login || '').toLowerCase();
  return repos.map((r) => (String(r.name).toLowerCase() === l ? { ...r, isProfileReadme: true } : r));
}

function starScore(stars) {
  return Math.min(1, Math.log10((stars || 0) + 1) / Math.log10(101));
}

function recency(pushedAt, now = Date.now()) {
  if (!pushedAt) return 0;
  const days = (now - new Date(pushedAt).getTime()) / DAY;
  if (days <= 30) return 1;
  if (days >= 730) return 0;
  return 1 - (days - 30) / (730 - 30);
}

/** 0..1 = 0.4 * length(≤1500 chars) + 0.2 headings(≥2) + 0.2 images + 0.2 setup/usage section */
function readmeQuality(text) {
  if (!text) return 0;
  const len = Math.min(1, text.length / 1500) * 0.4;
  const headings = (text.match(/^#{1,6}\s+\S/gm) || []).length >= 2 ? 0.2 : 0;
  const images = /!\[[^\]]*\]\(|!\[img\]/.test(text) ? 0.2 : 0;
  const setup = /^#{1,6}\s*(install|installation|setup|getting started|usage|quick ?start|run)/im.test(text) ? 0.2 : 0;
  return Math.round((len + headings + images + setup) * 100) / 100;
}

function scoreRepo(repo, readme = null, now = Date.now()) {
  if (isExcluded(repo)) return null;
  const s =
    30 * starScore(repo.stars) +
    25 * recency(repo.pushedAt, now) +
    20 * readmeQuality(readme) +
    15 * (repo.homepage ? 1 : 0) +
    10 * ((repo.topics || []).length > 0 ? 1 : 0);
  return Math.round(s);
}

const byScoreThenRecent = (a, b) =>
  b.score - a.score || new Date(b.pushedAt || 0).getTime() - new Date(a.pushedAt || 0).getTime();

/** Pre-score without README to pick the ~12 candidates whose READMEs are worth fetching. */
function pickReadmeCandidates(repos, now = Date.now(), n = README_CANDIDATES) {
  return repos
    .map((r) => ({ ...r, score: scoreRepo(r, null, now) }))
    .filter((r) => r.score !== null)
    .sort(byScoreThenRecent)
    .slice(0, n);
}

/** Final ranking with README quality. Returns { ranked (all eligible, sorted), featured (top 6), excluded } */
function rankRepos(repos, readmes = {}, now = Date.now()) {
  const ranked = [];
  const excluded = [];
  for (const r of repos) {
    const score = scoreRepo(r, readmes[r.id] || r.readmeExcerpt || null, now);
    if (score === null) excluded.push(r);
    else ranked.push({ ...r, score });
  }
  ranked.sort(byScoreThenRecent);
  return { ranked, featured: ranked.slice(0, FEATURED_COUNT), excluded };
}

/** Language stats: sum of bytes across non-fork repos (repo size KB × 1024 attributed to its primary language). Top 6 + "Other". */
function aggregateLanguages(repos) {
  const totals = {};
  for (const r of repos) {
    if (r.isFork || !r.language) continue;
    totals[r.language] = (totals[r.language] || 0) + Math.max(1, r.size || 1) * 1024;
  }
  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const top = Object.fromEntries(sorted.slice(0, 6));
  const other = sorted.slice(6).reduce((s, [, v]) => s + v, 0);
  if (other > 0) top.Other = other;
  return top;
}

module.exports = {
  FEATURED_COUNT,
  README_CANDIDATES,
  isExcluded,
  markProfileRepo,
  starScore,
  recency,
  readmeQuality,
  scoreRepo,
  pickReadmeCandidates,
  rankRepos,
  aggregateLanguages,
};
