import type { S } from "../api/client";

/** Ratio of observed to expected reports per month, with year-resampled 95% intervals. Baseline = 1 (flat). */
export default function SeasonalityChart({ months }: { months: S["MonthRow"][] }) {
  const W = 720, H = 260, padL = 36, padB = 28, padT = 12;
  const maxV = Math.max(1.2, ...months.map((m) => m.ratio_ci95[1])) * 1.05;
  const y = (v: number) => padT + (1 - v / maxV) * (H - padT - padB);
  const bw = (W - padL) / 12;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Seasonality: observed over expected reports by month with 95% intervals">
      <line x1={padL} x2={W} y1={y(1)} y2={y(1)} stroke="#7D7F85" strokeDasharray="3 4" />
      <text x={0} y={y(1) + 4} fill="#7D7F85" fontSize="11" fontFamily="Spline Sans Mono">1.0</text>
      {months.map((m, i) => {
        const x = padL + i * bw + bw / 2;
        const distinct = m.ratio_ci95[0] > 1 || m.ratio_ci95[1] < 1;
        const col = distinct ? "#F2F2F0" : "#7D7F85";
        return (
          <g key={m.month}>
            <line x1={x} x2={x} y1={y(m.ratio_ci95[0])} y2={y(m.ratio_ci95[1])} stroke={col} />
            <line x1={x - 5} x2={x + 5} y1={y(m.ratio_ci95[0])} y2={y(m.ratio_ci95[0])} stroke={col} />
            <line x1={x - 5} x2={x + 5} y1={y(m.ratio_ci95[1])} y2={y(m.ratio_ci95[1])} stroke={col} />
            <circle cx={x} cy={y(m.ratio)} r={4} fill={col}><title>{`${m.name}: ${m.ratio} (95% ${m.ratio_ci95[0]}–${m.ratio_ci95[1]})`}</title></circle>
            <text x={x} y={H - 8} textAnchor="middle" fill="#B8B9BE" fontSize="11" fontFamily="Spline Sans Mono">{m.name.toUpperCase()}</text>
          </g>
        );
      })}
    </svg>
  );
}
