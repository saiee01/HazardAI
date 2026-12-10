import { useEffect, useState, useCallback } from 'react';
import { Navigation, RefreshCw, Search } from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { RiskBadge } from '../common/RiskIndicator';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { formatDateTime } from '../../utils';
import type { StoredRouteItem } from '../../types';

export default function AdminRouteHistory() {
  const [items, setItems] = useState<StoredRouteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminRoutes({ q: search || undefined });
      setItems(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load route history');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evacuation Route History"
        subtitle="All OSRM evacuation route requests logged across users"
        icon={<Navigation size={22} className="text-purple-400" />}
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
            placeholder="Filter by user email or route name…"
            className="input-field text-xs pl-8 w-full"
          />
        </div>
        <span className="text-xs text-slate-400">{items.length} route(s)</span>
      </div>

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">No route requests recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Origin → Destination</th>
                  <th className="px-4 py-3">Distance</th>
                  <th className="px-4 py-3">Est. Time</th>
                  <th className="px-4 py-3">Route Risk</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {items.map(r => (
                  <tr key={r.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-200">{r.user_name || 'Anonymous'}</div>
                      <div className="text-[10px] text-slate-400">{r.user_email || 'Anonymous / API'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300">
                      <div>
                        {r.start_latitude.toFixed(4)}°N, {r.start_longitude.toFixed(4)}°E →{' '}
                        {r.end_latitude.toFixed(4)}°N, {r.end_longitude.toFixed(4)}°E
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {r.route_name || r.status} ({r.alternatives_count} alts)
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      {r.distance_km != null ? `${r.distance_km.toFixed(1)} km` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      {r.duration_minutes != null ? `${Math.round(r.duration_minutes)} min` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {r.overall_risk_level ? (
                        <RiskBadge
                          level={r.overall_risk_level}
                          probability={r.overall_hazard_risk ?? undefined}
                          size="sm"
                        />
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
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
