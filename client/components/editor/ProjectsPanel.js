'use client';
import { useState } from 'react';
import { Field } from '@/components/ui/Field';

const blankProject = () => ({ repoId: null, title: 'New project', description: '', tags: [], liveUrl: '', repoUrl: '', visible: true, featured: true, aiSource: 'manual' });
const urlError = (v) => (v && !/^https?:\/\/\S+$/i.test(v) ? 'Must start with http:// or https://' : null);

function TagInput({ tags, onChange }) {
  const [v, setV] = useState('');
  const add = () => {
    const t = v.trim();
    if (t && !tags.includes(t) && tags.length < 8) onChange([...tags, t]);
    setV('');
  };
  return (
    <div>
      <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
        {tags.map((t) => <span key={t} className="tag-chip">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>×</button></span>)}
      </div>
      <input className="input" placeholder="Add tag + Enter" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }} onBlur={add} />
    </div>
  );
}

export default function ProjectsPanel({ projects, onChange }) {
  const [open, setOpen] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);
  const [overIdx, setOverIdx] = useState(null);

  const update = (i, patch) => onChange(projects.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const move = (from, to) => {
    if (to < 0 || to >= projects.length || from === to) return;
    const next = [...projects];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
    if (open === from) setOpen(to);
  };
  const remove = (i) => { onChange(projects.filter((_, j) => j !== i)); setOpen(null); };
  const featuredCount = projects.filter((p) => p.featured && p.visible).length;

  return (
    <div>
      <div className="row between" style={{ marginBottom: 10 }}>
        <span className="hint">{featuredCount} featured · drag ⋮⋮ to reorder</span>
        <button className="btn btn-ghost btn-sm" onClick={() => { onChange([blankProject(), ...projects]); setOpen(0); }}>+ Custom project</button>
      </div>
      {projects.length === 0 && <div className="empty"><p className="h3">No projects yet</p><p>Add a custom project — e.g. a private or client project.</p></div>}
      {projects.map((p, i) => (
        <div key={p._id || `new-${i}`}
          className={`proj-item ${dragIdx === i ? 'dragging' : ''} ${overIdx === i && dragIdx !== i ? 'drag-over' : ''} ${!p.visible ? 'hidden-proj' : ''}`}
          draggable onDragStart={(e) => { setDragIdx(i); e.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={(e) => { e.preventDefault(); setOverIdx(i); }} onDragLeave={() => setOverIdx(null)}
          onDrop={(e) => { e.preventDefault(); move(dragIdx, i); setDragIdx(null); setOverIdx(null); }} onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}>
          <div className="proj-head">
            <span className="drag-handle" aria-hidden="true">⋮⋮</span>
            <div className="proj-title" title={p.title}>
              {p.title}
              {p.missing && <span className="badge badge-red" style={{ marginLeft: 6 }}>deleted on GitHub</span>}
              {p.repoId === null && <span className="badge" style={{ marginLeft: 6 }}>custom</span>}
              {p.lowConfidence && !p.isEdited && <span className="badge badge-amber" style={{ marginLeft: 6 }} title="No/short/non-English README">low confidence</span>}
            </div>
            <button className={`icon-btn ${p.featured ? 'on' : ''}`} title={p.featured ? 'Featured' : 'Not featured'} aria-label="Toggle featured" onClick={() => update(i, { featured: !p.featured })}>★</button>
            <button className={`icon-btn ${p.visible ? 'on' : ''}`} title={p.visible ? 'Visible' : 'Hidden'} aria-label={p.visible ? 'Hide project' : 'Show project'} onClick={() => update(i, { visible: !p.visible })}>{p.visible ? '👁' : '⦸'}</button>
            <button className="icon-btn" aria-label="Move up" onClick={() => move(i, i - 1)}>↑</button>
            <button className="icon-btn" aria-label="Move down" onClick={() => move(i, i + 1)}>↓</button>
            <button className="icon-btn" aria-expanded={open === i} aria-label="Edit project" onClick={() => setOpen(open === i ? null : i)}>{open === i ? '▴' : '▾'}</button>
          </div>
          {open === i && (
            <div className="proj-body">
              <Field label="Title" id={`pt-${i}`} error={!p.title.trim() ? 'Title is required' : null}><input id={`pt-${i}`} className="input" value={p.title} maxLength={100} onChange={(e) => update(i, { title: e.target.value })} /></Field>
              <Field label={`Description (${p.description.length}/220)`} id={`pd-${i}`} hint={p.aiSource && p.aiSource !== 'manual' ? `Written by ${p.aiSource}. Editing locks it from sync.` : undefined} error={p.description.length > 220 ? 'Keep it under 220 characters' : null}>
                <textarea id={`pd-${i}`} className="textarea" value={p.description} onChange={(e) => update(i, { description: e.target.value, isEdited: true })} />
              </Field>
              <Field label="Tech tags"><TagInput tags={p.tags} onChange={(tags) => update(i, { tags })} /></Field>
              <Field label="Live URL" id={`pl-${i}`} error={urlError(p.liveUrl)}><input id={`pl-${i}`} className="input" placeholder="https://" value={p.liveUrl} onChange={(e) => update(i, { liveUrl: e.target.value })} /></Field>
              <Field label="Repository URL" id={`pr-${i}`} error={urlError(p.repoUrl)}><input id={`pr-${i}`} className="input" placeholder="https://github.com/…" value={p.repoUrl} onChange={(e) => update(i, { repoUrl: e.target.value })} /></Field>
              {p.repoId === null && <button className="btn btn-danger btn-sm" onClick={() => remove(i)}>Delete custom project</button>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
