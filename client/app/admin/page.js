'use client';
import { useCallback, useEffect, useState } from 'react';
import LineChart, { Bars } from '@/components/charts/LineChart';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';

function Paged({ path, render, columns, filters, reloadKey }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [state, setState] = useState({ loading: true });
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    api(`${path}?page=${page}&limit=8&search=${encodeURIComponent(search)}${filters || ''}`).then(({ data }) => setState({ data })).catch((error) => setState({ error }));
  }, [path, page, search, filters]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load, reloadKey]);
  return (
    <div>
      <input className="input" style={{ maxWidth: 280, marginBottom: 10 }} placeholder="Search…" aria-label="Search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      {state.error && <div className="alert alert-error">{state.error.message}</div>}
      <div className="table-wrap">
        <table className="table">
          <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {state.loading && !state.data && <tr><td colSpan={columns.length}><div className="skeleton" style={{ height: 80 }} /></td></tr>}
            {state.data?.items.length === 0 && <tr><td colSpan={columns.length} className="muted" style={{ textAlign: 'center', padding: 30 }}>Nothing found</td></tr>}
            {state.data?.items.map((it) => render(it, load))}
          </tbody>
        </table>
      </div>
      {state.data && (
        <div className="row between" style={{ marginTop: 10 }}>
          <span className="hint">{state.data.total} total · page {state.data.page}/{state.data.totalPages}</span>
          <div className="row"><button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button><button className="btn btn-ghost btn-sm" disabled={page >= state.data.totalPages} onClick={() => setPage(page + 1)}>Next →</button></div>
        </div>
      )}
    </div>
  );
}

const STATUS_BADGE = { PUBLISHED: 'badge-green', READY: 'badge-indigo', TAKEN_DOWN: 'badge-red', FAILED: 'badge-red', DONE: 'badge-green', RUNNING: 'badge-amber', GENERATING: 'badge-amber' };

