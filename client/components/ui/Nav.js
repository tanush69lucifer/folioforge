'use client';
import Link from 'next/link';
import Logo from './Logo';
import { useAuth } from '@/lib/auth';

export default function Nav() {
  const { user, loading } = useAuth() || {};
  return (
    <header className="nav">
      <div className="container nav-inner">
        <Logo />
        <nav className="nav-links" aria-label="Main">
          <a href="/#how" className="btn btn-ghost btn-sm hide-sm" style={{ border: 0 }}>How it works</a>
          <a href="/#templates" className="btn btn-ghost btn-sm hide-sm" style={{ border: 0 }}>Templates</a>
          {!loading && !user && (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
              <Link href="/signup" className="btn btn-primary btn-sm">Get started</Link>
            </>
          )}
          {!loading && user && (
            <Link href={user.role === 'ADMIN' ? '/admin' : '/app'} className="btn btn-primary btn-sm">{user.role === 'ADMIN' ? 'Admin' : 'Dashboard'}</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
