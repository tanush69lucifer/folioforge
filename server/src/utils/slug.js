const SLUG_RE = /^[a-z0-9-]{3,30}$/;

function toSlug(s) {
  let slug = String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
  if (slug.length < 3) slug = `${slug}-dev`.replace(/^-/, '').padEnd(3, '0');
  return slug;
}

/** Up to 3 free alternatives for a taken slug. */
async function suggestSlugs(base, isTaken) {
  const root = toSlug(base).slice(0, 24);
  const candidates = [`${root}-dev`, `${root}-io`, `${root}-${new Date().getFullYear()}`, `${root}-hq`, `${root}-1`, `${root}-2`, `${root}-folio`];
  const out = [];
  for (const c of candidates) {
    if (out.length === 3) break;
    if (SLUG_RE.test(c) && !(await isTaken(c))) out.push(c);
  }
  return out;
}

module.exports = { SLUG_RE, toSlug, suggestSlugs };
