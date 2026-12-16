'use client';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import PrivateQR from '@/components/PrivateQR';

const MESSAGES = {
  denied: ['alert-warn', 'You cancelled on GitHub. Nothing was read or saved.'],
  expired: ['alert-warn', 'That approval link expired. Connect again.'],
  error: ['alert-error', 'GitHub did not respond properly. Your normal portfolio is unaffected. Try again in a minute.'],
};

function PrivateRepos() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const back = params.get('status');
  const [status, setStatus] = useState(null);
  const [review, setReview] = useState(null); // { repos, stats, selected, expiresAt }
  const [picked, setPicked] = useState(new Set());
  const [showStats, setShowStats] = useState(true);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [showQR, setShowQR] = useState(false);

  const loadStatus = useCallback(async () => {
    const { data } = await api('/private/status');
    setStatus(data);
    return data;
  }, []);

  const connect = useCallback(async () => {
    setBusy('connect'); setError(null);
    try {
      const { data } = await api('/private/start', { method: 'POST' });
      window.location.href = data.url; // approval happens on github.com
    } catch (e) {
      setError(e.message); setBusy('');
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const s = await loadStatus();
        // Back from GitHub's "choose repos" screen: continue straight to approval.
        if (back === 'installed' && s.configured) return connect();
        if (back === 'ok' || s.pending) {
          const { data } = await api('/private/pending');
          setReview(data);
          setPicked(new Set(data.selected?.length ? data.selected : data.repos.map((r) => r.repoId).slice(0, 6)));
        }
      } catch (e) {
        if (e.code !== 'PRIVATE_NOTHING_PENDING') setError(e.message);
      }
    })();
  }, [back, loadStatus, connect]);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (review?.repos || []).filter((r) => !q || r.name.toLowerCase().includes(q) || (r.language || '').toLowerCase().includes(q));
  }, [review, filter]);

  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const save = async () => {
    if (picked.size > 30) return setError('Pick at most 30 private repos.');
    setBusy('save'); setError(null);
    try {
      const { message } = await api('/private/select', { method: 'POST', body: { repoIds: [...picked], showStats } });
      toast(message);
      setReview(null);
      router.replace('/app/private');
      await loadStatus();
    } catch (e) {
      setError(e.code === 'PRIVATE_EXPIRED' ? 'This review expired. Connect again to reload your repos.' : e.message);
    } finally { setBusy(''); }
  };

  const removeAll = async () => {
    if (!window.confirm('Remove all private repo data from your portfolio?')) return;
    setBusy('remove');
    try {
      await api('/private', { method: 'DELETE' });
      toast('Private data removed');
      setReview(null);
      await loadStatus();
    } catch (e) { setError(e.message); } finally { setBusy(''); }
  };

  const hideOne = async (repoId) => {
    try {
      await api(`/private/repos/${repoId}`, { method: 'DELETE' });
      toast('Hidden from your portfolio');
      await loadStatus();
    } catch (e) { setError(e.message); }
  };

  if (!status) return <div className="grid"><div className="skeleton" style={{ height: 40, width: 280 }} /><div className="skeleton" style={{ height: 200 }} /></div>;

  const saved = status.saved;
  const msg = MESSAGES[back];

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="h2">🔒 Private repos <span className="badge" style={{ verticalAlign: 'middle' }}>optional</span></h1>
          <p>Show private work on your portfolio. You choose every repo. We read names &amp; counts only, never your code.</p>
        </div>
        <Link href="/app/generate" className="btn btn-ghost btn-sm">← Back to generate</Link>
      </div>

      {msg && !review && <div className={`alert ${msg[0]}`} style={{ marginBottom: 14 }} role="alert">{msg[1]}</div>}
      {error && <div className="alert alert-error" style={{ marginBottom: 14 }} role="alert">{error}</div>}

      {!status.configured && (
        <div className="alert alert-info">
          <div><b>Not set up on this server yet.</b><div>Add <code>GHAPP_SLUG</code>, <code>GHAPP_CLIENT_ID</code> and <code>GHAPP_CLIENT_SECRET</code> to <code>server/.env</code> (see README → Private repos mode). Public portfolios work normally without it.</div></div>
        </div>
      )}

      {status.configured && !status.hasPortfolio && (
        <div className="empty" style={{ padding: '50px 20px' }}>
          <p className="h3">Generate your portfolio first</p>
          <p>Private repos are added on top of your public portfolio.</p>
          <Link href="/app/generate" className="btn btn-lime" style={{ marginTop: 10 }}>Generate</Link>
        </div>
      )}

      {status.configured && status.hasPortfolio && back === 'needs_install' && !review && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 className="h3">Step 1 · Choose which private repos to share</h2>
          <p className="muted">On GitHub, pick <b>Only select repositories</b> and tick the ones you want. GitHub then sends you back here automatically.</p>
          <a className="btn btn-lime" href={status.installUrl}>Choose repos on GitHub ↗</a>
        </div>
      )}

      {review && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="row between" style={{ flexWrap: 'wrap' }}>
            <h2 className="h3">Pick what appears on your portfolio</h2>
            <span className="hint">{picked.size} of {review.repos.length} selected · expires in {Math.max(1, Math.round((new Date(review.expiresAt) - Date.now()) / 60000))} min</span>
          </div>
          {review.mismatch && (
            <div className="alert alert-error" style={{ margin: '10px 0' }} role="alert">
              <div>
                <b>Wrong GitHub account.</b> You connected as <b>@{review.login}</b>, but this portfolio is for <b>@{review.portfolioUsername}</b>.
                Private repos can only be added to your own portfolio. Generate <b>@{review.login}</b>&apos;s portfolio, or connect with the @{review.portfolioUsername} GitHub account.
              </div>
            </div>
          )}
          <p className="hint" style={{ margin: '6px 0 12px' }}>
            Found {review.stats.totalPrivate} private repo{review.stats.totalPrivate === 1 ? '' : 's'}
            {review.stats.contributions !== null ? ` · ${review.stats.contributions} private contributions this year` : ''}.
            Your GitHub access was already revoked; this list lives only until you save.
          </p>
          {review.repos.length === 0 ? (
            <p className="muted">No private repos were shared. <a href={status.installUrl}>Add repos on GitHub ↗</a></p>
          ) : (
            <>
              <div className="row" style={{ marginBottom: 10 }}>
                <input className="input" placeholder="Filter by name or language" value={filter} onChange={(e) => setFilter(e.target.value)} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set(review.repos.map((r) => r.repoId)))}>All</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())}>None</button>
              </div>
              <ul className="checklist" style={{ maxHeight: 420, overflow: 'auto' }}>
                {shown.map((r) => (
                  <li key={r.repoId}>
                    <input type="checkbox" id={`r${r.repoId}`} checked={picked.has(r.repoId)} onChange={() => toggle(r.repoId)} />
                    <label htmlFor={`r${r.repoId}`} style={{ cursor: 'pointer', minWidth: 0 }}>
                      <b>{r.name}</b>{r.owner && <span className="muted"> · {r.owner}</span>}
                      {r.description && <div className="hint" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.description}</div>}
                    </label>
                    <span className="meta">{[r.language, r.stars ? `★ ${r.stars}` : '', r.updatedAt ? timeAgo(r.updatedAt) : ''].filter(Boolean).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <label className="row" style={{ marginTop: 14, fontSize: 14 }}>
            <input type="checkbox" checked={showStats} onChange={(e) => setShowStats(e.target.checked)} />
            Also show my private repo count and private contributions
          </label>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-lime" onClick={save} disabled={busy === 'save' || review.mismatch}>{busy === 'save' ? <span className="spinner" /> : `Save ${picked.size} repo${picked.size === 1 ? '' : 's'}`}</button>
            <button className="btn btn-ghost" onClick={() => { setReview(null); router.replace('/app/private'); }}>Cancel</button>
          </div>
        </div>
      )}

      {showQR && status.username && (
        <div style={{ marginBottom: 16 }}>
          <PrivateQR username={status.username} onDone={() => loadStatus()} onClose={() => { setShowQR(false); loadStatus(); }} />
        </div>
      )}

      {status.configured && status.hasPortfolio && !review && back !== 'needs_install' && (
        <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', alignItems: 'start' }}>
          <div className="card">
            <h2 className="h3">{saved.enabled ? 'Update private repos' : 'Include my private repos'}</h2>
            <ul className="hint" style={{ lineHeight: 1.8, paddingLeft: 18 }}>
              <li>You approve on <b>github.com</b>; we never see your password.</li>
              <li>Read-only: repo <b>names, language, stars, dates</b>. Never code.</li>
              <li>First time: one tap on the phone. After that: automatic.</li>
              <li>Remove access anytime: GitHub → Settings → Applications.</li>
              <li>Shared repos appear automatically. Hide any of them anytime.</li>
            </ul>
            <div className="row" style={{ marginTop: 6, flexWrap: 'wrap' }}>
              <button className="btn btn-lime" onClick={() => setShowQR(true)}>📱 Scan with phone</button>
              <button className="btn btn-ghost btn-sm" onClick={connect} disabled={busy === 'connect'}>{busy === 'connect' ? <span className="spinner" /> : 'or approve in this browser'}</button>
            </div>
          </div>

          <div className="card">
            <h2 className="h3">On your portfolio now</h2>
            {!saved.enabled ? (
              <p className="muted">Nothing private is shown. Your portfolio uses public data only.</p>
            ) : (
              <>
                <p className="hint">
                  {saved.repos.length} private repo{saved.repos.length === 1 ? '' : 's'} shown
                  {saved.contributions !== null ? ` · +${saved.contributions} private contributions` : ''}
                  {saved.connectedAt ? ` · updated ${timeAgo(saved.connectedAt)}` : ''}
                </p>
                <ul className="checklist">
                  {saved.repos.map((r) => (
                    <li key={r.repoId}>🔒 <b>{r.name}</b>
                      <span className="meta">{r.language}</span>
                      <button type="button" className="btn btn-ghost btn-sm" aria-label={`Hide ${r.name}`} onClick={() => hideOne(r.repoId)}>Hide</button>
                    </li>
                  ))}
                </ul>
                <button className="btn btn-danger btn-sm" style={{ marginTop: 12 }} onClick={removeAll} disabled={busy === 'remove'}>Remove my private data</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default function Page() {
  return <Suspense><PrivateRepos /></Suspense>;
}
