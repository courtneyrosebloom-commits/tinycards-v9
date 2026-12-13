interface SeriesPoint {
  x: number; // 0..1 normalized position
  y: number; // 0..1 normalized height
  label?: string;
}

interface LineChartProps {
  points: SeriesPoint[];
  color: string; // tailwind-friendly hex, e.g. '#10b981'
  fill?: boolean;
  height?: number;
  yLabel?: string;
}

/** Minimal responsive SVG line/area chart (no chart library). */
export function LineChart({ points, color, fill = true, height = 140, yLabel }: LineChartProps) {
  const w = 300;
  const h = height;
  const pad = 6;
  if (points.length === 0) {
    return (
      <div className="h-32 flex items-center justify-center text-xs text-slate-400">
        Not enough data yet — study a few cards first.
      </div>
    );
  }
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${pad + p.x * (w - pad * 2)} ${h - pad - p.y * (h - pad * 2)}`)
    .join(' ');
  const area = `${path} L ${pad + points[points.length - 1].x * (w - pad * 2)} ${h - pad} L ${pad + points[0].x * (w - pad * 2)} ${h - pad} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={yLabel || 'chart'}>
      {fill && <path d={area} fill={color} opacity={0.12} />}
      <path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle
          key={i}
          cx={pad + p.x * (w - pad * 2)}
          cy={h - pad - p.y * (h - pad * 2)}
          r={2.5}
          fill={color}
          opacity={0.9}
        />
      ))}
    </svg>
  );
}

interface BarChartProps {
  bars: { label: string; value: number }[];
  color: string;
  height?: number;
}

/** Minimal responsive SVG bar chart for the due-soon forecast. */
export function BarChart({ bars, color, height = 120 }: BarChartProps) {
  const w = 300;
  const h = height;
  const pad = 6;
  const max = Math.max(1, ...bars.map((b) => b.value));
  if (bars.length === 0) {
    return <div className="h-24 flex items-center justify-center text-xs text-slate-400">Nothing due soon.</div>;
  }
  const bw = (w - pad * 2) / bars.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="due forecast">
      {bars.map((b, i) => {
        const bh = Math.max(2, (b.value / max) * (h - pad * 2 - 14));
        return (
          <g key={i}>
            <rect
              x={pad + i * bw + 2}
              y={h - pad - 14 - bh}
              width={bw - 4}
              height={bh}
              rx={3}
              fill={color}
              opacity={0.85}
            />
            <text x={pad + i * bw + bw / 2} y={h - pad - 2} textAnchor="middle" fontSize={9} fill="#94a3b8" fontWeight="600">
              {b.label}
            </text>
            <text
              x={pad + i * bw + bw / 2}
              y={h - pad - 18 - bh}
              textAnchor="middle"
              fontSize={9}
              fill="#475569"
              fontWeight="700"
            >
              {b.value > 0 ? b.value : ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
