import { Settings as SettingsIcon, Server, Info, Globe, Database, Trash2 } from 'lucide-react';
import { useState } from 'react';
import PageHeader from '../common/PageHeader';
import { usePredictionHistory } from '../../hooks/usePredictionHistory';
import { useHealth } from '../../hooks/useHealth';
import { BASE_URL } from '../../services/api';

export default function Settings() {
  const { history, clear } = usePredictionHistory();
  const { health, loading, error, refetch } = useHealth();
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & System Diagnostics"
        subtitle="Operational parameters, model metadata, and backend integration status"
        icon={<SettingsIcon size={22} className="text-slate-400" />}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <Server size={15} className="text-blue-400" />
            FastAPI Backend Connection
          </h3>
          <div className="space-y-3">
            <div>
              <label className="label">Endpoint Base URL</label>
              <div className="input-field text-slate-300 font-mono text-xs bg-slate-900/80">{BASE_URL}</div>
              <p className="text-[10px] text-slate-500 mt-1">Configured through VITE_API_BASE_URL environment variable</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-700/40">
                <p className="text-slate-400">Server Health</p>
                <p className={`font-semibold mt-0.5 ${error ? 'text-red-400' : health?.status === 'ok' ? 'text-emerald-400' : 'text-yellow-400'}`}>
                  {loading ? 'Checking...' : error ? 'Offline' : health?.status === 'ok' ? 'Online' : 'Degraded'}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-700/40">
                <p className="text-slate-400">Active ML Models</p>
                <p className="font-semibold mt-0.5 text-slate-200">
                  {health ? `${[health.wildfire_model_loaded, health.landslide_model_loaded].filter(Boolean).length} / 2 operational` : '—'}
                </p>
              </div>
            </div>
            <button onClick={refetch} disabled={loading} className="btn-secondary text-sm w-full">
              {loading ? 'Checking...' : 'Ping Backend Health'}
            </button>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <Info size={15} className="text-purple-400" />
            Machine Learning Models
          </h3>
          <div className="space-y-2 text-xs">
            {[
              { label: 'Wildfire Prediction Model', value: health?.wildfire_model_type || '—', status: health?.wildfire_model_loaded },
              { label: 'Landslide Prediction Model', value: health?.landslide_model_type || '—', status: health?.landslide_model_loaded },
              { label: 'Geographic Training Scope', value: 'All India (v1.0.0-national)' },
              { label: 'Classifier Architecture', value: 'scikit-learn RandomForestClassifier' },
              { label: 'Backend Schema Version', value: '3.0.0' },
            ].map(item => (
              <div key={item.label} className="flex justify-between items-center py-2 border-b border-slate-700/30 last:border-0">
                <span className="text-slate-400">{item.label}</span>
                <div className="flex items-center gap-2">
                  {item.status !== undefined && (
                    <span className={`w-1.5 h-1.5 rounded-full ${item.status ? 'bg-emerald-500' : 'bg-red-500'}`} />
                  )}
                  <span className="text-slate-200 font-medium">{item.value}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <Globe size={15} className="text-green-400" />
            Geographic Scope & Boundary
          </h3>
          <div className="space-y-2 text-xs">
            {[
              { label: 'Operational Coverage', value: 'All India (28 States & 8 UTs)' },
              { label: 'Latitude Extent', value: '6.0° – 38.0° N' },
              { label: 'Longitude Extent', value: '68.0° – 98.0° E' },
              { label: 'Evacuation Routing Engine', value: 'OpenStreetMap Road Network (OSRM)' },
              { label: 'Terrain DEM Engine', value: 'Copernicus DEM 90m (3×3 Slope & Aspect)' },
              { label: 'Atmospheric & Rainfall Data', value: 'Open-Meteo Live Weather & 24h Precip' },
            ].map(item => (
              <div key={item.label} className="flex justify-between items-center py-2 border-b border-slate-700/30 last:border-0">
                <span className="text-slate-400">{item.label}</span>
                <span className="text-slate-200 font-medium">{item.value}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20">
            <p className="text-[10px] text-blue-300">
              Future regional expansion can register additional state bounds and custom trained weights without UI restructuring.
            </p>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <Database size={15} className="text-yellow-400" />
            Client Storage Cache
          </h3>
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-700/40">
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-400">Locally Stored Inferences</span>
                <span className="text-xs font-semibold text-slate-200">{history.length} records</span>
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Preserved in browser localStorage for offline review</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-700/40">
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-400">Payload Size</span>
                <span className="text-xs font-semibold text-slate-200">
                  {(JSON.stringify(history).length / 1024).toFixed(1)} KB
                </span>
              </div>
            </div>
            {!confirmClear ? (
              <button onClick={() => setConfirmClear(true)} disabled={history.length === 0}
                className="btn-danger text-sm w-full flex items-center justify-center gap-2 disabled:opacity-40">
                <Trash2 size={14} /> Clear Cached History
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-red-400 text-center">Are you sure? This will delete all {history.length} saved predictions.</p>
                <div className="flex gap-2">
                  <button onClick={() => { clear(); setConfirmClear(false); }} className="btn-danger flex-1 text-sm">Yes, Purge</button>
                  <button onClick={() => setConfirmClear(false)} className="btn-secondary flex-1 text-sm">Cancel</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

