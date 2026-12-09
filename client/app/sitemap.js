import { API_INTERNAL, SITE_URL } from '@/lib/config';

export const revalidate = 3600;

/** sitemap.xml of every published portfolio */
export default async function sitemap() {
  const base = [{ url: SITE_URL, changeFrequency: 'weekly', priority: 1 }];
  try {
    const res = await fetch(`${API_INTERNAL}/public/sitemap`, { next: { revalidate: 3600 } });
    const { data } = await res.json();
    return [...base, ...data.map((p) => ({ url: `${SITE_URL}/u/${p.slug}`, lastModified: p.updatedAt, changeFrequency: 'weekly', priority: 0.8 }))];
  } catch {
    return base;
  }
}
