import { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Flame,
  Mountain,
  Activity,
  Navigation,
  AlertTriangle,
  Cpu,
  RefreshCw,
} from 'lucide-react';
import PageHeader from '../common/PageHeader';
import StatCard from '../common/StatCard';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { useHealth } from '../../hooks/useHealth';
import { formatDateTime } from '../../utils';
import type { AuditLogItem } from '../../types';

interface AdminStats {
  total_users: number;
  active_users: number;
  total_wildfire_predictions: number;
  total_landslide_predictions: number;
  total_predictions: number;
  total_evacuation_routes: number;
  high_risk_predictions: number;
  active_safe_zones: number;
}

export default function AdminDashboard() {
  const { health, loading: healthLoading, error: healthError, refetch: refetchHealth } = useHealth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [activity, setActivity] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminDashboard();
      setStats(res.stats);
      setActivity(res.recent_activity || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Dashboard"
        subtitle="Real-time system telemetry, user counts, model readiness, and recent activity"
        icon={<LayoutDashboard size={22} className="text-purple-400" />}
        actions={
          <button
            onClick={() => {
              loadDashboard();
              refetchHealth();
            }}
            disabled={loading}
            className="btn-secondary flex items-center gap-2 text-xs"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error && <ErrorMessage message={error} onRetry={loadDashboard} />}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Users"
          value={stats?.total_users ?? '—'}
          subtitle="Registered accounts"
          icon={<Users size={20} className="text-blue-400" />}
          iconBg="bg-blue-500/10"
          loading={loading}
        />
        <StatCard
          title="Active Users"
          value={stats?.active_users ?? '—'}
          subtitle="Enabled accounts"
          icon={<UserCheck size={20} className="text-emerald-400" />}
          iconBg="bg-emerald-500/10"
          loading={loading}
        />
        <StatCard
          title="Total Predictions"
          value={stats?.total_predictions ?? '—'}
          subtitle="Stored inferences"
          icon={<Activity size={20} className="text-purple-400" />}
          iconBg="bg-purple-500/10"
          loading={loading}
        />
        <StatCard
          title="High-Risk Alerts"
          value={stats?.high_risk_predictions ?? '—'}
          subtitle="High or Very High"
          icon={<AlertTriangle size={20} className="text-red-400" />}
          iconBg="bg-red-500/10"
          loading={loading}
        />
        <StatCard
          title="Wildfire Predictions"
          value={stats?.total_wildfire_predictions ?? '—'}
          subtitle={health?.wildfire_model_loaded ? 'Model Loaded' : 'Model Offline'}
          icon={<Flame size={20} className="text-orange-400" />}
          iconBg="bg-orange-500/10"
          loading={loading}
        />
        <StatCard
          title="Landslide Predictions"
          value={stats?.total_landslide_predictions ?? '—'}
          subtitle={health?.landslide_model_loaded ? 'Model Loaded' : 'Model Offline'}
          icon={<Mountain size={20} className="text-blue-400" />}
          iconBg="bg-blue-500/10"
          loading={loading}
        />
        <StatCard
          title="Evacuation Routes"
          value={stats?.total_evacuation_routes ?? '—'}
          subtitle="OSRM route requests"
          icon={<Navigation size={20} className="text-cyan-400" />}
          iconBg="bg-cyan-500/10"
          loading={loading}
        />
        <StatCard
          title="API & Model Status"
          value={
            healthLoading
              ? '...'
              : healthError
              ? 'Offline'
              : health?.status === 'ok'
              ? 'Online'
              : 'Degraded'
          }
          subtitle={`${[health?.wildfire_model_loaded, health?.landslide_model_loaded].filter(Boolean).length}/2 ML models ready`}
          icon={<Cpu size={20} className="text-emerald-400" />}
          iconBg="bg-emerald-500/10"
          loading={healthLoading}
        />
      </div>

      {/* Recent System Activity */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-200 mb-4">Recent System Activity</h3>
        {loading ? (
          <div className="p-6 flex justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : activity.length === 0 ? (
          <p className="text-xs text-slate-400">No recorded audit events yet.</p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {activity.map(ev => (
              <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-purple-300 font-mono text-[10px]">
                    {ev.action}
                  </span>
                  <span className="text-slate-300">{ev.actor_email || 'System'}</span>
                  {ev.target_type && (
                    <span className="text-slate-500">
                      ({ev.target_type}
                      {ev.target_id ? ` #${ev.target_id}` : ''})
                    </span>
                  )}
                </div>
                <span className="text-slate-500">{formatDateTime(ev.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
