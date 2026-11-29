import React, { useState } from 'react';

export interface TrendPoint {
  label: string;
  gpa: number;
  isProjected?: boolean;
}

interface GpaTrendChartProps {
  points: TrendPoint[];
}

export const GpaTrendChart: React.FC<GpaTrendChartProps> = ({ points }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safePoints = points.length >= 2 ? points : [
    { label: 'Term 1', gpa: 3.25 },
    { label: 'Term 2', gpa: 3.45 },
    { label: 'Term 3', gpa: 3.68 },
    { label: 'Forecast', gpa: points[0]?.gpa ?? 3.85, isProjected: true },
  ];

  const width = 340;
  const height = 185;
  const padL = 34;
  const padR = 26;
  const padT = 26;
  const padB = 34;

  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const minGpa = 1.5;
  const maxGpa = 4.0;

  const coords = safePoints.map((pt, idx) => {
    const x = padL + (idx / Math.max(1, safePoints.length - 1)) * innerW;
    const clamped = Math.max(minGpa, Math.min(maxGpa, pt.gpa));
    const y = padT + (1 - (clamped - minGpa) / (maxGpa - minGpa)) * innerH;
    return { ...pt, x, y };
  });

  // Smooth Catmull-Rom-like cubic bezier path
  const buildSmoothPath = (pts: typeof coords) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(coords);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - padB).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padB).toFixed(1)} Z`;

  const lastPt = coords[coords.length - 1];
  const yTicks = [2.0, 3.0, 4.0];

  return (
    <div className="w-full rounded-2xl border border-slate-100 bg-white p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-slate-800">GPA Trajectory</span>
        <span className="font-mono-tabular text-xs font-semibold text-[#B57C8E]">
          Target {lastPt.gpa.toFixed(2)}
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible" role="img" aria-label="Smooth GPA trajectory chart">
        <defs>
          <linearGradient id="emeraldAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#065F46" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#065F46" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const ty = padT + (1 - (tick - minGpa) / (maxGpa - minGpa)) * innerH;
          return (
            <g key={tick}>
              <line x1={padL} y1={ty} x2={width - padR} y2={ty} stroke="#E2E8F0" strokeDasharray="3 3" strokeWidth="1" />
              <text x={padL - 8} y={ty + 3.5} textAnchor="end" className="fill-slate-400 text-[10px] font-mono-tabular">
                {tick.toFixed(1)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#emeraldAreaFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#065F46"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((pt, idx) => {
          const isLast = idx === coords.length - 1;
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={`${pt.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {isLast ? (
                <>
                  <circle cx={pt.x} cy={pt.y} r="9" fill="#B57C8E" fillOpacity="0.22" />
                  <circle cx={pt.x} cy={pt.y} r="5.5" fill="#B57C8E" stroke="#FFFFFF" strokeWidth="2" />
                  {/* Dusty Rose Data Point Badge */}
                  <rect
                    x={Math.min(width - 52, Math.max(padL, pt.x - 24))}
                    y={Math.max(2, pt.y - 28)}
                    width="48"
                    height="20"
                    rx="10"
                    fill="#B57C8E"
                  />
                  <text
                    x={Math.min(width - 28, Math.max(padL + 24, pt.x))}
                    y={Math.max(15, pt.y - 14.5)}
                    textAnchor="middle"
                    className="fill-white text-[10.5px] font-bold font-mono-tabular"
                  >
                    {pt.gpa.toFixed(2)}
                  </text>
                </>
              ) : (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 5 : 3.8}
                  fill="#065F46"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              )}

              {isHovered && !isLast && (
                <g>
                  <rect x={pt.x - 21} y={pt.y - 25} width="42" height="18" rx="6" fill="#065F46" />
                  <text x={pt.x} y={pt.y - 13} textAnchor="middle" className="fill-white text-[10px] font-semibold font-mono-tabular">
                    {pt.gpa.toFixed(2)}
                  </text>
                </g>
              )}

              <text
                x={pt.x}
                y={height - 10}
                textAnchor="middle"
                className={`text-[10px] ${isLast ? 'fill-[#B57C8E] font-semibold' : 'fill-slate-500'}`}
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
