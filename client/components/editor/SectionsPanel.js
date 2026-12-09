'use client';

const TYPES = [
  ['EXPERIENCE', 'Experience', ['Role', 'Company', 'Period']],
  ['EDUCATION', 'Education', ['Degree', 'Institution', 'Years']],
  ['ACHIEVEMENT', 'Achievements', ['Achievement', 'Event / issuer', 'Year']],
  ['SKILLS', 'Skills', ['Skill']],
  ['LINKS', 'Social links', ['Label', null, null, 'URL']],
];

export default function SectionsPanel({ sections, onChange }) {
  const get = (type) => sections.find((s) => s.type === type);
  const setSection = (type, items) => {
    const exists = get(type);
    const label = TYPES.find((t) => t[0] === type)[1];
    if (exists) onChange(sections.map((s) => (s.type === type ? { ...s, items } : s)));
    else onChange([...sections, { type, title: label, items }]);
  };
  return (
    <div>
      {TYPES.map(([type, label, fields]) => {
        const items = get(type)?.items || [];
        const upd = (i, patch) => setSection(type, items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
        return (
          <div key={type} className="card" style={{ padding: 14, marginBottom: 12 }}>
            <div className="row between" style={{ marginBottom: items.length ? 10 : 0 }}>
              <h3 className="h3" style={{ fontSize: 15 }}>{label}</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setSection(type, [...items, { title: '', subtitle: '', period: '', description: '', url: '' }])}>+ Add</button>
            </div>
            {items.map((it, i) => (
              <div key={i} style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 10 }}>
                <div className="row">
                  <input className="input" aria-label={fields[0]} placeholder={fields[0]} value={it.title} onChange={(e) => upd(i, { title: e.target.value })} />
                  <button className="icon-btn" aria-label={`Remove ${label} item`} onClick={() => setSection(type, items.filter((_, j) => j !== i))}>✕</button>
                </div>
                {fields[1] && (
                  <div className="row" style={{ marginTop: 6 }}>
                    <input className="input" aria-label={fields[1]} placeholder={fields[1]} value={it.subtitle} onChange={(e) => upd(i, { subtitle: e.target.value })} />
                    <input className="input" aria-label={fields[2]} placeholder={fields[2]} style={{ maxWidth: 130 }} value={it.period} onChange={(e) => upd(i, { period: e.target.value })} />
                  </div>
                )}
                {fields[3] && <input className={`input ${it.url && !/^https?:\/\//.test(it.url) ? 'invalid' : ''}`} aria-label="URL" placeholder="https://" style={{ marginTop: 6 }} value={it.url} onChange={(e) => upd(i, { url: e.target.value })} />}
                {['EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT'].includes(type) && (
                  <textarea className="textarea" aria-label="Description" placeholder="One line about impact (optional)" style={{ marginTop: 6, minHeight: 60 }} value={it.description} onChange={(e) => upd(i, { description: e.target.value })} />
                )}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
