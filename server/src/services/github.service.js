/**
 * GitHub service — THE ONLY DOOR to GitHub.
 * Every request goes through `GitHubClient.request()` which:
 *   1. sends If-None-Match with a stored ETag (304 responses do not count against the rate limit),
 *   2. counts calls per job (shown in the generation log + admin dashboard),
 *   3. records x-ratelimit-remaining / reset into ApiQuota,
 *   4. converts 404 / 403-rate-limit into typed ApiErrors.
 */
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ApiQuota } = require('../models');

const README_MAX = 6000;
const MAX_REPOS = 300; // cap scoring to the 300 most recently pushed repos
let lastQuota = null; // in-memory latest sample, for fast admin display

class GitHubClient {
  /** @param {{ token?: string, tokenType?: 'APP'|'USER'|'NONE' }} opts */
  constructor({ token, tokenType } = {}) {
    this.token = token || env.GITHUB_APP_TOKEN || '';
    this.tokenType = token ? tokenType || 'USER' : env.GITHUB_APP_TOKEN ? 'APP' : 'NONE';
    this.calls = 0; // real requests that hit GitHub
    this.notModified = 0; // 304s (free)
  }

  async request(path, { etag, method = 'GET', body, allow404 = false } = {}) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'FolioForge-Portfolio-Generator',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (etag) headers['If-None-Match'] = etag;
    if (body) headers['Content-Type'] = 'application/json';

    let res;
    try {
      res = await fetch(`${env.GITHUB_API_BASE}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
      });
    } catch (e) {
      throw new ApiError(503, 'GITHUB_UNAVAILABLE', 'GitHub is not reachable right now. Please retry in a moment.');
    }
    this.calls += 1;
    this.recordQuota(res.headers);

    if (res.status === 304) {
      this.notModified += 1;
      return { notModified: true, etag, data: null };
    }
    if (res.status === 404) {
      if (allow404) return { notFound: true, data: null };
      throw ApiError.notFound('GitHub resource not found', 'GITHUB_NOT_FOUND');
    }
    if (res.status === 403 || res.status === 429) {
      const remaining = Number(res.headers.get('x-ratelimit-remaining'));
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      if (remaining === 0 || res.status === 429) {
        const mins = Math.max(1, Math.ceil((reset - Date.now()) / 60000));
        throw new ApiError(429, 'GITHUB_RATE_LIMITED', `GitHub rate limit reached. Try again in ${mins} min.`, {
          resetAt: new Date(reset).toISOString(),
          retryInMinutes: mins,
        });
      }
      throw new ApiError(502, 'GITHUB_FORBIDDEN', 'GitHub refused the request.');
    }
    if (!res.ok) throw new ApiError(502, 'GITHUB_ERROR', `GitHub responded with ${res.status}`);
    const data = await res.json();
    return { data, etag: res.headers.get('etag') || null, notModified: false, link: res.headers.get('link') };
  }

  recordQuota(headers) {
    const remaining = headers.get('x-ratelimit-remaining');
    if (remaining === null) return;
    lastQuota = {
      tokenType: this.tokenType,
      remaining: Number(remaining),
      limit: Number(headers.get('x-ratelimit-limit')),
      resetAt: new Date(Number(headers.get('x-ratelimit-reset')) * 1000),
      sampledAt: new Date(),
    };
    ApiQuota.create(lastQuota).catch(() => {}); // fire-and-forget, never blocks a request
  }

  /** Profile. On 404 returns suggestions from user search ("Did you mean…"). */
  async getProfile(username, etag) {
    const r = await this.request(`/users/${encodeURIComponent(username)}`, { etag, allow404: true });
    if (r.notFound) {
      let suggestions = [];
      try {
        const s = await this.request(`/search/users?q=${encodeURIComponent(`${username} in:login`)}&per_page=3`);
        suggestions = (s.data?.items || []).map((u) => u.login);
      } catch { /* suggestions are best-effort */ }
      throw new ApiError(404, 'GITHUB_USER_NOT_FOUND', `No GitHub user '${username}'`, { suggestions });
    }
    if (r.notModified) return r;
    const u = r.data;
    return {
      etag: r.etag,
      notModified: false,
      data: {
        login: u.login,
        name: u.name || u.login,
        bio: u.bio || '',
        avatarUrl: u.avatar_url,
        location: u.location || '',
        blog: u.blog || '',
        company: u.company || '',
        twitter: u.twitter_username || '',
        htmlUrl: u.html_url,
        followers: u.followers || 0,
        publicRepos: u.public_repos || 0,
      },
    };
  }

  /** All public owner repos, 100/page, most recently pushed first, capped at 300. */
  async listRepos(username, firstPageEtag) {
    const all = [];
    let etag = null;
    for (let page = 1; page <= Math.ceil(MAX_REPOS / 100); page += 1) {
      const r = await this.request(
        `/users/${encodeURIComponent(username)}/repos?per_page=100&page=${page}&type=owner&sort=pushed`,
        { etag: page === 1 ? firstPageEtag : undefined }
      );
      if (page === 1) {
        if (r.notModified) return { notModified: true, etag: firstPageEtag, data: null };
        etag = r.etag;
      }
      all.push(...r.data.map(mapRepo));
      if (r.data.length < 100) break;
    }
    return { notModified: false, etag, data: all.slice(0, MAX_REPOS) };
  }

  /** Decoded README, cleaned + trimmed to 6000 chars. Returns { data: string|null, etag, notModified }. */
  async getReadme(owner, repo, etag) {
    const r = await this.request(`/repos/${owner}/${repo}/readme`, { etag, allow404: true });
    if (r.notFound) return { data: null, etag: null, notModified: false };
    if (r.notModified) return r;
    const raw = Buffer.from(r.data.content || '', r.data.encoding || 'base64').toString('utf8');
    return { data: cleanReadme(raw).slice(0, README_MAX), etag: r.etag, notModified: false };
  }

  /** Last-year contribution calendar via GraphQL (token required). */
  async getContributions(username) {
    if (!this.token) return null;
    const query = `query($login:String!){ user(login:$login){ contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } } } }`;
    const r = await this.request('/graphql', { method: 'POST', body: { query, variables: { login: username } } });
    const cal = r.data?.data?.user?.contributionsCollection?.contributionCalendar;
    if (!cal) return null;
    return {
      total: cal.totalContributions,
      weeks: cal.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
    };
  }
}

function mapRepo(r) {
  return {
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    description: r.description || '',
    homepage: r.homepage || '',
    htmlUrl: r.html_url,
    stars: r.stargazers_count || 0,
    forks: r.forks_count || 0,
    language: r.language || '',
    topics: r.topics || [],
    isFork: !!r.fork,
    archived: !!r.archived,
    size: r.size || 0,
    pushedAt: r.pushed_at ? new Date(r.pushed_at) : null,
  };
}

/** Strip badges, HTML, images-in-links and code fences noise before AI sees it. Headings/markers kept for quality scoring. */
function cleanReadme(md) {
  return String(md)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '') // linked badges
    .replace(/!\[[^\]]*\]\((https?:\/\/)?(img\.shields\.io|badge|travis|circleci|codecov)[^)]*\)/gi, '') // badges
    .replace(/<img[^>]*>/gi, '![img]')
    .replace(/<[^>]+>/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const getLastQuota = () => lastQuota;

module.exports = { GitHubClient, cleanReadme, getLastQuota, README_MAX, MAX_REPOS };
