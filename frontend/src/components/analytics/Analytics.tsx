import { useState } from 'react';
import { BarChart3, Download, Trash2, Mountain, Flame, TrendingUp, Filter } from 'lucide-react';
import { usePredictionHistory } from '../../hooks/usePredictionHistory';
import { useChartTheme } from '../../context/ThemeContext';
import PageHeader from '../common/PageHeader';
import { RiskBadge } from '../common/RiskIndicator';
import { EmptyState } from '../common/Feedback';
import { formatDateTime, getRiskColor } from '../../utils';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ScatterChart, Scatter, PieChart, Pie, Cell, Legend
} from 'recharts';

type FilterType = 'all' | 'wildfire' | 'landslide';

const RISK_COLORS = { 'Low': '#10b981', 'Moderate': '#f59e0b', 'High': '#f97316', 'Very High': '#ef4444' };

export default function Analytics() {
  const { history, clear } = usePredictionHistory();
  const chart = useChartTheme();
  const [filter, setFilter] = useState<FilterType>('all');

  const filtered = history.filter(h => filter === 'all' || h.type === filter);
  const wildfire = history.filter(h => h.type === 'wildfire');
  const landslide = history.filter(h => h.type === 'landslide');

  const getProb = (e: typeof history[0]) =>
    'fire_probability' in e.result ? e.result.fire_probability : e.result.landslide_probability;

  const riskDist = () => {
    const counts: Record<string, { wildfire: number; landslide: number }> = {
      'Low': { wildfire: 0, landslide: 0 },
      'Moderate': { wildfire: 0, landslide: 0 },
      'High': { wildfire: 0, landslide: 0 },
      'Very High': { wildfire: 0, landslide: 0 },
    };
    history.forEach(h => {
      const lvl = h.result.risk_level;
      if (lvl in counts) counts[lvl][h.type]++;
    });
    return Object.entries(counts).map(([level, v]) => ({ level, ...v }));
  };

  const scatterData = filtered.map(h => ({
    prob: parseFloat((getProb(h) * 100).toFixed(1)),
    lat: h.latitude,
    type: h.type,
    level: h.result.risk_level,
  }));

  const pieDist = () => {
    const counts: Record<string, number> = {};
    filtered.forEach(h => { counts[h.result.risk_level] = (counts[h.result.risk_level] || 0) + 1; });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  };

  const downloadCSV = () => {
    const rows = [
      ['ID', 'Type', 'Timestamp', 'Latitude', 'Longitude', 'Probability', 'Risk Level'],
      ...filtered.map(h => [
        h.id, h.type, h.timestamp, h.latitude, h.longitude,
        getProb(h).toFixed(5), h.result.risk_level,
      ]),
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'hazard_predictions.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const avgProb = filtered.length > 0
    ? (filtered.reduce((s, h) => s + getProb(h), 0) / filtered.length * 100).toFixed(1)
    : '—';

  const highRisk = filtered.filter(h => h.result.risk_level === 'High' || h.result.risk_level === 'Very High').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Risk Analytics"
        subtitle="Statistical summary and geographic distribution of model predictions"
        icon={<BarChart3 size={22} className="text-purple-400" />}
        actions={
          <div className="flex items-center gap-2">
            <button onClick={downloadCSV} disabled={filtered.length === 0} className="btn-secondary text-sm flex items-center gap-2">
              <Download size={14} /> Export CSV
            </button>
            <button onClick={clear} disabled={history.length === 0} className="btn-danger text-sm flex items-center gap-2">
              <Trash2 size={14} /> Clear History
            </button>
          </div>
        }
      />

      {history.length === 0 ? (
        <div className="card p-12">
          <EmptyState
            icon={<BarChart3 size={40} />}
            title="No prediction data yet"
            description="Run landslide and wildfire predictions in the respective modules to view live statistical charts."
          />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Filter size={15} className="text-slate-400" />
            {(['all', 'wildfire', 'landslide'] as FilterType[]).map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors capitalize ${filter === f ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}>
                {f === 'all' ? 'All Records' : f === 'wildfire' ? 'Wildfire' : 'Landslide'} ({f === 'all' ? history.length : f === 'wildfire' ? wildfire.length : landslide.length})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Inferences', value: filtered.length, icon: <TrendingUp size={18} className="text-blue-400" />, bg: 'bg-blue-500/10' },
              { label: 'Average Probability', value: `${avgProb}%`, icon: <BarChart3 size={18} className="text-purple-400" />, bg: 'bg-purple-500/10' },
              { label: 'High / Critical Hazards', value: highRisk, icon: <Mountain size={18} className="text-red-400" />, bg: 'bg-red-500/10' },
              { label: 'Wildfire : Landslide', value: `${wildfire.length} : ${landslide.length}`, icon: <Flame size={18} className="text-orange-400" />, bg: 'bg-orange-500/10' },
            ].map(item => (
              <div key={item.label} className="card p-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${item.bg}`}>{item.icon}</div>
                  <div>
                    <p className="text-xs text-slate-400">{item.label}</p>
                    <p className="text-xl font-bold text-slate-100">{item.value}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Hazard Risk Distribution</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={riskDist()}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                  <XAxis dataKey="level" tick={{ fill: chart.axisStroke, fontSize: 10 }} />
                  <YAxis tick={{ fill: chart.axisStroke, fontSize: 10 }} allowDecimals={false} />
                  <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle} />
                  <Legend wrapperStyle={chart.legendStyle} />
                  <Bar dataKey="wildfire" name="Wildfire" fill="#f97316" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="landslide" name="Landslide" fill={chart.barPrimary} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Risk Share ({filter})</h3>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pieDist()} cx="50%" cy="50%" outerRadius={75} dataKey="value" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                    {pieDist().map(entry => <Cell key={entry.name} fill={RISK_COLORS[entry.name as keyof typeof RISK_COLORS] || '#6b7280'} />)}
                  </Pie>
                  <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Risk Probability vs Latitude</h3>
              <ResponsiveContainer width="100%" height={220}>
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                  <XAxis dataKey="lat" name="Lat" unit="°" tick={{ fill: chart.axisStroke, fontSize: 10 }} />
                  <YAxis dataKey="prob" name="Prob" unit="%" tick={{ fill: chart.axisStroke, fontSize: 10 }} />
                  <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle}
                    formatter={(v: any, name: any) => [name === 'prob' ? `${v}%` : `${v}°`, name === 'prob' ? 'Probability' : 'Latitude']} />
                  <Scatter data={scatterData} fill="#3b82f6">
                    {scatterData.map((entry, i) => <Cell key={i} fill={RISK_COLORS[entry.level as keyof typeof RISK_COLORS] || '#6b7280'} />)}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="p-4 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-slate-300">Logged Predictions ({filtered.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-700/50 bg-slate-900/40">
                    {['Type', 'Timestamp', 'Latitude', 'Longitude', 'Probability', 'Classification'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-slate-400 font-semibold uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 50).map(entry => (
                    <tr key={entry.id} className="border-b border-slate-800/50 hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${entry.type === 'wildfire' ? 'text-orange-400' : 'text-blue-400'}`}>
                          {entry.type === 'wildfire' ? '🔥 Wildfire' : '🏔️ Landslide'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">{formatDateTime(entry.timestamp)}</td>
                      <td className="px-4 py-2.5 text-slate-300 font-mono">{entry.latitude.toFixed(4)}°</td>
                      <td className="px-4 py-2.5 text-slate-300 font-mono">{entry.longitude.toFixed(4)}°</td>
                      <td className="px-4 py-2.5 font-semibold" style={{ color: getRiskColor(entry.result.risk_level) }}>
                        {(getProb(entry) * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5">
                        <RiskBadge level={entry.result.risk_level} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
