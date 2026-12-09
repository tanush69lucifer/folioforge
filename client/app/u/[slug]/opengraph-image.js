import { ImageResponse } from 'next/og';
import { getPublicPortfolio } from '@/lib/server';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Developer portfolio card';

/** Auto-generated Open Graph card (rich previews on WhatsApp / LinkedIn / X). */
export default async function OG({ params }) {
  const { slug } = await params;
  const d = await getPublicPortfolio(slug);
  const accent = d?.theme?.accent || '#4F46E5';
  const langs = (d?.languages || []).filter((l) => l.name !== 'Other').slice(0, 4);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 64, background: `radial-gradient(circle at 0% 0%, ${accent}66, #0B0D12 55%)`, color: '#E6E8EE', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          {d?.avatarUrl
            ? <img src={d.avatarUrl} width={140} height={140} style={{ borderRadius: 70, border: `6px solid ${accent}` }} alt="" />
            : <div style={{ width: 140, height: 140, borderRadius: 70, background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 64, fontWeight: 800, color: '#fff' }}>{(d?.name || '?')[0]}</div>}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 68, fontWeight: 800, letterSpacing: -2 }}>{d?.name || 'Portfolio'}</div>
            <div style={{ fontSize: 30, color: '#9AA3B5', marginTop: 8, maxWidth: 860 }}>{(d?.headline || '').slice(0, 80)}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          {langs.map((l) => <div key={l.name} style={{ display: 'flex', padding: '10px 20px', borderRadius: 999, background: '#151922', border: '1px solid #262C3A', fontSize: 26 }}>{l.name}</div>)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, color: '#9AA3B5' }}>
          <span>{d ? `${d.featured.length} featured projects · ${d.publicRepos} repos` : ''}</span>
          <span style={{ color: '#A3E635' }}>FolioForge /u/{slug}</span>
        </div>
      </div>
    ),
    size
  );
}
