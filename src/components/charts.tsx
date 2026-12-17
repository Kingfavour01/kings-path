"use client";

export interface Point {
  label: string;
  value: number;
}

/** Single-series vertical bar chart. Pure SVG, responsive, accessible table fallback via title. */
export function BarChart({ data, height = 180, color = "#d97b32", target, unit = "XP", maxLabels = 8 }: { data: Point[]; height?: number; color?: string; target?: number; unit?: string; maxLabels?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value), target ?? 0);
  const width = 720;
  const padBottom = 26;
  const padTop = 12;
  const innerH = height - padBottom - padTop;
  const slot = width / Math.max(1, data.length);
  const barW = Math.max(3, Math.min(34, slot * 0.62));
  const step = Math.max(1, Math.ceil(data.length / maxLabels));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`Bar chart: ${data.map((d) => `${d.label} ${d.value} ${unit}`).join(", ")}`}>
      {target !== undefined && target > 0 && (
        <g>
          <line x1={0} x2={width} y1={padTop + innerH - (target / max) * innerH} y2={padTop + innerH - (target / max) * innerH} stroke="var(--color-gold)" strokeDasharray="5 5" strokeWidth={1.2} />
          <text x={width - 4} y={padTop + innerH - (target / max) * innerH - 5} textAnchor="end" fontSize={12} fill="var(--color-gold)">
            target {target}
          </text>
        </g>
      )}
      <line x1={0} x2={width} y1={padTop + innerH} y2={padTop + innerH} stroke="var(--color-line)" strokeWidth={1} />
      {data.map((d, i) => {
        const h = (d.value / max) * innerH;
        const x = i * slot + (slot - barW) / 2;
        const y = padTop + innerH - h;
        return (
          <g key={`${d.label}-${i}`}>
            <title>{`${d.label}: ${d.value} ${unit}`}</title>
            <rect x={x} y={y} width={barW} height={Math.max(d.value > 0 ? 2 : 0, h)} rx={Math.min(4, barW / 2)} fill={color} opacity={d.value > 0 ? 0.92 : 0} />
            {i % step === 0 && (
              <text x={i * slot + slot / 2} y={height - 8} textAnchor="middle" fontSize={12} fill="var(--color-muted)">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Single-series cumulative line chart with soft area fill. */
export function LineChart({ data, height = 180, color = "var(--color-gold)", unit = "XP" }: { data: Point[]; height?: number; color?: string; unit?: string }) {
  const width = 720;
  const padL = 44;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const max = Math.max(1, ...data.map((d) => d.value));
  const n = Math.max(1, data.length - 1);
  const pts = data.map((d, i) => ({ x: padL + (i / n) * innerW, y: padT + innerH - (d.value / max) * innerH }));
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${path} L${padL + innerW},${padT + innerH} L${padL},${padT + innerH} Z`;
  const ticks = [0, 0.5, 1];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`Cumulative ${unit} line: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
      {ticks.map((t) => {
        const y = padT + innerH - t * innerH;
        return (
          <g key={t}>
            <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="var(--color-line)" strokeWidth={1} />
            <text x={padL - 6} y={y + 4} textAnchor="end" fontSize={12} fill="var(--color-faint)">
              {Math.round(max * t)}
            </text>
          </g>
        );
      })}
      <path d={area} fill={color} opacity={0.1} />
      <path d={path} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.length > 0 && <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={4} fill={color} />}
      {data.length > 0 && (
        <>
          <text x={padL} y={height - 8} fontSize={12} fill="var(--color-muted)">
            {data[0].label}
          </text>
          <text x={width - padR} y={height - 8} textAnchor="end" fontSize={12} fill="var(--color-muted)">
            {data[data.length - 1].label}
          </text>
        </>
      )}
    </svg>
  );
}

/** Consistency heatmap: columns are weeks, rows are weekdays (Mon..Sun). */
export function Heatmap({ data, timezone }: { data: { date: string; xp: number }[]; timezone: string }) {
  const max = Math.max(1, ...data.map((d) => d.xp));
  const level = (xp: number) => {
    if (xp <= 0) return 0;
    const r = xp / max;
    if (r < 0.25) return 1;
    if (r < 0.5) return 2;
    if (r < 0.75) return 3;
    return 4;
  };
  const colors = ["#241c12", "#3d2c17", "#6f4a1f", "#a5712d", "#d9a456"];
  // Group the trailing 84 days into columns by Monday-start week using the date string (already local dates).
  const cells: { date: string; xp: number; col: number; row: number }[] = [];
  if (data.length > 0) {
    const first = new Date(`${data[0].date}T00:00:00Z`);
    const firstDow = (first.getUTCDay() + 6) % 7; // Mon=0
    data.forEach((d, i) => {
      const idx = i + firstDow;
      cells.push({ ...d, col: Math.floor(idx / 7), row: idx % 7 });
    });
  }
  const cols = cells.length > 0 ? cells[cells.length - 1].col + 1 : 0;
  const totalXp = data.reduce((sum, d) => sum + d.xp, 0);
  const activeDays = data.filter((d) => d.xp > 0).length;
  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div
          className="grid w-max grid-flow-col gap-1"
          style={{ gridTemplateRows: "repeat(7, minmax(0, 1fr))" }}
          role="img"
          aria-label={`Activity heatmap for the last 12 weeks: ${activeDays} active days, ${totalXp} XP total. Daily totals are listed below.`}
        >
          {Array.from({ length: cols * 7 }).map((_, i) => {
            const col = Math.floor(i / 7);
            const row = i % 7;
            const cell = cells.find((c) => c.col === col && c.row === row);
            return (
              <div
                key={cell?.date ?? `${col}-${row}`}
                title={cell ? `${cell.date}: ${cell.xp} XP` : ""}
                className="h-3.5 w-3.5 rounded-[3px] sm:h-4 sm:w-4"
                style={{ background: cell ? colors[level(cell.xp)] : "transparent", outline: cell && cell.xp > 0 ? "1px solid rgba(255,255,255,0.04)" : "none" }}
              />
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-faint">
        <span>12 weeks ago</span>
        <span className="flex items-center gap-1">
          Less {colors.map((c) => <span key={c} className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: c }} />)} More
        </span>
        <span>Today ({timezone})</span>
      </div>
      <details className="mt-3 text-xs text-faint">
        <summary className="cursor-pointer select-none py-1 hover:text-muted">Daily totals ({activeDays} active days, {totalXp} XP)</summary>
        <ul className="mt-2 grid max-h-52 grid-cols-2 gap-x-5 gap-y-1 overflow-y-auto pr-1 sm:grid-cols-3">
          {data.map((d) => (
            <li key={d.date} className={`flex justify-between gap-2 border-b border-line/40 py-0.5 ${d.xp === 0 ? "opacity-60" : ""}`}>
              <span>{d.date}</span>
              <span className={d.xp > 0 ? "text-ink" : ""}>{d.xp} XP</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
