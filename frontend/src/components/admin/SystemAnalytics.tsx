import { useEffect, useState, useCallback } from 'react';
import { BarChart3, RefreshCw, Calendar, Activity, Navigation, Users } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import PageHeader from '../common/PageHeader';
import StatCard from '../common/StatCard';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { useChartTheme } from '../../context/ThemeContext';

export default function SystemAnalytics() {
  const chart = useChartTheme();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminAnalytics(days);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load system analytics');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Analytics"
        subtitle="User activity, prediction trends, and evacuation route statistics"
        icon={<BarChart3 size={22} className="text-purple-400" />}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Calendar size={13} />
              <select
                value={days}
                onChange={e => setDays(Number(e.target.value))}
                className="input-field text-xs py-1.5"
              >
                <option value={7}>Last 7 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={90}>Last 90 Days</option>
                <option value={365}>Last 365 Days</option>
              </select>
            </div>
            <button onClick={loadAnalytics} disabled={loading} className="btn-secondary flex items-center gap-2 text-xs">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        }
      />

      {error && <ErrorMessage message={error} onRetry={loadAnalytics} />}

      {loading ? (
        <div className="card p-10 flex justify-center">
          <LoadingSpinner size="md" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Predictions (Window)"
              value={data?.totals?.predictions ?? 0}
              subtitle={`Last ${days} days`}
              icon={<Activity size={20} className="text-purple-400" />}
              iconBg="bg-purple-500/10"
            />
            <StatCard
              title="Route Requests (Window)"
              value={data?.totals?.routes ?? 0}
              subtitle={`Last ${days} days`}
              icon={<Navigation size={20} className="text-cyan-400" />}
              iconBg="bg-cyan-500/10"
            />
            <StatCard
              title="New Users (Window)"
              value={data?.totals?.new_users ?? 0}
              subtitle={`Last ${days} days`}
              icon={<Users size={20} className="text-emerald-400" />}
              iconBg="bg-emerald-500/10"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Predictions by Day</h3>
              <div className="h-64">
                {data?.predictions_by_day?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.predictions_by_day}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                      <XAxis dataKey="day" stroke={chart.axisStroke} tick={{ fill: chart.axisStroke, fontSize: 11 }} />
                      <YAxis stroke={chart.axisStroke} tick={{ fill: chart.axisStroke, fontSize: 11 }} allowDecimals={false} />
                      <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle} />
                      <Legend wrapperStyle={chart.legendStyle} />
                      <Bar dataKey="wildfire" name="Wildfire" fill="#f97316" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="landslide" name="Landslide" fill={chart.barPrimary} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    No predictions in selected date window.
                  </div>
                )}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">User Activity Leaderboard</h3>
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2">User</th>
                      <th className="py-2">Role</th>
                      <th className="py-2 text-right">Predictions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(data?.user_activity || []).map((u: any) => (
                      <tr key={u.email}>
                        <td className="py-2">
                          <div className="font-medium text-slate-200">{u.full_name}</div>
                          <div className="text-[10px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-2 text-slate-400">{u.role}</td>
                        <td className="py-2 text-right font-mono font-semibold text-slate-200">{u.prediction_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
