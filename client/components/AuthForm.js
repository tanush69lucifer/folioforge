'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Nav from '@/components/ui/Nav';
import { Field, PasswordInput } from '@/components/ui/Field';
import { api } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/ui/Toast';

const OAUTH_ERRORS = { oauth_state: 'GitHub sign-in expired, please try again.', oauth_token: 'GitHub did not return a token.', oauth_profile: 'Could not read your GitHub profile.' };

function validate(mode, f) {
  const e = {};
  if (mode === 'signup' && f.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email';
  if (mode === 'signup') {
    if (f.password.length < 8) e.password = 'At least 8 characters';
    else if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) e.password = 'Use letters and numbers';
  } else if (!f.password) e.password = 'Password is required';
  return e;
}

export default function AuthForm({ mode }) {
  const router = useRouter();
  const params = useSearchParams();
  const { login, user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(params.get('error') ? OAUTH_ERRORS[params.get('error')] || 'Sign-in failed' : '');
  const [busy, setBusy] = useState(false);
  const claim = params.get('claim');

  useEffect(() => {
    if (user) router.replace(user.role === 'ADMIN' ? '/admin' : params.get('next') || '/app');
  }, [user, router, params]);

  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  const submit = async (e) => {
    e.preventDefault();
    const v = validate(mode, f);
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    setServerError('');
    try {
      const body = mode === 'signup' ? f : { email: f.email, password: f.password };
      const { data } = await api(`/auth/${mode === 'signup' ? 'register' : 'login'}`, { method: 'POST', body, auth: false });
      await login(data.token);
      toast(mode === 'signup' ? 'Welcome to FolioForge!' : 'Welcome back!');
      if (data.user.role === 'ADMIN') router.push('/admin');
      else if (claim) router.push(`/app/generate?username=${encodeURIComponent(claim)}`);
      else router.push(params.get('next') || (mode === 'signup' ? '/app/generate' : '/app'));
    } catch (err) {
      if (err.details?.length) setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      setServerError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const demo = (email, password) => setF({ ...f, email, password });

  return (
    <>
      <Nav />
      <div className="auth-wrap">
        <div className="card auth-card">
          <h1 className="h2" style={{ fontSize: 26 }}>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{claim ? <>Claim the portfolio for <b className="mono">@{claim}</b>.</> : mode === 'signup' ? 'Your portfolio is 20 seconds away.' : 'Log in to edit, sync and publish.'}</p>
          <a className="btn btn-ghost" style={{ width: '100%', marginTop: 8 }} href={`${API_URL}/auth/github`}>
            <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
            Continue with GitHub
          </a>
          <div className="or">or with email</div>
          {serverError && <div className="alert alert-error" style={{ marginBottom: 14 }} role="alert">{serverError}</div>}
          <form onSubmit={submit} noValidate>
            {mode === 'signup' && (
              <Field label="Name" id="name" error={errors.name}><input id="name" className={`input ${errors.name ? 'invalid' : ''}`} value={f.name} onChange={set('name')} autoComplete="name" /></Field>
            )}
            <Field label="Email" id="email" error={errors.email}><input id="email" type="email" className={`input ${errors.email ? 'invalid' : ''}`} value={f.email} onChange={set('email')} autoComplete="email" /></Field>
            <Field label="Password" id="password" error={errors.password} hint={mode === 'signup' ? '8+ characters with letters and numbers' : undefined}>
              <PasswordInput id="password" value={f.password} onChange={set('password')} invalid={!!errors.password} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
            </Field>
            <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>{busy ? <><span className="spinner" /> Please wait…</> : mode === 'signup' ? 'Create account' : 'Log in'}</button>
          </form>
          <p className="muted" style={{ textAlign: 'center', fontSize: 14, marginBottom: 0 }}>
            {mode === 'signup' ? <>Already have an account? <Link href="/login" style={{ color: 'var(--lime)' }}>Log in</Link></> : <>New here? <Link href="/signup" style={{ color: 'var(--lime)' }}>Create an account</Link></>}
          </p>
          {mode === 'login' && (
            <div className="row wrap" style={{ marginTop: 14, justifyContent: 'center', gap: 6 }}>
              <span className="hint">Demo:</span>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => demo('aarav@demo.com', 'Creator@123')}>Creator</button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => demo('admin@demo.com', 'Admin@123')}>Admin</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
