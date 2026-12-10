import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorMessageProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorMessage({ message, onRetry }: ErrorMessageProps) {
  return (
    <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">
      <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">Error</p>
        <p className="text-xs text-red-300/80 mt-0.5 break-words">{message}</p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex-shrink-0 p-1.5 rounded-lg hover:bg-red-500/20 transition-colors"
          title="Retry"
        >
          <RefreshCw size={14} />
        </button>
      )}
    </div>
  );
}

export function LoadingSpinner({ size = 'md', label }: { size?: 'sm' | 'md' | 'lg'; label?: string }) {
  const s = size === 'sm' ? 16 : size === 'lg' ? 32 : 22;
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        style={{ width: s, height: s }}
        className="rounded-full border-2 border-slate-700 border-t-blue-500 animate-spin"
      />
      {label && <p className="text-xs text-slate-400">{label}</p>}
    </div>
  );
}

export function EmptyState({ icon, title, description }: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
      {icon && <div className="text-slate-600">{icon}</div>}
      <p className="font-semibold text-slate-400">{title}</p>
      {description && <p className="text-sm text-slate-500 max-w-xs">{description}</p>}
    </div>
  );
}

