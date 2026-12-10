import clsx from 'clsx';
import { getRiskBgClass, getRiskTextClass, probabilityToPercent } from '../../utils';
import type { RiskLevel } from '../../types';

interface RiskBadgeProps {
  level: RiskLevel;
  probability?: number;
  size?: 'sm' | 'md' | 'lg';
}

export function RiskBadge({ level, probability, size = 'md' }: RiskBadgeProps) {
  return (
    <span className={clsx(
      'inline-flex items-center gap-1.5 font-semibold rounded-full border',
      getRiskBgClass(level),
      size === 'sm' && 'text-xs px-2 py-0.5',
      size === 'md' && 'text-sm px-3 py-1',
      size === 'lg' && 'text-base px-4 py-1.5',
    )}>
      <RiskDot level={level} />
      {level}
      {probability !== undefined && (
        <span className="opacity-70">({probabilityToPercent(probability)})</span>
      )}
    </span>
  );
}

function RiskDot({ level }: { level: RiskLevel }) {
  return (
    <span className={clsx(
      'w-1.5 h-1.5 rounded-full flex-shrink-0',
      level === 'Low' && 'bg-emerald-400',
      level === 'Moderate' && 'bg-yellow-400',
      level === 'High' && 'bg-orange-400',
      level === 'Very High' && 'bg-red-400',
    )} />
  );
}

interface RiskGaugeProps {
  probability: number;
  level: RiskLevel;
  label?: string;
}

export function RiskGauge({ probability, level, label }: RiskGaugeProps) {
  const percent = Math.round(probability * 100);
  const circumference = 2 * Math.PI * 42;
  const dash = (percent / 100) * circumference;
  const gap = circumference - dash;

  const strokeColor =
    level === 'Low' ? '#10b981' :
    level === 'Moderate' ? '#f59e0b' :
    level === 'High' ? '#f97316' :
    '#ef4444';

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-28 h-28">
        <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50" cy="50" r="42"
            fill="none" stroke="var(--hz-gauge-track, #1e293b)" strokeWidth="10"
          />
          <circle
            cx="50" cy="50" r="42"
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${gap}`}
            style={{ transition: 'stroke-dasharray 0.8s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-slate-100">{percent}%</span>
          <span className="text-[10px] text-slate-400 uppercase tracking-wider">Risk</span>
        </div>
      </div>
      <div className="text-center">
        <RiskBadge level={level} size="md" />
        {label && <p className="text-xs text-slate-500 mt-1">{label}</p>}
      </div>
    </div>
  );
}

interface RiskBarProps {
  probability: number;
  level: RiskLevel;
  label: string;
}

export function RiskBar({ probability, level, label }: RiskBarProps) {
  const percent = Math.round(probability * 100);
  const colorClass =
    level === 'Low' ? 'bg-emerald-500' :
    level === 'Moderate' ? 'bg-yellow-500' :
    level === 'High' ? 'bg-orange-500' :
    'bg-red-500';

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-center">
        <span className="text-sm text-slate-300">{label}</span>
        <span className={clsx('text-sm font-semibold', getRiskTextClass(level))}>{percent}%</span>
      </div>
      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all duration-700', colorClass)}
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-slate-600">
        <span>0% Low</span>
        <span className={getRiskTextClass(level)}>{level}</span>
        <span>100% Very High</span>
      </div>
    </div>
  );
}

