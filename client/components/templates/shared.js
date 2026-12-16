import { API_URL } from '@/lib/config';
import { initials } from '@/lib/format';

/** Readable text colour on top of an accent background (WCAG contrast). */
export function onAccent(hex = '#4F46E5') {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.4 ? '#0B0D12' : '#FFFFFF';
}

export const themeStyle = (theme = {}) => ({ '--accent': theme.accent || '#4F46E5', '--on-accent': onAccent(theme.accent || '#4F46E5') });
export const themeClass = (tpl, theme = {}) => `tpl tpl-${tpl} mode-${theme.mode || 'dark'} font-${theme.fontPair || 'modern'}`;
export const resumeUrl = (slug) => (slug ? `${API_URL}/public/portfolios/${slug}/resume.pdf` : null);

export function Avatar({ src, name, size = 96, className = '' }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${name} avatar`} width={size} height={size} className={`avatar ${className}`} style={{ width: size, height: size }} />;
  }
  return <div className={`avatar avatar-fallback ${className}`} style={{ width: size, height: size, fontSize: size / 2.6 }} aria-label={`${name} avatar`}>{initials(name)}</div>;
}

export const sectionOf = (data, type) => data.sections?.find((s) => s.type === type && s.items?.length);
export const Footer = ({ data } = {}) => <p className="tpl-footnote">{data?.privateProjects?.length ? 'Generated from GitHub data the owner chose to share' : 'Generated from public GitHub data'} · Built with FolioForge</p>;
