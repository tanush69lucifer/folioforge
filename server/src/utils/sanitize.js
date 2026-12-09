/**
 * Everything that comes from GitHub or the AI is treated as untrusted text.
 * We strip all HTML tags and control characters; React then renders as text (no dangerouslySetInnerHTML).
 */
function cleanText(input, max = 2000) {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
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

module.exports = { cleanText, safeUrl };
