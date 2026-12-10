import { Mountain, Flame, Activity, CheckCircle, XCircle, AlertTriangle, Clock, MapPin, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHealth } from '../../hooks/useHealth';
import { usePredictionHistory } from '../../hooks/usePredictionHistory';
import { useChartTheme } from '../../context/ThemeContext';
import StatCard from '../common/StatCard';
import PageHeader from '../common/PageHeader';
import { RiskBadge } from '../common/RiskIndicator';
import { LoadingSpinner } from '../common/Feedback';
import { formatDateTime, getRiskTextClass } from '../../utils';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';

const RISK_COLORS = {
  'Low': '#10b981',
  'Moderate': '#f59e0b',
  'High': '#f97316',
  'Very High': '#ef4444',
};

export default function Dashboard() {
  const { health, loading: healthLoading, error: healthError } = useHealth();
  const { history, clear } = usePredictionHistory();
  const chart = useChartTheme();

  const wildfireHistory = history.filter(h => h.type === 'wildfire');
  const landslideHistory = history.filter(h => h.type === 'landslide');

  // Build risk distribution from actual history
  const buildRiskDist = (entries: typeof history) => {
    const counts: Record<string, number> = { 'Low': 0, 'Moderate': 0, 'High': 0, 'Very High': 0 };
    entries.forEach(e => {
      const level = 'risk_level' in e.result ? e.result.risk_level : '';
      if (level in counts) counts[level]++;
    });
    return Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value }));
  };

  const wildfireDist = buildRiskDist(wildfireHistory);
  const landslideDist = buildRiskDist(landslideHistory);

  // High-risk count
  const highRiskCount = history.filter(h => {
    const level = 'risk_level' in h.result ? h.result.risk_level : '';
    return level === 'High' || level === 'Very High';
  }).length;

  const latestPrediction = history[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Disaster Intelligence Dashboard"
        subtitle="India-wide road evacuation routing & AI hazard monitoring"
        icon={<Activity size={22} className="text-blue-400" />}
      />

      {/* Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          title="API Status"
          value={
            healthLoading ? '...' :
            healthError ? 'Offline' :
            health?.status === 'ok' ? 'Online' : 'Degraded'
          }
          subtitle="FastAPI backend"
          icon={healthLoading ? <LoadingSpinner size="sm" /> : healthError ? <XCircle size={20} className="text-red-400" /> : <CheckCircle size={20} className="text-emerald-400" />}
          iconBg={healthError ? 'bg-red-500/10' : health?.status === 'ok' ? 'bg-emerald-500/10' : 'bg-yellow-500/10'}
          loading={healthLoading}
        />
        <StatCard
          title="Wildfire Model"
          value={health?.wildfire_model_loaded ? 'Loaded' : healthLoading ? '...' : 'Unavailable'}
          subtitle={health?.wildfire_model_type || 'RandomForestClassifier'}
          icon={<Flame size={20} className={health?.wildfire_model_loaded ? 'text-orange-400' : 'text-slate-500'} />}
          iconBg="bg-orange-500/10"
          loading={healthLoading}
        />
        <StatCard
          title="Landslide Model"
          value={health?.landslide_model_loaded ? 'Loaded' : healthLoading ? '...' : 'Unavailable'}
          subtitle={health?.landslide_model_type || 'RandomForestClassifier'}
          icon={<Mountain size={20} className={health?.landslide_model_loaded ? 'text-blue-400' : 'text-slate-500'} />}
          iconBg="bg-blue-500/10"
          loading={healthLoading}
        />
        <StatCard
          title="Total Predictions"
          value={history.length}
          subtitle="All-time (local history)"
          icon={<Activity size={20} className="text-purple-400" />}
          iconBg="bg-purple-500/10"
        />
        <StatCard
          title="High Risk Found"
          value={highRiskCount}
          subtitle="High or Very High risk"
          icon={<AlertTriangle size={20} className="text-red-400" />}
          iconBg="bg-red-500/10"
        />
        <StatCard
          title="Last Prediction"
          value={latestPrediction ? formatDateTime(latestPrediction.timestamp).split(',')[1]?.trim() : '—'}
          subtitle={latestPrediction ? formatDateTime(latestPrediction.timestamp).split(',')[0] : 'No predictions yet'}
          icon={<Clock size={20} className="text-slate-400" />}
          iconBg="bg-slate-700/50"
        />
      </div>

      {/* Charts & Recent */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Risk distribution charts */}
        <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <Flame size={15} className="text-orange-400" />
              Wildfire Risk Distribution
            </h3>
            {wildfireDist.length === 0 ? (
              <div className="h-40 flex items-center justify-center text-slate-500 text-sm">
                No wildfire predictions yet.
                <br/>
                <Link to="/wildfire" className="text-blue-400 hover:underline ml-1">Make a prediction →</Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={wildfireDist} cx="50%" cy="50%" outerRadius={60} dataKey="value" label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                    {wildfireDist.map(entry => (
                      <Cell key={entry.name} fill={RISK_COLORS[entry.name as keyof typeof RISK_COLORS] || '#6b7280'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <Mountain size={15} className="text-blue-400" />
              Landslide Risk Distribution
            </h3>
            {landslideDist.length === 0 ? (
              <div className="h-40 flex items-center justify-center text-slate-500 text-sm text-center">
                No landslide predictions yet.
                <br/>
                <Link to="/landslide" className="text-blue-400 hover:underline ml-1">Make a prediction →</Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={landslideDist} cx="50%" cy="50%" outerRadius={60} dataKey="value">
                    {landslideDist.map(entry => (
                      <Cell key={entry.name} fill={RISK_COLORS[entry.name as keyof typeof RISK_COLORS] || '#6b7280'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Combined bar chart */}
          {history.length >= 3 && (
            <div className="md:col-span-2 card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Prediction Probability History</h3>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={history.slice(0, 20).reverse().map((h, i) => ({
                  name: `#${i + 1}`,
                  probability: Math.round(('fire_probability' in h.result ? h.result.fire_probability : h.result.landslide_probability) * 100),
                  type: h.type,
                }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                  <XAxis dataKey="name" tick={{ fill: chart.axisStroke, fontSize: 10 }} />
                  <YAxis tick={{ fill: chart.axisStroke, fontSize: 10 }} domain={[0, 100]} unit="%" />
                  <Tooltip
                    contentStyle={chart.tooltipStyle}
                    labelStyle={chart.tooltipLabelStyle}
                    itemStyle={chart.tooltipItemStyle}
                    formatter={(v: any) => [`${v}%`, 'Risk Probability']}
                  />
                  <Bar dataKey="probability" fill={chart.barPrimary} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Recent predictions */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-300">Recent Predictions</h3>
            {history.length > 0 && (
              <button
                onClick={clear}
                className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                title="Clear history"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <Activity size={28} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm">No predictions yet</p>
              <p className="text-xs mt-1">Start by making a landslide or wildfire prediction</p>
              <div className="mt-3 flex flex-col gap-2">
                <Link to="/landslide" className="text-xs text-blue-400 hover:underline">→ Landslide Prediction</Link>
                <Link to="/wildfire" className="text-xs text-orange-400 hover:underline">→ Wildfire Prediction</Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2 overflow-y-auto max-h-80">
              {history.slice(0, 20).map(entry => {
                const prob = 'fire_probability' in entry.result
                  ? entry.result.fire_probability
                  : entry.result.landslide_probability;
                const level = entry.result.risk_level;
                return (
                  <div key={entry.id} className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-900/60 hover:bg-slate-800/60 transition-colors">
                    <div className={`p-1.5 rounded-lg flex-shrink-0 ${entry.type === 'wildfire' ? 'bg-orange-500/10' : 'bg-blue-500/10'}`}>
                      {entry.type === 'wildfire'
                        ? <Flame size={13} className="text-orange-400" />
                        : <Mountain size={13} className="text-blue-400" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-200 capitalize">{entry.type}</span>
                        <RiskBadge level={level} size="sm" />
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <MapPin size={9} className="text-slate-500" />
                        <span className="text-[10px] text-slate-500">{entry.latitude.toFixed(3)}, {entry.longitude.toFixed(3)}</span>
                        <span className={`text-[10px] font-semibold ml-auto ${getRiskTextClass(level)}`}>{(prob * 100).toFixed(0)}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* System Status */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4">System Status</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              label: 'Backend API',
              status: healthLoading ? 'checking' : healthError ? 'error' : 'ok',
              detail: healthError ? healthError.substring(0, 60) : 'http://127.0.0.1:8000',
            },
            {
              label: 'Wildfire Model',
              status: healthLoading ? 'checking' : !health?.wildfire_model_loaded ? 'error' : 'ok',
              detail: health?.wildfire_model_type || '—',
            },
            {
              label: 'Landslide Model',
              status: healthLoading ? 'checking' : !health?.landslide_model_loaded ? 'error' : 'ok',
              detail: health?.landslide_model_type || '—',
            },
            {
              label: 'Model Scope',
              status: 'info',
              detail: 'Uttarakhand, India only',
            },
          ].map(item => (
            <div key={item.label} className="p-3 rounded-xl bg-slate-900/50 border border-slate-700/40">
              <div className="flex items-center gap-2 mb-1">
                {item.status === 'ok' && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
                {item.status === 'error' && <span className="w-2 h-2 rounded-full bg-red-500" />}
                {item.status === 'checking' && <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />}
                {item.status === 'info' && <span className="w-2 h-2 rounded-full bg-blue-500" />}
                <span className="text-xs font-medium text-slate-300">{item.label}</span>
              </div>
              <p className="text-[10px] text-slate-500 truncate">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { to: '/landslide', icon: <Mountain size={20} className="text-blue-400" />, label: 'Predict Landslide', color: 'hover:border-blue-500/40 hover:bg-blue-500/5' },
          { to: '/wildfire', icon: <Flame size={20} className="text-orange-400" />, label: 'Predict Wildfire', color: 'hover:border-orange-500/40 hover:bg-orange-500/5' },
          { to: '/map', icon: <MapPin size={20} className="text-green-400" />, label: 'View Hazard Map', color: 'hover:border-green-500/40 hover:bg-green-500/5' },
          { to: '/evacuation', icon: <Activity size={20} className="text-purple-400" />, label: 'Plan Evacuation', color: 'hover:border-purple-500/40 hover:bg-purple-500/5' },
        ].map(action => (
          <Link
            key={action.to}
            to={action.to}
            className={`card p-4 flex items-center gap-3 border border-slate-700/50 transition-all duration-200 hover:scale-[1.02] ${action.color}`}
          >
            <div className="p-2 rounded-lg bg-slate-800">
              {action.icon}
            </div>
            <span className="text-sm font-medium text-slate-200">{action.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

