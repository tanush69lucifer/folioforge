/** Consistent success envelope: { success: true, data, message? } */
const ok = (res, data, status = 200, message) =>
  res.status(status).json(message ? { success: true, data, message } : { success: true, data });

/** Paginated list envelope */
const paged = (res, items, { page, limit, total }) =>
  ok(res, { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });

/** Parse ?page&limit&sort&search safely */
const parseListQuery = (q, defaultSort = '-createdAt') => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 20));
  const sortRaw = typeof q.sort === 'string' && /^-?[a-zA-Z.]+$/.test(q.sort) ? q.sort : defaultSort;
  const sort = sortRaw.startsWith('-') ? { [sortRaw.slice(1)]: -1 } : { [sortRaw]: 1 };
  const search = typeof q.search === 'string' ? q.search.trim().slice(0, 60) : '';
  return { page, limit, skip: (page - 1) * limit, sort, search };
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { ok, paged, parseListQuery, escapeRegex };
