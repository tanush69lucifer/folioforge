/**
 * Tiny in-memory cache for PUBLIC portfolio responses (GET /public/portfolios/:slug).
 * - Holds the ready-to-send JSON for PUBLIC_CACHE_SECONDS (default 60).
 * - Cleared on ANY write to a Portfolio (save / update / delete hooks in the model),
 *   so an edit, publish, unpublish, sync, takedown or private-repo change shows instantly.
 * Responses are byte-for-byte the same as without the cache; only Atlas is skipped.
 */
const TTL_MS = Math.max(0, Number(process.env.PUBLIC_CACHE_SECONDS ?? 60)) * 1000;
const MAX_ENTRIES = 1000;
const store = new Map(); // slug -> { body, id, exp }
let hits = 0;
let misses = 0;

function get(slug) {
  if (!TTL_MS) return null;
  const e = store.get(slug);
  if (!e) { misses += 1; return null; }
  if (e.exp < Date.now()) { store.delete(slug); misses += 1; return null; }
  hits += 1;
  return e;
}

function set(slug, body, id) {
  if (!TTL_MS) return;
  if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value); // drop the oldest
  store.set(slug, { body, id, exp: Date.now() + TTL_MS });
}

function clear() { store.clear(); }
const stats = () => ({ size: store.size, hits, misses, ttlSeconds: TTL_MS / 1000 });

module.exports = { get, set, clear, stats };
