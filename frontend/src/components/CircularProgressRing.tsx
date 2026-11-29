import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';

interface CircularProgressRingProps {
  gpa: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  accuracyScore: number;
  summaryText: string;
}

export const CircularProgressRing: React.FC<CircularProgressRingProps> = ({
  gpa,
  riskLevel,
  accuracyScore,
  summaryText,
}) => {
  const size = 204;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, gpa / 4.0));
  const strokeDashoffset = circumference * (1 - ratio);

  const RiskIcon = riskLevel === 'Low' ? CheckCircle2 : riskLevel === 'Medium' ? AlertTriangle : ShieldAlert;
  const riskColors =
    riskLevel === 'Low'
      ? 'text-[#065F46] bg-emerald-50 border-emerald-200'
      : riskLevel === 'Medium'
        ? 'text-amber-800 bg-amber-50 border-amber-200'
        : 'text-rose-800 bg-rose-50 border-rose-200';

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id="gpaRingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#065F46" />
              <stop offset="100%" stopColor="#B57C8E" />
            </linearGradient>
          </defs>

          {/* Subtle Beige/Rose Base Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#F5EFE6"
            strokeWidth={strokeWidth}
          />

          {/* Secondary Dusty Rose Halo Accent */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#B57C8E"
            strokeOpacity={0.22}
            strokeWidth={strokeWidth}
          />

          {/* Active Emerald -> Dusty Rose Progress Arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="url(#gpaRingGradient)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
          <span className="font-mono-tabular text-3xl font-bold tracking-tight text-[#065F46]">
            {gpa.toFixed(2)}
          </span>
          <span className="font-mono-tabular text-xs font-medium text-[#B57C8E] mt-0.5">/ 4.00</span>
        </div>
      </div>

      <h3 className="mt-4 text-sm font-bold tracking-wider text-slate-900">PREDICTED GPA</h3>

      <div className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${riskColors}`}>
        <RiskIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{riskLevel} Risk</span>
      </div>

      <p className="mt-3 max-w-[240px] text-xs leading-relaxed text-slate-600">{summaryText}</p>
      <p className="mt-1.5 font-mono-tabular text-[11px] text-slate-400">
        Model confidence · {accuracyScore.toFixed(1)}%
      </p>
    </div>
  );
};
