import { API_INTERNAL } from './config';

/** Server-side fetch of a published portfolio. Cached by Next (ISR) for 60s, tagged per slug. Returns null on 404/offline. */
export async function getPublicPortfolio(slug) {
  try {
    const res = await fetch(`${API_INTERNAL}/public/portfolios/${encodeURIComponent(slug)}?track=0`, { next: { revalidate: 60, tags: [`portfolio:${slug}`] } });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data?.slug ? json.data : null;
  } catch {
    return null;
  }
}
