import type { ReactNode } from 'react';
import clsx from 'clsx';

interface StatCardProps {
  title: string;
  value: ReactNode;
  subtitle?: string;
  icon: ReactNode;
  iconBg?: string;
  trend?: { value: string; positive?: boolean };
  className?: string;
  loading?: boolean;
}

export default function StatCard({
  title, value, subtitle, icon, iconBg = 'bg-blue-500/20',
  trend, className, loading
}: StatCardProps) {
  return (
    <div className={clsx('card p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">{title}</p>
          {loading ? (
            <div className="h-7 w-24 bg-slate-700 rounded animate-pulse" />
          ) : (
            <div className="text-2xl font-bold text-slate-100 leading-none">{value}</div>
          )}
          {subtitle && (
            <p className="text-xs text-slate-500 mt-1.5 truncate">{subtitle}</p>
          )}
          {trend && (
            <div className={clsx(
              'inline-flex items-center gap-1 mt-2 text-xs font-medium',
              trend.positive ? 'text-emerald-400' : 'text-red-400'
            )}>
              <span>{trend.value}</span>
            </div>
          )}
        </div>
        <div className={clsx('p-2.5 rounded-xl flex-shrink-0', iconBg)}>
          {icon}
        </div>
      </div>
    </div>
  );
}

