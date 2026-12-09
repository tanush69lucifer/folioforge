'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import TemplateThumb from '@/components/TemplateThumb';
import PortfolioRenderer from '@/components/templates';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { TEMPLATE_INFO } from '@/lib/sample';
import { usePortfolio } from '@/lib/usePortfolio';

export default function Templates() {
  const { loading, data, setData } = usePortfolio();
  const [available, setAvailable] = useState(null);
  const [previewKey, setPreviewKey] = useState(null);
  const [busy, setBusy] = useState('');
  const toast = useToast();

  useEffect(() => { api('/templates', { auth: false }).then(({ data: t }) => setAvailable(t.map((x) => x.key))).catch(() => setAvailable(['minimal', 'bento', 'terminal'])); }, []);

  if (loading || !available) return <div className="grid tpl-gallery">{[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 260 }} />)}</div>;
  if (!data) return <div className="empty"><p className="h3">Generate first</p><p>Templates preview your real data.</p><Link className="btn btn-lime" href="/app/generate">Generate</Link></div>;

  const apply = async (key) => {
    setBusy(key);
    try {
      const { data: r } = await api('/portfolios/me', { method: 'PATCH', body: { templateId: key } });
      setData({ ...data, portfolio: r.portfolio, render: r.render });
      toast(`Applied ${key} — all your content is intact`);
      setPreviewKey(null);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(''); }
  };

  const current = data.portfolio.templateId;
  return (
    <>
      <div className="page-head"><div><h1 className="h2">Templates</h1><p>Same data, different look. Switching never loses content.</p></div></div>
      <div className="grid tpl-gallery">
        {TEMPLATE_INFO.filter((t) => available.includes(t.key)).map((t) => (
          <div key={t.key} className="card" style={{ padding: 12, borderColor: current === t.key ? 'var(--lime)' : undefined }}>
            <TemplateThumb data={data.render} templateId={t.key} theme={data.render.theme} />
            <div className="row between" style={{ padding: '12px 4px 2px' }}>
              <div><h2 className="h3">{t.name} {current === t.key && <span className="badge badge-green">Current</span>}</h2><p className="hint" style={{ margin: '4px 0 0' }}>{t.blurb}</p></div>
            </div>
            <div className="row" style={{ padding: '10px 4px 4px' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setPreviewKey(t.key)}>Preview</button>
              <button className="btn btn-primary btn-sm" disabled={current === t.key || busy === t.key} onClick={() => apply(t.key)}>{busy === t.key ? 'Applying…' : 'Apply'}</button>
            </div>
          </div>
        ))}
      </div>
      {previewKey && (
        <div className="modal-bg" onClick={() => setPreviewKey(null)} role="dialog" aria-modal="true" aria-label={`${previewKey} preview`}>
          <div className="card modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="row between" style={{ padding: 12, position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 2, borderBottom: '1px solid var(--border)' }}>
              <b style={{ textTransform: 'capitalize' }}>{previewKey} preview</b>
              <div className="row"><button className="btn btn-primary btn-sm" onClick={() => apply(previewKey)} disabled={current === previewKey}>Apply</button><button className="btn btn-ghost btn-sm" onClick={() => setPreviewKey(null)}>Close</button></div>
            </div>
            <PortfolioRenderer data={data.render} templateId={previewKey} preview />
          </div>
        </div>
      )}
    </>
  );
}
