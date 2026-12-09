/**
 * Everything that comes from GitHub or the AI is treated as untrusted text.
 * We strip all HTML tags and control characters; React then renders as text (no dangerouslySetInnerHTML).
 */
const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', middot: '·', bull: '•' };

/** Decode HTML entities (&nbsp; &amp; &#169; &#x1F600;) that READMEs and bios often contain. */
function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(code); } catch { return ''; }
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const stripTags = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '');

function cleanText(input, max = 2000) {
  if (input === null || input === undefined) return '';
  // strip -> decode -> strip again, so encoded tags (&lt;script&gt;) can never survive as markup
  return stripTags(decodeEntities(stripTags(String(input))))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Only allow http(s) URLs (blocks javascript: links from READMEs / homepage fields). */
function safeUrl(url) {
  if (!url) return '';
  let u = String(url).trim();
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const parsed = new URL(u);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString() : '';
  } catch {
    return '';
  }
}

module.exports = { cleanText, safeUrl, decodeEntities };
