'use client';
import { useEffect } from 'react';
import { track } from '@/lib/api';

/** The page HTML is cached (ISR) so views are recorded client-side; the server dedupes per visitor per day. */
export default function ViewTracker({ slug }) {
  useEffect(() => { track(slug, 'VIEW', { referrer: document.referrer || '' }); }, [slug]);
  return null;
}
