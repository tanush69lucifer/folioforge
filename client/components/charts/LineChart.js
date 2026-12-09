/** Small responsive line/area chart (pure SVG). points: [{ label, value }] */
export default function LineChart({ points = [], height = 180, color = '#A3E635', fill = true, yLabel = '' }) {
  const W = 600;
  const H = height;
  const pad = { l: 34, r: 10, t: 12, b: 24 };
  const max = Math.max(1, ...points.map((p) => p.value));
  const x = (i) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, points.length - 1);
  const y = (v) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = points.length ? `${path} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z` : '';
  const ticks = [0, Math.round(max / 2), max];
  const every = Math.ceil(points.length / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={`${yLabel} chart`} preserveAspectRatio="none" style={{ display: 'block' }}>
      <defs>
        <linearGradient id={`g-${color.replace('#', '')}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="rgba(154,163,181,.15)" />
          <text x={pad.l - 6} y={y(t) + 4} fontSize="10" textAnchor="end" fill="#9aa3b5">{t}</text>
        </g>
      ))}
      {fill && area && <path d={area} fill={`url(#g-${color.replace('#', '')})`} />}
      {path && <path d={path} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {points.map((p, i) => (i % every === 0 || i === points.length - 1 ? (
        <text key={p.label} x={x(i)} y={H - 6} fontSize="10" textAnchor="middle" fill="#9aa3b5">{p.label}</text>
      ) : null))}
    </svg>
  );
}

export function Bars({ items = [], color = '#818CF8' }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="bars">
      {items.map((i) => (
        <div key={i.label} style={{ marginBottom: 10 }}>
          <div className="row between" style={{ fontSize: 13, marginBottom: 4 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.label}</span>
            <span className="muted mono">{i.value}</span>
          </div>
          <div style={{ height: 8, background: 'rgba(154,163,181,.12)', borderRadius: 99 }}>
            <div style={{ width: `${(i.value / max) * 100}%`, height: '100%', background: color, borderRadius: 99 }} />
          </div>
        </div>
      ))}
    </div>
  );
}
