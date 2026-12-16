/** Shapes a Portfolio document into the PortfolioData every template renders (same props for all templates). */
const { safeUrl } = require('../utils/sanitize');

function languagesToList(languages = {}) {
  const total = Object.values(languages).reduce((s, v) => s + v, 0) || 1;
  return Object.entries(languages).map(([name, bytes]) => ({ name, bytes, pct: Math.round((bytes / total) * 1000) / 10 }));
}

/** Private repos are shown only when the approving GitHub account is the portfolio's own account. */
function privateAllowed(p) {
  const st = p.privateStats;
  const owner = String(p.githubUsername || p.github?.profile?.login || '').toLowerCase();
  return !!(st?.enabled && st.login && owner && st.login.toLowerCase() === owner);
}

function toPublic(p) {
  const profile = p.github?.profile || {};
  const showPrivate = privateAllowed(p);
  const projects = [...(p.projects || [])].sort((a, b) => a.order - b.order);
  const visible = projects.filter((x) => x.visible && !x.missing);
  const shape = (x) => ({
    id: String(x._id || x.repoId || x.title),
    title: x.title,
    description: x.description?.value || '',
    tags: x.tags || [],
    liveUrl: safeUrl(x.liveUrl),
    repoUrl: safeUrl(x.repoUrl),
    image: safeUrl(x.image),
    language: x.language || '',
    stars: x.stars || 0,
    featured: !!x.featured,
    custom: x.repoId === null || x.repoId === undefined,
  });
  return {
    id: String(p._id || ''),
    slug: p.slug || profile.login?.toLowerCase() || '',
    status: p.status,
    name: p.name?.value || profile.name || profile.login || '',
    headline: p.headline?.value || '',
    bio: p.bio?.value || '',
    avatarUrl: p.avatarUrl || profile.avatarUrl || '',
    location: p.location || profile.location || '',
    email: p.email || '',
    githubUsername: profile.login || p.githubUsername || '',
    githubUrl: profile.htmlUrl || (p.githubUsername ? `https://github.com/${p.githubUsername}` : ''),
    website: safeUrl(profile.blog),
    twitter: profile.twitter || '',
    followers: profile.followers || 0,
    publicRepos: profile.publicRepos || 0,
    featured: visible.filter((x) => x.featured).map(shape),
    otherProjects: visible.filter((x) => !x.featured).map(shape),
    languages: languagesToList(p.github?.languages),
    contributions: p.github?.contributions || null,
    // Opt-in private repos: names/metadata only, never a link (visitors could not open them anyway).
    privateProjects: showPrivate
      ? (p.privateRepos || []).map((r) => ({ id: `private-${r.repoId}`, title: r.name, description: r.description || '', language: r.language || '', stars: r.stars || 0, updatedAt: r.updatedAt || null }))
      : [],
    privateStats: showPrivate
      ? { totalPrivate: p.privateStats.totalPrivate || 0, contributions: p.privateStats.contributions ?? null }
      : null,
    sections: (p.sections || []).map((s) => ({ type: s.type, title: s.title, items: s.items })),
    templateId: p.templateId || 'minimal',
    theme: p.theme || { accent: '#4F46E5', mode: 'dark', fontPair: 'modern' },
    aiPending: !!p.aiPending,
    updatedAt: p.updatedAt,
  };
}

module.exports = { toPublic, languagesToList, privateAllowed };
