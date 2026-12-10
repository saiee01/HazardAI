import { useEffect, useState, useCallback } from 'react';
import { Cpu, Flame, Mountain, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';

export default function ModelManagement() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadModels = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminModels();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load model metadata');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  const renderModelCard = (title: string, info: any, icon: React.ReactNode) => {
    const meta = info?.metadata;
    const metrics = meta?.metrics || {};
    return (
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {icon}
            <div>
              <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
              <p className="text-[11px] text-slate-400">{meta?.model_name || info?.model_type}</p>
            </div>
          </div>
          {info?.loaded ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <CheckCircle2 size={13} /> Loaded
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/30">
              <XCircle size={13} /> Unavailable
            </span>
          )}
        </div>

        {info?.error && <ErrorMessage message={info.error} />}

        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between py-1 border-b border-slate-800">
            <span className="text-slate-400">Model Version</span>
            <span className="text-slate-200 font-mono">{meta?.model_version || '—'}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-800">
            <span className="text-slate-400">Algorithm</span>
            <span className="text-slate-200">{meta?.algorithm || info?.model_type}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-800">
            <span className="text-slate-400">Training Scope</span>
            <span className="text-slate-200 text-right max-w-xs">{meta?.training_scope || '—'}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-800">
            <span className="text-slate-400">Artifact Path</span>
            <span className="text-slate-400 font-mono text-[10px] truncate max-w-xs">{info?.model_path}</span>
          </div>
        </div>

        {Object.keys(metrics).length > 0 && (
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
              Verified Evaluation Metrics
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {Object.entries(metrics)
                .filter(([, v]) => typeof v === 'number')
                .map(([k, v]) => (
                  <div key={k} className="p-2 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{k.replace(/_/g, ' ')}</div>
                    <div className="font-mono font-bold text-slate-200">{(Number(v) * 100).toFixed(2)}%</div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Model Management"
        subtitle="Model loading status, versions, and verified evaluation metrics"
        icon={<Cpu size={22} className="text-purple-400" />}
        actions={
          <button onClick={loadModels} disabled={loading} className="btn-secondary flex items-center gap-2 text-xs">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error && <ErrorMessage message={error} onRetry={loadModels} />}

      {loading ? (
        <div className="card p-10 flex justify-center">
          <LoadingSpinner size="md" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {renderModelCard('Wildfire Prediction Model', data?.wildfire, <Flame size={20} className="text-orange-400" />)}
          {renderModelCard('Landslide Prediction Model', data?.landslide, <Mountain size={20} className="text-blue-400" />)}
        </div>
      )}
    </div>
  );
}
