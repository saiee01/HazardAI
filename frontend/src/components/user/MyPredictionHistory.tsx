import { useEffect, useState, useCallback } from 'react';
import { History, Flame, Mountain, RefreshCw, Filter } from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { RiskBadge } from '../common/RiskIndicator';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { formatDateTime } from '../../utils';
import type { StoredPredictionItem } from '../../types';

export default function MyPredictionHistory() {
  const [items, setItems] = useState<StoredPredictionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hazardFilter, setHazardFilter] = useState<string>('');
  const [riskFilter, setRiskFilter] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMyPredictions({
        hazard_type: hazardFilter || undefined,
        risk_level: riskFilter || undefined,
      });
      setItems(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load prediction history');
    } finally {
      setLoading(false);
    }
  }, [hazardFilter, riskFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Prediction History"
        subtitle="Your saved wildfire and landslide hazard predictions associated with your account"
        icon={<History size={22} className="text-blue-400" />}
        actions={
          <button onClick={loadData} disabled={loading} className="btn-secondary flex items-center gap-2 text-xs">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {/* Filters */}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Filter size={13} /> Filters:
        </div>
        <select
          value={hazardFilter}
          onChange={e => setHazardFilter(e.target.value)}
          className="input-field text-xs w-44"
        >
          <option value="">All Hazards</option>
          <option value="landslide">Landslide</option>
          <option value="wildfire">Wildfire</option>
        </select>
        <select
          value={riskFilter}
          onChange={e => setRiskFilter(e.target.value)}
          className="input-field text-xs w-44"
        >
          <option value="">All Risk Levels</option>
          <option value="Low">Low</option>
          <option value="Moderate">Moderate</option>
          <option value="High">High</option>
          <option value="Very High">Very High</option>
        </select>
        <span className="ml-auto text-xs text-slate-400">{items.length} record(s)</span>
      </div>

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No predictions found yet. Run a Landslide or Wildfire prediction to see your history here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Hazard</th>
                  <th className="px-4 py-3">Probability</th>
                  <th className="px-4 py-3">Risk Level</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Input Parameters</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {items.map(item => (
                  <tr key={item.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-slate-200 capitalize">
                      <span className="inline-flex items-center gap-1.5">
                        {item.hazard_type === 'wildfire' ? (
                          <Flame size={14} className="text-orange-400" />
                        ) : (
                          <Mountain size={14} className="text-blue-400" />
                        )}
                        {item.hazard_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      {(item.probability * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge level={item.risk_level} size="sm" />
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300">
                      {item.latitude.toFixed(5)}°N, {item.longitude.toFixed(5)}°E
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      <div className="flex flex-wrap gap-1.5 max-w-md">
                        {Object.entries(item.input_params)
                          .filter(([k]) => k !== 'latitude' && k !== 'longitude')
                          .map(([k, v]) => (
                            <span
                              key={k}
                              className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700/60 text-[10px]"
                            >
                              {k}: <strong className="text-slate-200">{typeof v === 'number' ? v.toFixed(1) : v}</strong>
                            </span>
                          ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                      {formatDateTime(item.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
