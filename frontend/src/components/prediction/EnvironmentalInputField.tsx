import type { ReactNode } from 'react';
import type { FieldOrigin } from '../../hooks/useEnvironmentalData';

interface EnvironmentalInputFieldProps {
  label: string;
  name: string;
  value: string;
  onChange: (name: string, rawValue: string) => void;
  error?: string;
  unit?: string;
  min?: number;
  max?: number;
  hint?: string;
  icon?: ReactNode;
  origin?: FieldOrigin;
  disabled?: boolean;
  placeholder?: string;
}

export default function EnvironmentalInputField({
  label,
  name,
  value,
  onChange,
  error,
  unit,
  min,
  max,
  hint,
  icon,
  origin,
  disabled = false,
  placeholder,
}: EnvironmentalInputFieldProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className="label flex items-center gap-1.5 mb-0">
          {icon}
          {label}
          {unit && <span className="text-slate-500 ml-0.5 normal-case">({unit})</span>}
        </label>
        {origin === 'auto' && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            Auto
          </span>
        )}
        {origin === 'manual' && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
            Manual
          </span>
        )}
        {origin === 'missing' && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-700/70 text-slate-400 border border-slate-600/50">
            Pending
          </span>
        )}
      </div>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step="any"
        disabled={disabled}
        placeholder={placeholder}
        onChange={e => onChange(name, e.target.value)}
        className={`input-field ${error ? 'border-red-500/70 focus:ring-red-500/50' : ''}`}
      />
      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
      {hint && !error && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}
