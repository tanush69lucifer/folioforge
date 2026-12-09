'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import LineChart, { Bars } from '@/components/charts/LineChart';
import { api } from '@/lib/api';

export default function Analytics() {
  const [state, setState] = useState({ loading: true });
  const load = () => {
    setState({ loading: true });
    api('/portfolios/me/analytics').then(({ data }) => setState({ data })).catch((error) => setState({ error }));
  };
  useEffect(load, []);

  if (state.loading) return <div className="grid"><div className="grid kpis">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 96 }} />)}</div><div className="skeleton" style={{ height: 260 }} /></div>;
  if (state.error?.code === 'NO_PORTFOLIO') return <div className="empty"><p className="h3">No analytics yet</p><p>Generate and publish your portfolio to start collecting views.</p><Link className="btn btn-lime" href="/app/generate">Generate</Link></div>;
  if (state.error) return <div className="alert alert-error">{state.error.message} <button className="btn btn-ghost btn-sm" onClick={load}>Retry</button></div>;

  const a = state.data;
  const last7 = a.viewsPerDay.slice(-7).reduce((s, d) => s + d.views, 0);
  return (
    <>
      <div className="page-head"><div><h1 className="h2">Analytics</h1><p>Views are counted once per visitor per day — no raw IPs stored.</p></div></div>
      <div className="grid kpis" style={{ marginBottom: 16 }}>
        <div className="card kpi"><div className="v">{a.totals.views}</div><div className="l">Total views</div></div>
        <div className="card kpi"><div className="v">{last7}</div><div className="l">Views, last 7 days</div></div>
        <div className="card kpi"><div className="v">{a.totals.resumeDownloads}</div><div className="l">Resume downloads</div></div>
        <div className="card kpi"><div className="v">{a.totals.projectClicks}</div><div className="l">Project clicks</div></div>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2 className="h3" style={{ marginBottom: 10 }}>Views over time (30 days)</h2>
        {a.totals.views === 0 ? <div className="empty">No views yet — share your link!</div> : <LineChart points={a.viewsPerDay.map((d) => ({ label: d.day.slice(5), value: d.views }))} height={220} />}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <div className="card"><h2 className="h3" style={{ marginBottom: 12 }}>Top clicked projects</h2>{a.topProjects.length ? <Bars items={a.topProjects.map((p) => ({ label: p.title, value: p.clicks }))} color="#A3E635" /> : <p className="muted">No clicks yet.</p>}</div>
        <div className="card"><h2 className="h3" style={{ marginBottom: 12 }}>Referrers</h2>{a.referrers.length ? <Bars items={a.referrers.map((r) => ({ label: r.referrer, value: r.count }))} /> : <p className="muted">No referrers yet.</p>}</div>
      </div>
    </>
  );
}
