import { useEffect, useState, useCallback } from 'react';
import { History, Flame, Mountain, RefreshCw, Search } from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { RiskBadge } from '../common/RiskIndicator';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { formatDateTime } from '../../utils';
import type { StoredPredictionItem } from '../../types';

export default function AdminPredictionHistory() {
  const [items, setItems] = useState<StoredPredictionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hazardFilter, setHazardFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminPredictions({
        hazard_type: hazardFilter || undefined,
        risk_level: riskFilter || undefined,
        q: search || undefined,
      });
      setItems(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load predictions');
    } finally {
      setLoading(false);
    }
  }, [hazardFilter, riskFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="All Users Prediction History"
        subtitle="System-wide wildfire and landslide predictions across all registered users"
        icon={<History size={22} className="text-purple-400" />}
        actions={
          <button onClick={loadData} disabled={loading} className="btn-secondary flex items-center gap-2 text-xs">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter by user email, name, or location…"
            className="input-field text-xs pl-8 w-full"
          />
        </div>
        <select value={hazardFilter} onChange={e => setHazardFilter(e.target.value)} className="input-field text-xs w-40">
          <option value="">All Hazards</option>
          <option value="landslide">Landslide</option>
          <option value="wildfire">Wildfire</option>
        </select>
        <select value={riskFilter} onChange={e => setRiskFilter(e.target.value)} className="input-field text-xs w-40">
          <option value="">All Risk Levels</option>
          <option value="Low">Low</option>
          <option value="Moderate">Moderate</option>
          <option value="High">High</option>
          <option value="Very High">Very High</option>
        </select>
        <span className="text-xs text-slate-400">{items.length} record(s)</span>
      </div>

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">No predictions recorded matching your filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Hazard</th>
                  <th className="px-4 py-3">Probability</th>
                  <th className="px-4 py-3">Risk Level</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {items.map(item => (
                  <tr key={item.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-200">{item.user_name || 'Anonymous'}</div>
                      <div className="text-[10px] text-slate-400">{item.user_email || 'Anonymous / API'}</div>
                    </td>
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
                    <td className="px-4 py-3 font-mono text-slate-200">{(item.probability * 100).toFixed(1)}%</td>
                    <td className="px-4 py-3">
                      <RiskBadge level={item.risk_level} size="sm" />
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300">
                      {item.latitude.toFixed(5)}°N, {item.longitude.toFixed(5)}°E
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{formatDateTime(item.created_at)}</td>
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
