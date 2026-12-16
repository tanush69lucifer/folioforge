/** Client mirror of server presenter.toPublic — builds PortfolioData from the editor draft for live preview. */
export function draftFromPortfolio(p) {
  return {
    name: p.name?.value || '',
    headline: p.headline?.value || '',
    bio: p.bio?.value || '',
    email: p.email || '',
    location: p.location || '',
    projects: [...p.projects].sort((a, b) => a.order - b.order).map((x) => ({
      _id: x._id, repoId: x.repoId, title: x.title, description: x.description?.value || '', tags: x.tags || [],
      liveUrl: x.liveUrl || '', repoUrl: x.repoUrl || '', visible: x.visible, featured: x.featured,
      aiSource: x.aiSource, missing: x.missing, lowConfidence: x.lowConfidence, stars: x.stars, language: x.language,
      isEdited: x.description?.isEdited,
    })),
    sections: (p.sections || []).map((s) => ({ type: s.type, title: s.title || '', items: s.items.map((i) => ({ ...i })) })),
    templateId: p.templateId,
    theme: { accent: p.theme?.accent || '#4F46E5', mode: p.theme?.mode || 'dark', fontPair: p.theme?.fontPair || 'modern' },
  };
}

export function payloadFromDraft(d) {
  return {
    name: d.name || 'Developer',
    headline: d.headline,
    bio: d.bio,
    email: d.email,
    location: d.location,
    templateId: d.templateId,
    theme: d.theme,
    sections: d.sections,
    projects: d.projects.map((x, i) => ({
      ...(x._id ? { _id: x._id } : {}), title: x.title || 'Untitled project', description: x.description, tags: x.tags,
      liveUrl: x.liveUrl, repoUrl: x.repoUrl, visible: x.visible, featured: x.featured, order: i,
    })),
  };
}

export function renderFromDraft(d, portfolio) {
  const profile = portfolio.github?.profile || {};
  const owner = String(portfolio.githubUsername || profile.login || '').toLowerCase();
  const showPrivate = !!(portfolio.privateStats?.enabled && portfolio.privateStats.login && portfolio.privateStats.login.toLowerCase() === owner);
  const total = Object.values(portfolio.github?.languages || {}).reduce((s, v) => s + v, 0) || 1;
  const vis = d.projects.filter((x) => x.visible && !x.missing);
  const shape = (x, i) => ({ id: x._id || `new-${i}`, title: x.title, description: x.description, tags: x.tags, liveUrl: x.liveUrl, repoUrl: x.repoUrl, language: x.language || '', stars: x.stars || 0, featured: x.featured });
  return {
    slug: portfolio.slug, name: d.name, headline: d.headline, bio: d.bio, email: d.email, location: d.location,
    avatarUrl: portfolio.avatarUrl || profile.avatarUrl || '', githubUsername: profile.login || portfolio.githubUsername,
    githubUrl: profile.htmlUrl || '', website: profile.blog ? (profile.blog.startsWith('http') ? profile.blog : `https://${profile.blog}`) : '',
    followers: profile.followers || 0, publicRepos: profile.publicRepos || 0,
    featured: vis.filter((x) => x.featured).map(shape), otherProjects: vis.filter((x) => !x.featured).map(shape),
    languages: Object.entries(portfolio.github?.languages || {}).map(([name, b]) => ({ name, pct: Math.round((b / total) * 1000) / 10 })),
    contributions: portfolio.github?.contributions || null,
    privateProjects: showPrivate
      ? (portfolio.privateRepos || []).map((r) => ({ id: `private-${r.repoId}`, title: r.name, description: r.description || '', language: r.language || '', stars: r.stars || 0 }))
      : [],
    privateStats: showPrivate ? { totalPrivate: portfolio.privateStats.totalPrivate || 0, contributions: portfolio.privateStats.contributions ?? null } : null,
    sections: d.sections, templateId: d.templateId, theme: d.theme,
  };
}
