const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const zlib = require('node:zlib');

const publicCache = require('../src/utils/publicCache');
const pub = require('../src/controllers/public.controller');
const { Portfolio } = require('../src/models');
const { createApp, compressFilter } = require('../src/app');

const doc = (o = {}) => ({ _id: 'p1', slug: 'aarav', status: 'PUBLISHED', name: { value: 'Aarav' }, github: { profile: { login: 'aarav' }, languages: {} }, projects: [], sections: [], ...o });
const res = () => { const r = { headers: {}, code: null, body: null }; r.set = (k, v) => { r.headers[k] = v; return r; }; r.status = (c) => { r.code = c; return r; }; r.type = () => r; r.send = (b) => { r.body = b; return r; }; return r; };

const orig = Portfolio.findOne;
test.beforeEach(() => publicCache.clear());
test.afterEach(() => { Portfolio.findOne = orig; });

test('second request is served from memory (no DB call), identical body', async () => {
  let calls = 0;
  Portfolio.findOne = async () => { calls += 1; return doc(); };
  const a = res(); await pub.getPublic({ params: { slug: 'aarav' }, query: {} }, a);
  const b = res(); await pub.getPublic({ params: { slug: 'Aarav' }, query: {} }, b);
  assert.equal(calls, 1);
  assert.equal(a.headers['X-Cache'], 'MISS');
  assert.equal(b.headers['X-Cache'], 'HIT');
  assert.equal(a.body, b.body);
  const parsed = JSON.parse(b.body);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.name, 'Aarav');
});

test('unpublished / unknown slug is a 404 and is never cached', async () => {
  let calls = 0;
  Portfolio.findOne = async () => { calls += 1; return null; };
  await assert.rejects(pub.getPublic({ params: { slug: 'ghost' }, query: {} }, res()), (e) => e.status === 404);
  await assert.rejects(pub.getPublic({ params: { slug: 'ghost' }, query: {} }, res()), (e) => e.status === 404);
  assert.equal(calls, 2);
});

test('any Portfolio write hook clears the cache (edit/publish show instantly)', async () => {
  Portfolio.findOne = async () => doc();
  await pub.getPublic({ params: { slug: 'aarav' }, query: {} }, res());
  assert.equal(publicCache.stats().size, 1);
  const hooks = Portfolio.schema.s.hooks._posts;
  const ours = (op) => (hooks.get(op) || []).filter((h) => String(h.fn).includes('publicCache'));
  for (const op of ['save', 'findOneAndUpdate', 'updateOne', 'updateMany', 'deleteOne']) {
    assert.equal(ours(op).length, 1, `post-${op} cache hook registered`);
  }
  ours('save')[0].fn();
  assert.equal(publicCache.stats().size, 0);
});

test('expired entries are refetched', async () => {
  let calls = 0;
  Portfolio.findOne = async () => { calls += 1; return doc(); };
  await pub.getPublic({ params: { slug: 'aarav' }, query: {} }, res());
  publicCache.set('aarav', '{"x":1}', 'p1');
  // force expiry
  const entry = publicCache.get('aarav'); entry.exp = 0;
  await pub.getPublic({ params: { slug: 'aarav' }, query: {} }, res());
  assert.equal(calls, 2);
});

test('gzip is on for big JSON, off for the SSE progress stream', async () => {
  const app = createApp();
  const server = http.createServer(app).listen(0);
  const port = server.address().port;
  try {
    const got = await new Promise((resolve, reject) => {
      http.get({ port, path: '/api/openapi.json', headers: { 'Accept-Encoding': 'gzip' } }, (r) => {
        const chunks = []; r.on('data', (c) => chunks.push(c)); r.on('end', () => resolve({ enc: r.headers['content-encoding'], buf: Buffer.concat(chunks) }));
      }).on('error', reject);
    });
    assert.equal(got.enc, 'gzip');
    const raw = JSON.parse(zlib.gunzipSync(got.buf).toString());
    assert.equal(raw.openapi, '3.0.3');
  } finally {
    server.close();
  }
  assert.equal(compressFilter({ path: '/api/v1/generations/abc/stream', headers: {} }, {}), false);
});
