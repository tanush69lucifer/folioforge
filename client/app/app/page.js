'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import LineChart from '@/components/charts/LineChart';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/format';
import { usePortfolio } from '@/lib/usePortfolio';

const STATUS = {
  PUBLISHED: ['badge-green', 'Published'], READY: ['badge-indigo', 'Ready · not published'], DRAFT: ['', 'Draft'],
  GENERATING: ['badge-amber', 'Generating…'], FAILED: ['badge-red', 'Failed'], TAKEN_DOWN: ['badge-red', 'Taken down'],
};

export default function Dashboard() {
  const { user, refresh } = useAuth();
  const { loading, error, data, reload, setData } = usePortfolio();
  const [analytics, setAnalytics] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (data) api('/portfolios/me/analytics').then(({ data: a }) => setAnalytics(a)).catch(() => setAnalytics(null));
  }, [data]);

  if (loading) return <div className="grid"><div className="skeleton" style={{ height: 40, width: 260 }} /><div className="skeleton" style={{ height: 160 }} /><div className="skeleton" style={{ height: 240 }} /></div>;
  if (error) return <div className="alert alert-error">{error.message} <button className="btn btn-ghost btn-sm" onClick={reload}>Retry</button></div>;

  if (!data) {
    return (
      <>
        <div className="page-head"><div><h1 className="h2">Hi {user.name.split(' ')[0]} 👋</h1><p>Let&apos;s build your portfolio.</p></div></div>
        <div className="empty" style={{ padding: '70px 20px' }}>
          <div style={{ fontSize: 42 }}>🚀</div>
          <p className="h3">You haven&apos;t generated a portfolio yet</p>
          <p>Enter your GitHub username and we&apos;ll do the rest in about 20 seconds.</p>
          <Link href="/app/generate" className="btn btn-lime btn-lg" style={{ marginTop: 10 }}>Generate my portfolio</Link>
        </div>
      </>
    );
  }

  const { portfolio, render, publicUrl } = data;
  const [cls, label] = STATUS[portfolio.status] || ['', portfolio.status];
  const resumeHref = portfolio.status === 'PUBLISHED' ? `${API_URL}/public/portfolios/${portfolio.slug}/resume.pdf?download=1` : null;

  const sync = async () => {
    setSyncing(true);
    try {
      const { data: d, message } = await api('/portfolios/me/sync', { method: 'POST' });
      setData({ ...data, portfolio: d.portfolio, render: d.render });
      toast(`${message} · ${d.summary.githubCalls} GitHub calls (${d.summary.notModified} unchanged via ETag)`);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSyncing(false);
    }
  };
  const copy = async () => {
    await navigator.clipboard.writeText(publicUrl);
    toast('Link copied');
  };
  const togglePublish = async () => {
    try {
      const path = portfolio.status === 'PUBLISHED' ? 'unpublish' : 'publish';
      const { message } = await api(`/portfolios/me/${path}`, { method: 'POST', body: {} });
      toast(message);
      await reload();
      refresh();
    } catch (e) {
      toast(e.details?.suggestions ? `${e.message}. Try: ${e.details.suggestions.join(', ')}` : e.message, 'error');
    }
  };

  return (
    <>
      <div className="page-head">
        <div><h1 className="h2">Dashboard</h1><p>Everything about <span className="mono">/u/{portfolio.slug}</span> at a glance.</p></div>
        <div className="row wrap">
          <Link href="/app/editor" className="btn btn-primary">Edit portfolio</Link>
          <button className="btn btn-ghost" onClick={sync} disabled={syncing || portfolio.status === 'TAKEN_DOWN'}>{syncing ? <><span className="spinner" /> Syncing…</> : '↻ Sync from GitHub'}</button>
        </div>
      </div>

      {portfolio.status === 'TAKEN_DOWN' && <div className="alert alert-error" style={{ marginBottom: 16 }}>Your portfolio was taken down by an admin. Reason: <b>{portfolio.takedownReason}</b></div>}
      {portfolio.status === 'FAILED' && <div className="alert alert-error" style={{ marginBottom: 16 }}>Last generation failed: {portfolio.failureReason} <Link href="/app/generate" className="btn btn-ghost btn-sm">Retry</Link></div>}
      {portfolio.aiPending && <div className="alert alert-warn" style={{ marginBottom: 16 }}>AI descriptions pending — we used fallback descriptions. <Link href="/app/editor" style={{ textDecoration: 'underline' }}>Retry from the editor</Link></div>}

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)', alignItems: 'start' }}>
        <div className="card">
          <div className="row between wrap">
            <div className="row" style={{ gap: 14 }}>
              <div className="logo-mark" style={{ width: 52, height: 52, borderRadius: 14, background: portfolio.theme?.accent, color: '#fff', fontSize: 20 }}>{render.name?.[0] || '?'}</div>
              <div><div className="h3">{render.name}</div><div className="muted" style={{ fontSize: 14 }}>{render.headline}</div></div>
            </div>
            <span className={`badge ${cls}`}><span className="dot" /> {label}</span>
          </div>
          <div className="divider" />
          <div className="grid" style={{ gridTemplateColumns: 'repeat(3,1fr)', gap: 10, fontSize: 14 }}>
            <div><div className="muted">Template</div><b style={{ textTransform: 'capitalize' }}>{portfolio.templateId}</b></div>
            <div><div className="muted">Last synced</div><b>{timeAgo(portfolio.lastSyncedAt)}</b></div>
            <div><div className="muted">Projects shown</div><b>{render.featured.length + render.otherProjects.length}</b></div>
          </div>
          <div className="divider" />
          <div className="row wrap">
            <button className={`btn ${portfolio.status === 'PUBLISHED' ? 'btn-ghost' : 'btn-lime'}`} onClick={togglePublish} disabled={!['READY', 'PUBLISHED'].includes(portfolio.status)}>{portfolio.status === 'PUBLISHED' ? 'Unpublish' : 'Publish now'}</button>
            {portfolio.status === 'PUBLISHED' && <a className="btn btn-ghost" href={`/u/${portfolio.slug}`} target="_blank" rel="noreferrer">View live ↗</a>}
            <button className="btn btn-ghost" onClick={copy} disabled={portfolio.status !== 'PUBLISHED'}>Copy link</button>
            <a className={`btn btn-ghost ${resumeHref ? '' : 'disabled'}`} href={resumeHref || undefined} aria-disabled={!resumeHref} onClick={(e) => !resumeHref && e.preventDefault()} title={resumeHref ? '' : 'Publish first to download the resume'}>Download PDF</a>
          </div>
        </div>

        <div className="card">
          <div className="row between"><h2 className="h3">Views · last 30 days</h2><Link href="/app/analytics" className="hint">Details →</Link></div>
          {!analytics ? <div className="skeleton" style={{ height: 160, marginTop: 12 }} /> : (
            <>
              <div className="row" style={{ gap: 22, margin: '10px 0' }}>
                <div><div className="kpi"><div className="v">{analytics.totals.views}</div><div className="l">views</div></div></div>
                <div><div className="kpi"><div className="v">{analytics.totals.resumeDownloads}</div><div className="l">resume downloads</div></div></div>
              </div>
              <LineChart points={analytics.viewsPerDay.map((d) => ({ label: d.day.slice(5), value: d.views }))} height={150} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
