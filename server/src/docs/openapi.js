/** OpenAPI 3 spec served at /api/docs (Swagger UI). Kept compact: every endpoint, auth and body shapes. */
const bearer = [{ bearerAuth: [] }];
const json = (schema) => ({ content: { 'application/json': { schema } } });
const obj = (props, required = []) => ({ type: 'object', properties: props, required });
const str = { type: 'string' };
const ok = { 200: { description: 'OK' } };

const ep = (tag, summary, { auth = false, body, params = [], query = [], responses = ok } = {}) => ({
  tags: [tag],
  summary,
  ...(auth ? { security: bearer } : {}),
  parameters: [
    ...params.map((name) => ({ name, in: 'path', required: true, schema: str })),
    ...query.map((name) => ({ name, in: 'query', required: false, schema: str })),
  ],
  ...(body ? { requestBody: { required: true, ...json(body) } } : {}),
  responses,
});

const portfolioPatch = obj({
  name: str, headline: str, bio: str, email: str, location: str, templateId: { type: 'string', enum: ['minimal', 'bento', 'terminal'] },
  theme: obj({ accent: { type: 'string', example: '#4F46E5' }, mode: { type: 'string', enum: ['light', 'dark'] }, fontPair: { type: 'string', enum: ['modern', 'classic', 'mono'] } }),
  projects: { type: 'array', items: obj({ _id: str, title: str, description: str, tags: { type: 'array', items: str }, liveUrl: str, repoUrl: str, visible: { type: 'boolean' }, featured: { type: 'boolean' }, order: { type: 'integer' } }) },
  sections: { type: 'array', items: obj({ type: { type: 'string', enum: ['EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT', 'SKILLS', 'LINKS'] }, title: str, items: { type: 'array', items: obj({ title: str, subtitle: str, period: str, description: str, url: str }) } }) },
});
const list = ['page', 'limit', 'sort', 'search'];

