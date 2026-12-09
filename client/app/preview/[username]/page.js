'use client';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import PortfolioRenderer from '@/components/templates';
import { api } from '@/lib/api';
import { STEP_LABELS } from '@/lib/format';

const FAKE_STEPS = ['FETCH_PROFILE', 'FETCH_REPOS', 'FETCH_READMES', 'SCORE', 'AI_DESCRIBE', 'BUILD_PORTFOLIO'];

export default function PreviewPage({ params }) {
  const { username } = use(params);
  const [state, setState] = useState({ loading: true });
  const [tick, setTick] = useState(0);
  const [template, setTemplate] = useState('bento');

  useEffect(() => {
    let alive = true;
    const t = setInterval(() => setTick((x) => Math.min(x + 1, FAKE_STEPS.length - 1)), 1400);
    api('/preview', { method: 'POST', body: { username }, auth: false })
      .then(({ data }) => alive && setState({ data }))
      .catch((e) => alive && setState({ error: e }))
      .finally(() => clearInterval(t));
    return () => { alive = false; clearInterval(t); };
  }, [username]);

  if (state.loading) {
    return (
      <div className="auth-wrap">
        <div className="card" style={{ width: 'min(520px,100%)' }} aria-busy="true">
          <h1 className="h3" style={{ marginBottom: 4 }}>Generating a preview for <span className="mono" style={{ color: 'var(--lime)' }}>@{username}</span></h1>
          <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>Usually under 15 seconds. Cached users are instant.</p>
          <ul className="checklist">
            {FAKE_STEPS.map((s, i) => (
              <li key={s} className={i > tick ? 'pending-row' : ''}>
                {i < tick ? <span className="check-icon done">✓</span> : i === tick ? <span className="spinner" style={{ width: 22, height: 22 }} /> : <span className="check-icon pending" />}
                {STEP_LABELS[s]}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (state.error) {
    const e = state.error;
    const suggestions = e.details?.suggestions || [];
    return (
      <div className="auth-wrap">
        <div className="card" style={{ width: 'min(520px,100%)', textAlign: 'center' }}>
          <div style={{ fontSize: 40 }}>{e.status === 404 ? '🔍' : e.status === 429 ? '⏳' : '⚠️'}</div>
          <h1 className="h3" style={{ margin: '10px 0' }}>{e.status === 404 ? `No GitHub user “${username}”` : e.status === 429 ? 'Slow down a little' : 'Preview failed'}</h1>
          <p className="muted">{e.message}</p>
          {suggestions.length > 0 && (
            <p>Did you mean{' '}{suggestions.map((s, i) => <span key={s}>{i ? ', ' : ''}<Link href={`/preview/${s}`} style={{ color: 'var(--lime)' }}>{s}</Link></span>)}?</p>
          )}
          <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
            <Link href="/" className="btn btn-ghost">Try another username</Link>
            {e.status === 429 && <Link href="/signup" className="btn btn-primary">Sign up for unlimited</Link>}
          </div>
        </div>
      </div>
    );
  }

  const { portfolio, stats } = state.data;
  return (
    <>
      <div className="claim-bar">
        <div className="container">
          <span>✨ Preview of <b>@{portfolio.githubUsername}</b> — not saved. <span className="muted" style={{ color: '#a5b4fc' }}>{stats.cacheHit ? 'Served from cache · 0 GitHub calls' : `${stats.githubCalls} GitHub calls`} · AI: {stats.aiProvider}</span></span>
          <div className="row">
            <div className="seg" role="group" aria-label="Template">
              {['minimal', 'bento', 'terminal'].map((t) => <button key={t} className={template === t ? 'on' : ''} onClick={() => setTemplate(t)}>{t}</button>)}
            </div>
            <Link href={`/signup?claim=${portfolio.githubUsername}`} className="btn btn-lime btn-sm">Claim this portfolio →</Link>
          </div>
        </div>
      </div>
      <PortfolioRenderer data={{ ...portfolio, theme: template === 'minimal' ? { ...portfolio.theme, mode: 'light' } : portfolio.theme }} templateId={template} preview />
    </>
  );
}