export default function Admin() {
  const [stats, setStats] = useState(null);
  const [quota, setQuota] = useState(null);
  const [tab, setTab] = useState('Generations');
  const [modal, setModal] = useState(null);
  const [reason, setReason] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [templates, setTemplates] = useState([]);
  const toast = useToast();

  const loadTop = useCallback(() => {
    api('/admin/stats').then(({ data }) => setStats(data)).catch((e) => toast(e.message, 'error'));
    api('/admin/quota').then(({ data }) => setQuota(data)).catch(() => {});
    api('/admin/templates').then(({ data }) => setTemplates(data)).catch(() => {});
  }, [toast]);
  useEffect(loadTop, [loadTop]);

  const moderate = async (p, action) => {
    try {
      const { message } = await api(`/admin/portfolios/${p._id}`, { method: 'PATCH', body: action === 'TAKE_DOWN' ? { action, reason } : { action } });
      toast(message); setModal(null); setReason(''); setReloadKey((k) => k + 1); loadTop();
    } catch (e) { toast(e.details?.[0]?.message || e.message, 'error'); }
  };
  const toggleUser = async (u, reload) => {
    try { const { message } = await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { isActive: !u.isActive } }); toast(message); reload(); } catch (e) { toast(e.message, 'error'); }
  };
  const toggleTemplate = async (t) => {
    try { await api(`/admin/templates/${t.key}`, { method: 'PATCH', body: { isActive: !t.isActive } }); loadTop(); } catch (e) { toast(e.message, 'error'); }
  };

  const q = quota?.latest;
  const cacheRatio = stats ? Math.round((stats.cacheHits / Math.max(1, stats.generations)) * 100) : 0;
  return (
    <>
      <div className="page-head"><div><h1 className="h2">Admin</h1><p>Platform health, GitHub quota and moderation.</p></div><button className="btn btn-ghost btn-sm" onClick={loadTop}>↻ Refresh</button></div>
      <div className="grid kpis" style={{ marginBottom: 16 }}>
        {!stats ? [1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 96 }} />) : (
          <>
            <div className="card kpi"><div className="v">{stats.portfolios}</div><div className="l">Portfolios · {stats.published} published</div></div>
            <div className="card kpi"><div className="v">{stats.generations}</div><div className="l">Generations · {stats.failedGenerations} failed</div></div>
            <div className="card kpi"><div className="v">{stats.githubCalls}</div><div className="l">GitHub calls used · {stats.cacheHits} served from cache ({cacheRatio}%)</div></div>
            <div className="card kpi"><div className="v" style={{ color: q && q.remaining < 100 ? '#fca5a5' : 'var(--lime)' }}>{q ? q.remaining : '—'}</div><div className="l">Quota remaining {q ? `/ ${q.limit} (${q.tokenType}) · resets ${new Date(q.resetAt).toLocaleTimeString()}` : ''}</div></div>
          </>
        )}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr)', marginBottom: 16 }}>
        <div className="card">
          <h2 className="h3" style={{ marginBottom: 8 }}>GitHub quota remaining · 24h</h2>
          {quota?.series?.length ? <LineChart points={quota.series.map((s) => ({ label: new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), value: s.remaining }))} color="#818CF8" height={190} /> : <div className="empty">No quota samples yet</div>}
        </div>
        <div className="card">
          <h2 className="h3" style={{ marginBottom: 12 }}>AI providers used</h2>
          {stats?.aiProviders?.length ? <Bars items={stats.aiProviders.map((p) => ({ label: p.provider, value: p.count }))} color="#A3E635" /> : <p className="muted">None yet</p>}
          <div className="divider" />
          <h2 className="h3" style={{ marginBottom: 8 }}>Templates</h2>
          {templates.map((t) => (
            <div key={t.key} className="row between" style={{ padding: '6px 0' }}>
              <span>{t.name}</span>
              <button className={`btn btn-sm ${t.isActive ? 'btn-ghost' : 'btn-danger'}`} onClick={() => toggleTemplate(t)}>{t.isActive ? 'Active' : 'Disabled'}</button>
            </div>
          ))}
        </div>
      </div>

      <div className="tabs" style={{ maxWidth: 420, marginBottom: 14 }}>
        {['Generations', 'Portfolios', 'Users'].map((t) => <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
      </div>

      {tab === 'Generations' && (
        <Paged path="/admin/generations" reloadKey={reloadKey} columns={['When', 'Username', 'Kind', 'Status', 'GitHub calls', 'Cache', 'AI', 'Error']}
          render={(g) => (
            <tr key={g._id}>
              <td>{timeAgo(g.startedAt)}</td><td className="mono">{g.username}</td><td>{g.kind}</td>
              <td><span className={`badge ${STATUS_BADGE[g.status] || ''}`}>{g.status}</span></td>
              <td className="mono">{g.githubCalls}</td><td>{g.cacheHits ? <span className="badge badge-green">hit</span> : '—'}</td>
              <td>{g.aiProvider || '—'}</td><td className="muted" style={{ maxWidth: 220 }}>{g.error?.message || ''}</td>
            </tr>
          )} />
      )}
      {tab === 'Portfolios' && (
        <Paged path="/admin/portfolios" reloadKey={reloadKey} columns={['Slug', 'Owner', 'Template', 'Status', 'Updated', '']}
          render={(p) => (
            <tr key={p._id}>
              <td className="mono">{p.status === 'PUBLISHED' ? <a href={`/u/${p.slug}`} target="_blank" rel="noreferrer" style={{ color: 'var(--lime)' }}>/u/{p.slug}</a> : `/u/${p.slug || '—'}`}</td>
              <td>{p.ownerId?.name}<div className="hint">{p.ownerId?.email}</div></td>
              <td>{p.templateId}</td>
              <td><span className={`badge ${STATUS_BADGE[p.status] || ''}`}>{p.status}</span>{p.takedownReason && <div className="hint">{p.takedownReason}</div>}</td>
              <td>{timeAgo(p.updatedAt)}</td>
              <td>{p.status === 'TAKEN_DOWN' ? <button className="btn btn-ghost btn-sm" onClick={() => moderate(p, 'RESTORE')}>Restore</button> : <button className="btn btn-danger btn-sm" onClick={() => setModal(p)}>Take down</button>}</td>
            </tr>
          )} />
      )}
      {tab === 'Users' && (
        <Paged path="/admin/users" reloadKey={reloadKey} columns={['Name', 'Email', 'GitHub', 'Role', 'Joined', '']}
          render={(u, reload) => (
            <tr key={u.id}>
              <td>{u.name}</td><td>{u.email}</td><td className="mono">{u.githubUsername || '—'}</td>
              <td><span className={`badge ${u.role === 'ADMIN' ? 'badge-indigo' : ''}`}>{u.role}</span></td><td>{timeAgo(u.createdAt)}</td>
              <td>{u.role !== 'ADMIN' && <button className={`btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-ghost'}`} onClick={() => toggleUser(u, reload)}>{u.isActive ? 'Disable' : 'Enable'}</button>}</td>
            </tr>
          )} />
      )}

      {modal && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-labelledby="td-title" onClick={() => setModal(null)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h2 id="td-title" className="h3">Take down /u/{modal.slug}?</h2>
            <p className="muted" style={{ fontSize: 14 }}>The page will return 404 immediately. The owner sees your reason on their dashboard.</p>
            <label className="label" htmlFor="reason">Reason (required)</label>
            <textarea id="reason" className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Impersonation / abusive content" />
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-danger" disabled={reason.trim().length < 5} onClick={() => moderate(modal, 'TAKE_DOWN')}>Take down</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