module.exports = {
  openapi: '3.0.3',
  info: { title: 'FolioForge API — PS-01 GitHub → Portfolio Generator', version: '1.0.0', description: 'All responses: { success, data } or { success:false, error:{ code, message, details } }. Login as admin@demo.com / Admin@123 or aarav@demo.com / Creator@123, copy the token and click Authorize.' },
  servers: [{ url: '/api/v1' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths: {
    '/health': { get: ep('System', 'Health check') },
    '/auth/register': { post: ep('Auth', 'Register (creator)', { body: obj({ name: str, email: str, password: str }, ['name', 'email', 'password']), responses: { 201: { description: 'Created' }, 409: { description: 'Email taken' } } }) },
    '/auth/login': { post: ep('Auth', 'Login', { body: obj({ email: { type: 'string', example: 'aarav@demo.com' }, password: { type: 'string', example: 'Creator@123' } }, ['email', 'password']) }) },
    '/auth/me': { get: ep('Auth', 'Current user', { auth: true }) },
    '/auth/github': { get: ep('Auth', 'Start GitHub OAuth (redirect, state param)') },
    '/auth/github/callback': { get: ep('Auth', 'OAuth callback → JWT', { query: ['code', 'state'] }) },
    '/private/status': { get: ep('Private repos', 'Is private mode configured + what is saved', { auth: true }) },
    '/private/start': { post: ep('Private repos', 'Start GitHub approval → { url } (read-only GitHub App)', { auth: true, responses: { 200: { description: 'OK' }, 501: { description: 'Not configured' } } }) },
    '/private/callback': { get: ep('Private repos', 'GitHub redirect: reads metadata, REVOKES the token, redirects to the app', { query: ['code', 'state', 'setup_action'] }) },
    '/private/pending': { get: ep('Private repos', 'Checklist data waiting for selection (15 min)', { auth: true, responses: { 200: { description: 'OK' }, 404: { description: 'Nothing pending' } } }) },
    '/private/select': { post: ep('Private repos', 'Save only the ticked private repos', { auth: true, body: obj({ repoIds: { type: 'array', items: { type: 'integer' } }, showStats: { type: 'boolean' } }, ['repoIds']), responses: { 200: { description: 'Saved' }, 409: { description: 'Review expired' } } }) },
    '/private/device': { post: ep('Private repos', 'Scan-to-connect: start GitHub Device Flow → { id, userCode, verificationUri }', { auth: true, body: obj({ username: { type: 'string', example: 'tanush69lucifer' } }, ['username']), responses: { 201: { description: 'Started' }, 400: { description: 'Portfolio is for another username' } } }) },
    '/private/device/{id}': {
      get: ep('Private repos', 'Poll: waiting | needs_install | done | wrong_account | denied | expired | error', { auth: true, params: ['id'] }),
      delete: ep('Private repos', 'Cancel the QR session (revokes any token)', { auth: true, params: ['id'] }),
    },
    '/private/repos/{repoId}': { delete: ep('Private repos', 'Hide one private repo', { auth: true, params: ['repoId'] }) },
    '/private': { delete: ep('Private repos', 'Remove all stored private data', { auth: true }) },
    '/generations': { post: ep('Generation', 'Start generation → jobId', { auth: true, body: obj({ username: { type: 'string', example: 'torvalds' } }, ['username']), responses: { 202: { description: 'Started' }, 409: { description: 'Already generating' } } }) },
    '/generations/{jobId}/stream': { get: ep('Generation', 'SSE progress stream (event: step | complete | error)', { auth: true, params: ['jobId'] }) },
    '/generations/{jobId}': { get: ep('Generation', 'Generation record', { auth: true, params: ['jobId'] }) },
    '/preview': { post: ep('Generation', 'Unsaved preview for any username (3/hour/IP)', { body: obj({ username: { type: 'string', example: 'torvalds' } }, ['username']), responses: { 200: { description: 'OK' }, 404: { description: 'GitHub user not found (+suggestions)' }, 429: { description: 'Preview limit' } } }) },
    '/portfolios/me': {
      get: ep('Portfolio', 'My portfolio (editable layer + render data)', { auth: true }),
      patch: ep('Portfolio', 'Update bio, projects order/visibility, sections, theme, template', { auth: true, body: portfolioPatch }),
    },
    '/portfolios/me/sync': { post: ep('Portfolio', 'Re-fetch & merge (429 if < 10 min, 409 if running)', { auth: true }) },
    '/portfolios/me/publish': { post: ep('Portfolio', 'Publish (409 + suggestions if slug taken)', { auth: true, body: obj({ slug: { type: 'string', example: 'my-name' } }) }) },
    '/portfolios/me/unpublish': { post: ep('Portfolio', 'Unpublish', { auth: true }) },
    '/portfolios/me/ai/retry': { post: ep('Portfolio', 'Retry AI descriptions (keeps edits)', { auth: true }) },
    '/portfolios/me/analytics': { get: ep('Portfolio', 'Views/day, downloads, top projects, referrers', { auth: true }) },
    '/portfolios/slug-check': { get: ep('Portfolio', 'Slug availability', { auth: true, query: ['slug'] }) },
    '/portfolios/{id}': {
      get: ep('Portfolio', 'Get by id (owner/admin)', { auth: true, params: ['id'] }),
      patch: ep('Portfolio', 'Update by id — 403 if not owner', { auth: true, params: ['id'], body: portfolioPatch }),
    },
    '/public/portfolios': { get: ep('Public', 'Showcase of recently published portfolios') },
    '/public/sitemap': { get: ep('Public', 'Published slugs for sitemap.xml') },
    '/public/portfolios/{slug}': { get: ep('Public', 'Render data (counts a deduped view). 404 if unpublished', { params: ['slug'] }) },
    '/public/portfolios/{slug}/resume.pdf': { get: ep('Public', 'One-page resume PDF', { params: ['slug'], query: ['download'] }) },
    '/public/portfolios/{slug}/events': { post: ep('Public', 'Track click/download', { params: ['slug'], body: obj({ type: { type: 'string', enum: ['VIEW', 'RESUME_DOWNLOAD', 'PROJECT_CLICK'] }, projectId: str, referrer: str }, ['type']) }) },
    '/templates': { get: ep('Public', 'Template list') },
    '/admin/stats': { get: ep('Admin', 'Platform KPIs', { auth: true }) },
    '/admin/quota': { get: ep('Admin', 'GitHub quota series (24h)', { auth: true }) },
    '/admin/generations': { get: ep('Admin', 'Generation log', { auth: true, query: [...list, 'status'] }) },
    '/admin/users': { get: ep('Admin', 'Users', { auth: true, query: list }) },
    '/admin/users/{id}': { patch: ep('Admin', 'Enable/disable user', { auth: true, params: ['id'], body: obj({ isActive: { type: 'boolean' } }, ['isActive']) }) },
    '/admin/portfolios': { get: ep('Admin', 'Portfolios', { auth: true, query: [...list, 'status'] }) },
    '/admin/portfolios/{id}': { patch: ep('Admin', 'Take down / restore (reason required)', { auth: true, params: ['id'], body: obj({ action: { type: 'string', enum: ['TAKE_DOWN', 'RESTORE'] }, reason: str }, ['action']) }) },
    '/admin/portfolios/{id}/sync': { post: ep('Admin', 'Force sync any portfolio', { auth: true, params: ['id'] }) },
    '/admin/templates': { get: ep('Admin', 'All templates', { auth: true }) },
    '/admin/templates/{key}': { patch: ep('Admin', 'Enable/disable template', { auth: true, params: ['key'], body: obj({ isActive: { type: 'boolean' } }, ['isActive']) }) },
  },
};
