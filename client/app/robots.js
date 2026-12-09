import { SITE_URL } from '@/lib/config';

export default function robots() {
  return { rules: [{ userAgent: '*', allow: ['/', '/u/'], disallow: ['/app', '/admin', '/preview'] }], sitemap: `${SITE_URL}/sitemap.xml` };
}
