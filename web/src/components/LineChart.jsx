import React, { useMemo, useRef, useState } from 'react';

// Minimal single-series SVG line chart following the dataviz mark specs:
// 2px round-capped line, ≥8px markers with a 2px surface ring, hairline solid
// gridlines, ~10% area wash, muted text tokens, optional reference line,
// crosshair + tooltip hover layer. Single series → no legend (title names it).
export default function LineChart({
  points,            // [{x: 'YYYY-MM-DD', y: number}]
  refLine,           // optional {value, label}
  color = 'var(--series-1)',
  height = 180,
  unit = '',
  formatValue = (v) => Math.round(v).toLocaleString(),
}) {
  const wrapRef = useRef(null);
  const [hover, setHover] = useState(null); // index
  const width = 520;
  const pad = { top: 12, right: 12, bottom: 24, left: 44 };

  const { xs, ys, ticks, path, area } = useMemo(() => {
    const n = points.length;
    const values = points.map((p) => p.y);
    const lo = Math.min(...values, refLine ? refLine.value : Infinity);
    const hi = Math.max(...values, refLine ? refLine.value : -Infinity);
    const span = hi - lo || 1;
    const yMin = lo - span * 0.15;
    const yMax = hi + span * 0.15;

    const X = (i) => pad.left + (n === 1 ? 0.5 : i / (n - 1)) * (width - pad.left - pad.right);
    const Y = (v) => pad.top + (1 - (v - yMin) / (yMax - yMin)) * (height - pad.top - pad.bottom);

    const xs = points.map((_, i) => X(i));
    const ys = values.map(Y);

    // Clean tick values: 3 gridlines at rounded numbers.
    const step = niceStep((yMax - yMin) / 3);
    const first = Math.ceil(yMin / step) * step;
    const ticks = [];
    for (let v = first; v <= yMax; v += step) ticks.push({ v, y: Y(v) });

    const path = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x},${ys[i]}`).join(' ');
    const baseY = height - pad.bottom;
    const area = n > 1 ? `${path} L${xs[n - 1]},${baseY} L${xs[0]},${baseY} Z` : '';

    return { xs, ys, ticks, path, area, Y };
  }, [points, refLine, height]);

  if (points.length === 0) {
    return <p className="sub">Not enough data yet — keep logging.</p>;
  }

  const refY = refLine
    ? (() => {
        const values = points.map((p) => p.y);
        const lo = Math.min(...values, refLine.value);
        const hi = Math.max(...values, refLine.value);
        const span = hi - lo || 1;
        const yMin = lo - span * 0.15;
        const yMax = hi + span * 0.15;
        return pad.top + (1 - (refLine.value - yMin) / (yMax - yMin)) * (height - pad.top - pad.bottom);
      })()
    : null;

  function onMove(e) {
    const rect = wrapRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    let best = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - px) < Math.abs(xs[best] - px)) best = i;
    setHover(best);
  }

  const fmtDate = (d) =>
    new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return (
    <div className="chart-wrap" ref={wrapRef} onMouseMove={onMove} onMouseLeave={() => setHover(null)}
         onTouchStart={(e) => onMove(e.touches[0])} onTouchMove={(e) => onMove(e.touches[0])}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {/* hairline gridlines + tick labels */}
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.left} x2={width - pad.right} y1={t.y} y2={t.y} stroke="var(--grid)" strokeWidth="1" />
            <text x={pad.left - 6} y={t.y + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">
              {Math.round(t.v).toLocaleString()}
            </text>
          </g>
        ))}

        {/* reference line (e.g. daily target) with a direct label */}
        {refLine && (
          <g>
            <line x1={pad.left} x2={width - pad.right} y1={refY} y2={refY} stroke="var(--baseline)" strokeWidth="1" />
            <text x={width - pad.right} y={refY - 5} textAnchor="end" fontSize="11" fill="var(--text-secondary)">
              {refLine.label}
            </text>
          </g>
        )}

        {/* area wash + line */}
        {area && <path d={area} fill={color} opacity="0.1" />}
        <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

        {/* crosshair */}
        {hover !== null && (
          <line x1={xs[hover]} x2={xs[hover]} y1={pad.top} y2={height - pad.bottom} stroke="var(--baseline)" strokeWidth="1" />
        )}

        {/* markers: surface ring keeps dots legible over the line */}
        {points.map((p, i) => {
          const active = hover === i;
          const last = i === points.length - 1;
          if (!active && !last && points.length > 14) return null;
          return (
            <circle key={i} cx={xs[i]} cy={ys[i]} r={active ? 5 : 4}
                    fill={color} stroke="var(--surface-1)" strokeWidth="2" />
          );
        })}

        {/* end label: value at the line's end (selective direct label) */}
        {hover === null && (
          <text x={Math.min(xs[xs.length - 1] + 8, width - 2)} y={ys[ys.length - 1] + 4}
                fontSize="11" fontWeight="700" fill="var(--text-primary)"
                textAnchor={xs[xs.length - 1] > width - 56 ? 'end' : 'start'}>
            {formatValue(points[points.length - 1].y)}
          </text>
        )}

        {/* x-axis: first & last date */}
        <text x={pad.left} y={height - 6} fontSize="11" fill="var(--text-muted)">{fmtDate(points[0].x)}</text>
        <text x={width - pad.right} y={height - 6} textAnchor="end" fontSize="11" fill="var(--text-muted)">
          {fmtDate(points[points.length - 1].x)}
        </text>
      </svg>

      {hover !== null && (
        <div className="chart-tip" style={{ left: `${(xs[hover] / width) * 100}%`, top: `${(ys[hover] / height) * 100}%` }}>
          {fmtDate(points[hover].x)} · <span className="v">{formatValue(points[hover].y)}{unit && ` ${unit}`}</span>
        </div>
      )}
    </div>
  );
}

function niceStep(raw) {
  const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}
