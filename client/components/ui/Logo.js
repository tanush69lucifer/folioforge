import Link from 'next/link';

export default function Logo({ href = '/' }) {
  return (
    <Link href={href} className="logo" aria-label="FolioForge home">
      <span className="logo-mark" aria-hidden="true">F</span>
      <span>FolioForge</span>
    </Link>
  );
}
