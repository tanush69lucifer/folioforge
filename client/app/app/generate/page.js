'use client';
import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, streamSSE } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { STEP_LABELS } from '@/lib/format';
import PrivateQR from '@/components/PrivateQR';

const ORDER = ['FETCH_PROFILE', 'FETCH_REPOS', 'FETCH_READMES', 'CONTRIBUTIONS', 'SCORE', 'AI_DESCRIBE', 'BUILD_PORTFOLIO'];

function detail(s) {
  if (!s) return '';
  if (s.cached) return 'cache hit';
  const bits = [];
  if (s.step === 'FETCH_REPOS' && s.count !== undefined) bits.push(`${s.count} repos found`);
  if (s.step === 'FETCH_READMES' && (s.count ?? s.total) !== undefined) bits.push(`${s.count ?? s.total} READMEs`);
  if (s.step === 'SCORE' && s.featured !== undefined) bits.push(`${s.featured} featured · ${s.excluded} excluded`);
  if (s.step === 'AI_DESCRIBE' && s.provider) bits.push(`via ${s.provider}`);
  if (s.notModified) bits.push('304 not modified');
  if (s.ms !== undefined && s.status === 'done') bits.push(`${(s.ms / 1000).toFixed(2)}s`);
  return bits.join(' · ');
}

function Generate() {
  const { user, refresh } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const [username, setUsername] = useState(params.get('username') || user?.githubUsername || '');
  const [steps, setSteps] = useState({});
  const [phase, setPhase] = useState('idle'); // idle | running | done | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const abort = useRef(null);
  const started = useRef(0);
  const [withPrivate, setWithPrivate] = useState(false);
  const [privateReady, setPrivateReady] = useState(null); // null = unknown, true/false = configured on server
  const [qrFor, setQrFor] = useState('');

  useEffect(() => {
    api('/private/status').then(({ data }) => setPrivateReady(!!data.configured)).catch(() => setPrivateReady(false));
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const t = setInterval(() => setElapsed(Date.now() - started.current), 100);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => () => abort.current?.abort(), []);

  const run = async (e) => {
    e?.preventDefault();
    const u = username.trim().replace(/^@/, '');
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(u)) return setError({ message: 'Enter a valid GitHub username' });
    setSteps({}); setError(null); setResult(null); setQrFor(''); setPhase('running'); started.current = Date.now();
    try {
      const { data } = await api('/generations', { method: 'POST', body: { username: u } });
      abort.current = new AbortController();
      await streamSSE(`/generations/${data.jobId}/stream`, (event, payload) => {
        if (event === 'step') setSteps((s) => ({ ...s, [payload.step]: { ...s[payload.step], ...payload } }));
        if (event === 'complete') { setResult(payload); setPhase('done'); refresh(); if (withPrivate) setQrFor(u.toLowerCase()); }
        if (event === 'error') { setError(payload); setPhase('error'); }
      }, abort.current.signal);
    } catch (err) {
      if (err.name !== 'AbortError') { setError(err); setPhase('error'); }
    }
  };

  return (
    <>
      <div className="page-head"><div><h1 className="h2">Generate portfolio</h1><p>We fetch your public GitHub data once, cache it for 24h, and let AI write the copy.</p></div></div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.2fr)', alignItems: 'start' }}>
        <form className="card" onSubmit={run} noValidate>
          <label className="label" htmlFor="gh">GitHub username</label>
          <div className="row">
            <input id="gh" className="input mono" placeholder="your-username" value={username} onChange={(e) => setUsername(e.target.value)} disabled={phase === 'running'} />
            <button className="btn btn-lime" disabled={phase === 'running'}>{phase === 'running' ? <span className="spinner" /> : phase === 'idle' ? 'Generate' : 'Run again'}</button>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>Re-generating keeps every edit you made. Repeating within 24h uses the cache — <b>0 GitHub calls</b>.</p>
          <label className="row" style={{ marginTop: 12, fontSize: 14, opacity: privateReady === false ? 0.6 : 1 }}>
            <input type="checkbox" checked={withPrivate} disabled={!privateReady || phase === 'running'} onChange={(e) => setWithPrivate(e.target.checked)} />
            <span>🔒 Also include private repos <span className="hint">(the owner scans a QR with their phone)</span></span>
          </label>
          {privateReady === false && <p className="hint" style={{ marginTop: 4 }}>Private mode isn&apos;t set up on this server. Public generation works as normal.</p>}
          {error && (
            <div className="alert alert-error" style={{ marginTop: 12 }} role="alert">
              <div>
                <b>{error.code === 'GITHUB_USER_NOT_FOUND' ? 'User not found' : error.code === 'GITHUB_RATE_LIMITED' ? 'GitHub rate limit' : 'Generation failed'}</b>
                <div>{error.message}</div>
                {error.details?.suggestions?.length > 0 && <div style={{ marginTop: 6 }}>Did you mean: {error.details.suggestions.map((s) => <button key={s} type="button" className="btn btn-ghost btn-sm" style={{ marginRight: 6 }} onClick={() => setUsername(s)}>{s}</button>)}</div>}
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={run}>Retry</button>
              </div>
            </div>
          )}
        </form>

        <div className="card" aria-live="polite">
          <div className="row between"><h2 className="h3">Progress</h2><span className="mono muted" style={{ fontSize: 13 }}>{(elapsed / 1000).toFixed(1)}s</span></div>
          <ul className="checklist" style={{ marginTop: 8 }}>
            {ORDER.map((k) => {
              const s = steps[k];
              const status = s?.status === 'done' ? 'done' : s?.status === 'running' ? 'running' : phase === 'error' && !s ? 'skipped' : 'pending';
              return (
                <li key={k} className={status === 'pending' || status === 'skipped' ? 'pending-row' : ''}>
                  {status === 'done' && <span className="check-icon done">✓</span>}
                  {status === 'running' && <span className="spinner" style={{ width: 22, height: 22 }} />}
                  {(status === 'pending' || status === 'skipped') && <span className="check-icon pending" />}
                  <span>{STEP_LABELS[k]}</span>
                  <span className="meta">{detail(s)}</span>
                </li>
              );
            })}
          </ul>
          {result && (
            <div className="alert alert-success" style={{ marginTop: 14 }}>
              <div>
                <b>Portfolio ready in {(result.totalMs / 1000).toFixed(1)}s.</b>
                <div className="mono" style={{ fontSize: 13, marginTop: 4 }}>
                  GitHub calls: {result.githubCalls} · cache hits: {result.cacheHits} · featured: {result.featured} · AI: {result.aiProvider}
                </div>
                {result.aiPending && <div style={{ marginTop: 4 }}>AI descriptions pending — fallback text used, retry from the editor.</div>}
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn btn-lime btn-sm" onClick={() => router.push('/app/editor')}>Open editor →</button>
                  <Link className="btn btn-ghost btn-sm" href="/app">Dashboard</Link>
                  {privateReady && !qrFor && <button className="btn btn-ghost btn-sm" onClick={() => setQrFor(username.trim().replace(/^@/, '').toLowerCase())}>🔒 Add private repos</button>}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {qrFor && (
        <div style={{ marginTop: 16 }}>
          <PrivateQR username={qrFor} onClose={() => setQrFor('')} />
        </div>
      )}
    </>
  );
}

export default function Page() {
  return <Suspense><Generate /></Suspense>;
}
