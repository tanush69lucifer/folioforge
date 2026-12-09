'use client';
import { TEMPLATE_INFO } from '@/lib/sample';

const ACCENTS = ['#4F46E5', '#A3E635', '#22C55E', '#06B6D4', '#F97316', '#EC4899', '#EAB308', '#EF4444', '#8B5CF6', '#0EA5E9'];

export default function ThemePanel({ templateId, theme, onTemplate, onTheme }) {
  return (
    <div>
      <label className="label">Template</label>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 18 }}>
        {TEMPLATE_INFO.map((t) => (
          <button key={t.key} className={`card ${templateId === t.key ? 'sel' : ''}`} onClick={() => onTemplate(t.key)}
            style={{ padding: 10, cursor: 'pointer', textAlign: 'left', borderColor: templateId === t.key ? 'var(--lime)' : undefined }} aria-pressed={templateId === t.key}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{t.name}</div>
            <div className="hint" style={{ fontSize: 11.5 }}>{t.blurb}</div>
          </button>
        ))}
      </div>
      <label className="label">Accent colour</label>
      <div className="swatches" style={{ marginBottom: 10 }}>
        {ACCENTS.map((c) => <button key={c} className={`swatch ${theme.accent.toUpperCase() === c ? 'sel' : ''}`} style={{ background: c }} aria-label={`Accent ${c}`} onClick={() => onTheme({ accent: c })} />)}
        <label className="swatch" style={{ background: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)', position: 'relative' }} title="Custom colour">
          <input type="color" value={theme.accent} onChange={(e) => onTheme({ accent: e.target.value.toUpperCase() })} style={{ opacity: 0, position: 'absolute', inset: 0, cursor: 'pointer' }} aria-label="Custom accent colour" />
        </label>
      </div>
      <div className="hint mono" style={{ marginBottom: 18 }}>{theme.accent}</div>
      <label className="label">Mode</label>
      <div className="seg" style={{ marginBottom: 18 }}>
        {['light', 'dark'].map((m) => <button key={m} className={theme.mode === m ? 'on' : ''} onClick={() => onTheme({ mode: m })}>{m === 'light' ? '☀ Light' : '☾ Dark'}</button>)}
      </div>
      <label className="label">Font pair</label>
      <div className="seg">
        {[['modern', 'Modern'], ['classic', 'Classic serif'], ['mono', 'Mono']].map(([k, l]) => <button key={k} className={theme.fontPair === k ? 'on' : ''} onClick={() => onTheme({ fontPair: k })}>{l}</button>)}
      </div>
    </div>
  );
}
