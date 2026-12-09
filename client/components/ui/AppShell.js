'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import Logo from './Logo';
import { useAuth } from '@/lib/auth';
import { IconBolt, IconChart, IconEdit, IconExternal, IconGrid, IconHome, IconOut, IconShield } from './Icons';

const CREATOR_LINKS = [
  { href: '/app', label: 'Dashboard', Icon: IconHome },
  { href: '/app/generate', label: 'Generate', Icon: IconBolt },
  { href: '/app/editor', label: 'Editor', Icon: IconEdit },
  { href: '/app/templates', label: 'Templates', Icon: IconGrid },
  { href: '/app/analytics', label: 'Analytics', Icon: IconChart },
];
const ADMIN_LINKS = [{ href: '/admin', label: 'Admin', Icon: IconShield }];

/** Protected layout: redirects to /login if signed out, and enforces role (server also enforces on every API). */
export default function AppShell({ role, children, bare = false }) {
  const { user, portfolio, loading, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (role && user.role !== role) router.replace(user.role === 'ADMIN' ? '/admin' : '/app');
  }, [user, loading, role, router, path]);

  if (loading || !user || (role && user.role !== role)) {
    return (
      <div style={{ padding: 40 }} aria-busy="true">
        <div className="skeleton" style={{ height: 28, width: 220, marginBottom: 20 }} />
        <div className="skeleton" style={{ height: 140, marginBottom: 14 }} />
        <div className="skeleton" style={{ height: 240 }} />
      </div>
    );
  }
  const links = user.role === 'ADMIN' ? ADMIN_LINKS : CREATOR_LINKS;
  const nav = links.map(({ href, label, Icon }) => (
    <Link key={href} href={href} className={`side-link ${path === href ? 'active' : ''}`} aria-current={path === href ? 'page' : undefined}>
      <Icon /> {label}
    </Link>
  ));
  return (
    <div className="shell" style={bare ? { gridTemplateColumns: '64px 1fr' } : undefined}>
      <aside className="sidebar" style={bare ? { padding: '18px 8px', alignItems: 'center' } : undefined}>
        {bare ? <Link href="/app" className="logo-mark" aria-label="Back to dashboard">F</Link> : <div style={{ padding: '4px 8px 18px' }}><Logo href={user.role === 'ADMIN' ? '/admin' : '/app'} /></div>}
        {bare
          ? links.map(({ href, label, Icon }) => <Link key={href} href={href} title={label} className={`side-link ${path === href ? 'active' : ''}`}><Icon /></Link>)
          : nav}
        <div style={{ marginTop: 'auto' }}>
          {!bare && portfolio?.status === 'PUBLISHED' && (
            <a className="side-link" href={`/u/${portfolio.slug}`} target="_blank" rel="noreferrer"><IconExternal /> View live</a>
          )}
          {!bare && (
            <div style={{ padding: '10px 12px', fontSize: 13 }}>
              <div style={{ fontWeight: 600 }}>{user.name}</div>
              <div className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div>
            </div>
          )}
          <button className="side-link" style={{ background: 'none', border: 0, width: '100%', cursor: 'pointer' }} onClick={logout} title="Log out">
            <IconOut /> {!bare && 'Log out'}
          </button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <nav className="mobile-top" aria-label="App">{nav}<button className="side-link" style={{ background: 'none', border: 0 }} onClick={logout}><IconOut /></button></nav>
        {bare ? children : <main className="main">{children}</main>}
      </div>
    </div>
  );
}
