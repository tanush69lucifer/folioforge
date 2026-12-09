import { langColor } from '@/lib/format';

/** Language donut (pure SVG, SSR-safe). data: [{ name, pct }] */
export default function Donut({ data = [], size = 160, stroke = 22, label = 'Languages', textColor = 'currentColor' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const total = data.reduce((s, d) => s + d.pct, 0) || 1;
  return (
    <figure className="donut" style={{ margin: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${data.map((d) => `${d.name} ${d.pct}%`).join(', ')}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(127,127,127,.15)" strokeWidth={stroke} />
        {data.map((d, i) => {
          const len = (d.pct / total) * c;
          const el = (
            <circle key={d.name} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={langColor(d.name, i)} strokeWidth={stroke}
              strokeDasharray={`${Math.max(len - 2, 0)} ${c - Math.max(len - 2, 0)}`} strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          );
          offset += len;
          return el;
        })}
        <text x="50%" y="48%" textAnchor="middle" fontSize="22" fontWeight="800" fill={textColor}>{data.length ? `${Math.round(data[0].pct)}%` : '—'}</text>
        <text x="50%" y="62%" textAnchor="middle" fontSize="11" fill={textColor} opacity=".7">{data[0]?.name || 'No data'}</text>
      </svg>
    </figure>
  );
}

export function Legend({ data = [] }) {
  return (
    <ul className="legend">
      {data.map((d, i) => (
        <li key={d.name}>
          <span className="legend-dot" style={{ background: langColor(d.name, i) }} />
          <span>{d.name}</span>
          <span className="legend-pct">{d.pct}%</span>
        </li>
      ))}
    </ul>
  );
}
