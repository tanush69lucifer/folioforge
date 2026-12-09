'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PortfolioRenderer from '@/components/templates';
import ProjectsPanel from '@/components/editor/ProjectsPanel';
import SectionsPanel from '@/components/editor/SectionsPanel';
import ThemePanel from '@/components/editor/ThemePanel';
import { Field } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { SITE_URL } from '@/lib/config';
import { useAuth } from '@/lib/auth';
import { draftFromPortfolio, payloadFromDraft, renderFromDraft } from '@/lib/toRender';
import { usePortfolio } from '@/lib/usePortfolio';

const TABS = ['Profile', 'Projects', 'Sections', 'Theme'];
const SAVE_DELAY = 900;

function invalid(d) {
  if (!d.name.trim()) return 'Name is required';
  if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) return 'Email is not valid';
  for (const p of d.projects) {
    if (!p.title.trim()) return 'Every project needs a title';
    if (p.description.length > 400) return `“${p.title}” description is too long`;
    if ((p.liveUrl && !/^https?:\/\//i.test(p.liveUrl)) || (p.repoUrl && !/^https?:\/\//i.test(p.repoUrl))) return `“${p.title}” has an invalid URL`;
  }
  for (const s of d.sections) for (const i of s.items) if (i.url && !/^https?:\/\//i.test(i.url)) return 'A link URL must start with https://';
  return null;
}

export default function Editor() {
  const { loading, error, data, setData, reload } = usePortfolio();
  const { refresh } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('Profile');
  const [device, setDevice] = useState('desktop');
  const [draft, setDraft] = useState(null);
  const [history, setHistory] = useState([]);
  const [save, setSave] = useState({ state: 'saved', error: null });
  const [slug, setSlug] = useState('');
  const [slugInfo, setSlugInfo] = useState(null);
  const [busy, setBusy] = useState('');
  const timer = useRef(null);
  const version = useRef(0);

  useEffect(() => {
    if (data?.portfolio && !draft) {
      setDraft(draftFromPortfolio(data.portfolio));
      setSlug(data.portfolio.slug || '');
    }
  }, [data, draft]);

  const persist = useCallback(async (d, v) => {
    const problem = invalid(d);
    if (problem) return setSave({ state: 'invalid', error: problem });
    setSave({ state: 'saving', error: null });
    try {
      const { data: res } = await api('/portfolios/me', { method: 'PATCH', body: payloadFromDraft(d) });
      setData({ ...data, portfolio: res.portfolio, render: res.render });
      // Adopt server ids for newly-added custom projects only if nothing changed meanwhile
      if (v === version.current) setDraft(draftFromPortfolio(res.portfolio));
      setSave({ state: 'saved', error: null });
    } catch (e) {
      setSave({ state: 'error', error: e.details?.[0] ? `${e.details[0].field}: ${e.details[0].message}` : e.message });
    }
  }, [data, setData]);

  const draftRef = useRef(null);
  draftRef.current = draft;
  const change = useCallback((patch) => {
    const prev = draftRef.current;
    const next = { ...prev, ...patch };
    draftRef.current = next;
    setDraft(next);
    setHistory((h) => [...h.slice(-29), prev]);
    version.current += 1;
    const v = version.current;
    clearTimeout(timer.current);
    setSave({ state: 'pending', error: null });
    timer.current = setTimeout(() => persist(next, v), SAVE_DELAY);
  }, [persist]);

  const undo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    version.current += 1;
    const v = version.current;
    setDraft(prev);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => persist(prev, v), 300);
    toast('Undid last change');
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  // Slug availability check (debounced)
  useEffect(() => {
    if (!data?.portfolio || slug === data.portfolio.slug) return setSlugInfo(null);
    if (!/^[a-z0-9-]{3,30}$/.test(slug)) return setSlugInfo({ available: false, reason: '3–30 chars: a-z, 0-9, dashes' });
    const t = setTimeout(() => api(`/portfolios/slug-check?slug=${slug}`).then(({ data: r }) => setSlugInfo(r)).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [slug, data?.portfolio]);

  const render = useMemo(() => (draft && data ? renderFromDraft(draft, data.portfolio) : null), [draft, data]);

  if (loading) return <div style={{ padding: 30 }}><div className="skeleton" style={{ height: '80vh' }} /></div>;
  if (error) return <div style={{ padding: 30 }}><div className="alert alert-error">{error.message} <button className="btn btn-ghost btn-sm" onClick={reload}>Retry</button></div></div>;
  if (!data) return <div style={{ padding: 30 }}><div className="empty"><p className="h3">Nothing to edit yet</p><p>Generate your portfolio first.</p><Link className="btn btn-lime" href="/app/generate">Generate</Link></div></div>;
  if (!draft) return null;

  const p = data.portfolio;
  const published = p.status === 'PUBLISHED';

  const action = async (name, fn) => {
    setBusy(name);
    try { await fn(); } catch (e) { toast(e.details?.suggestions ? `${e.message} — try ${e.details.suggestions.join(', ')}` : e.message, 'error'); } finally { setBusy(''); }
  };
  const publish = () => action('publish', async () => {
    clearTimeout(timer.current);
    await persist(draft, version.current);
    const { data: r, message } = await api('/portfolios/me/publish', { method: 'POST', body: { slug } });
    setData({ ...data, portfolio: { ...p, ...r.portfolio }, publicUrl: r.publicUrl });
    toast(`${message} → ${r.publicUrl}`);
    refresh();
  });
  const unpublish = () => action('unpublish', async () => {
    const { data: r, message } = await api('/portfolios/me/unpublish', { method: 'POST' });
    setData({ ...data, portfolio: { ...p, ...r.portfolio } });
    toast(message);
    refresh();
  });
  const sync = () => action('sync', async () => {
    const { data: r, message } = await api('/portfolios/me/sync', { method: 'POST' });
    setData({ ...data, portfolio: r.portfolio, render: r.render });
    setDraft(draftFromPortfolio(r.portfolio));
    toast(message);
  });
  const retryAI = () => action('ai', async () => {
    const { data: r, message } = await api('/portfolios/me/ai/retry', { method: 'POST' });
    setData({ ...data, portfolio: r.portfolio, render: r.render });
    setDraft(draftFromPortfolio(r.portfolio));
    toast(message, r.aiPending ? 'error' : 'success');
  });

  const saveLabel = { saved: '✓ Saved', saving: 'Saving…', pending: 'Unsaved changes', error: 'Save failed', invalid: 'Fix errors to save' }[save.state];

  return (
    <div className="editor">
      <div className="editor-left">
        <div className="editor-top">
          <div className="row between">
            <h1 className="h3">Editor</h1>
            <div className="row" style={{ gap: 6 }}>
              <span className={`save-ind ${save.state === 'saved' ? 'saved' : ''}`} aria-live="polite">{save.state === 'saving' && <span className="spinner" style={{ width: 12, height: 12 }} />}{saveLabel}</span>
              <button className="btn btn-ghost btn-sm" onClick={undo} disabled={!history.length} title="Undo (Ctrl/Cmd+Z)">↶ Undo</button>
            </div>
          </div>
          <div className="tabs" role="tablist">
            {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
          </div>
        </div>
        <div className="panel">
          {save.error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{save.error}</div>}
          {p.aiPending && (
            <div className="alert alert-warn" style={{ marginBottom: 12 }}>
              <div>AI descriptions pending — fallback text is shown. <button className="btn btn-ghost btn-sm" disabled={busy === 'ai'} onClick={retryAI}>{busy === 'ai' ? 'Retrying…' : 'Retry AI'}</button></div>
            </div>
          )}
          {tab === 'Profile' && (
            <>
              <Field label="Name" id="f-name" error={!draft.name.trim() ? 'Name is required' : null}><input id="f-name" className="input" value={draft.name} maxLength={80} onChange={(e) => change({ name: e.target.value })} /></Field>
              <Field label="Headline" id="f-head" hint={`${draft.headline.length}/120`}><input id="f-head" className="input" value={draft.headline} maxLength={120} onChange={(e) => change({ headline: e.target.value })} /></Field>
              <Field label="Bio" id="f-bio" hint={`${draft.bio.length}/600 · AI wrote this; editing locks it from future syncs`}><textarea id="f-bio" className="textarea" style={{ minHeight: 130 }} value={draft.bio} maxLength={600} onChange={(e) => change({ bio: e.target.value })} /></Field>
              <Field label="Public email (optional)" id="f-email" error={draft.email && !/^\S+@\S+\.\S+$/.test(draft.email) ? 'Enter a valid email' : null}><input id="f-email" className="input" type="email" value={draft.email} onChange={(e) => change({ email: e.target.value })} /></Field>
              <Field label="Location" id="f-loc"><input id="f-loc" className="input" value={draft.location} maxLength={80} onChange={(e) => change({ location: e.target.value })} /></Field>
              <div className="divider" />
              <div className="row between"><span className="hint">Pull new repos without losing edits</span><button className="btn btn-ghost btn-sm" onClick={sync} disabled={busy === 'sync'}>{busy === 'sync' ? 'Syncing…' : '↻ Sync'}</button></div>
            </>
          )}
          {tab === 'Projects' && <ProjectsPanel projects={draft.projects} onChange={(projects) => change({ projects })} />}
          {tab === 'Sections' && <SectionsPanel sections={draft.sections} onChange={(sections) => change({ sections })} />}
          {tab === 'Theme' && <ThemePanel templateId={draft.templateId} theme={draft.theme} onTemplate={(templateId) => change({ templateId })} onTheme={(t) => change({ theme: { ...draft.theme, ...t } })} />}
        </div>
      </div>

      <div className="preview-pane">
        <div className="preview-bar">
          <div className="seg" role="group" aria-label="Device">
            <button className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}>🖥 Desktop</button>
            <button className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}>📱 Mobile</button>
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <div className="row" style={{ gap: 0 }}>
              <span className="hint mono" style={{ padding: '0 6px' }}>/u/</span>
              <input className={`input ${slugInfo && !slugInfo.available ? 'invalid' : ''}`} style={{ width: 150, padding: '6px 10px' }} aria-label="Public URL slug" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
            </div>
            {published
              ? <button className="btn btn-ghost btn-sm" onClick={unpublish} disabled={!!busy}>Unpublish</button>
              : <button className="btn btn-lime btn-sm" onClick={publish} disabled={!!busy || (slugInfo && !slugInfo.available) || p.status === 'TAKEN_DOWN'}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</button>}
            {published && <a className="btn btn-ghost btn-sm" href={`/u/${p.slug}`} target="_blank" rel="noreferrer">Open ↗</a>}
          </div>
        </div>
        {slugInfo && !slugInfo.available && (
          <div className="hint" style={{ padding: '6px 16px', color: '#fca5a5' }}>
            {slugInfo.reason || 'Taken.'} {slugInfo.suggestions?.length > 0 && <>Try: {slugInfo.suggestions.map((s) => <button key={s} className="btn btn-ghost btn-sm" style={{ marginLeft: 4 }} onClick={() => setSlug(s)}>{s}</button>)}</>}
          </div>
        )}
        <div className="preview-stage">
          <div className={`device ${device}`}>
            {device === 'desktop' && <div className="device-chrome"><i /><i /><i /><span className="url">{SITE_URL.replace(/^https?:\/\//, '')}/u/{slug}</span></div>}
            <PortfolioRenderer data={render} templateId={draft.templateId} preview />
          </div>
        </div>
      </div>
    </div>
  );
}
