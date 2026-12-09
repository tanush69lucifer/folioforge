'use client';
import { track } from '@/lib/api';

/** Outbound link that records a PROJECT_CLICK / RESUME_DOWNLOAD event (no-op in editor preview). */
export default function TrackedLink({ slug, type = 'PROJECT_CLICK', projectId, href, children, className, style, ariaLabel, download }) {
  if (!href) return null;
  return (
    <a href={href} className={className} style={style} aria-label={ariaLabel} target={download ? undefined : '_blank'} rel="noopener noreferrer"
      onClick={() => slug && track(slug, type, projectId ? { projectId } : {})}>
      {children}
    </a>
  );
}
