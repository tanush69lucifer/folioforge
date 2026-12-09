'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

/** GitHub OAuth lands here with #token=... (fragment never reaches servers or logs). */
export default function OAuthCallback() {
  const { login } = useAuth();
  const router = useRouter();
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    window.history.replaceState(null, '', '/auth/callback');
    if (!token) return router.replace('/login?error=oauth_token');
    login(token).then((u) => router.replace(u?.role === 'ADMIN' ? '/admin' : '/app/generate'));
  }, [login, router]);
  return <div className="auth-wrap"><div className="row"><span className="spinner" /> Signing you in with GitHub…</div></div>;
}
