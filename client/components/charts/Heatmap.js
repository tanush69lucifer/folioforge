/** GitHub-style contribution heatmap (pure SVG). contributions: { total, weeks: [[{date,count}]] } */
export default function Heatmap({ contributions, accent = '#A3E635', empty = 'rgba(127,127,127,.16)', cell = 11, gap = 3 }) {
  if (!contributions?.weeks?.length) return null;
  const weeks = contributions.weeks.slice(-53);
  const max = Math.max(1, ...weeks.flat().map((d) => d.count));
  const level = (n) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const opac = [0, 0.3, 0.55, 0.8, 1];
  const w = weeks.length * (cell + gap);
  const h = 7 * (cell + gap);
  return (
    <div className="heatmap" style={{ overflowX: 'auto' }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${contributions.total} contributions in the last year`} style={{ display: 'block', maxWidth: 'none' }}>
        {weeks.map((days, wi) =>
          days.map((d, di) => {
            const l = level(d.count);
            return (
              <rect key={d.date} x={wi * (cell + gap)} y={di * (cell + gap)} width={cell} height={cell} rx="2.5"
                fill={l === 0 ? empty : accent} fillOpacity={l === 0 ? 1 : opac[l]}>
                <title>{`${d.count} contributions on ${d.date}`}</title>
              </rect>
            );
          })
        )}
      </svg>
    </div>
  );
}
