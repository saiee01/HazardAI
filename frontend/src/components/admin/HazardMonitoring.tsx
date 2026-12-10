import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Activity, RefreshCw } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import PageHeader from '../common/PageHeader';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { getRiskColor, INDIA_BOUNDS } from '../../utils';
import { useChartTheme } from '../../context/ThemeContext';

const RISK_COLORS: Record<string, string> = {
  Low: '#10b981',
  Moderate: '#f59e0b',
  High: '#f97316',
  'Very High': '#ef4444',
};

export default function HazardMonitoring() {
  const chart = useChartTheme();
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [data, setData] = useState<{
    hazard_distribution: { name: string; value: number }[];
    risk_distribution: { name: string; value: number }[];
    points: {
      id: number;
      hazard_type: string;
      latitude: number;
      longitude: number;
      probability: number;
      risk_level: string;
      created_at: string;
    }[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminMonitoring();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load monitoring data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (loading || !containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [INDIA_BOUNDS.centerLat, INDIA_BOUNDS.centerLng],
      zoom: 5,
      minZoom: 4,
      maxZoom: 18,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [loading]);

  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map || !data) return;
    layer.clearLayers();
    const bounds: L.LatLngExpression[] = [];
    data.points.forEach(pt => {
      const color = getRiskColor(pt.risk_level);
      const latlng: L.LatLngExpression = [pt.latitude, pt.longitude];
      bounds.push(latlng);
      L.circleMarker(latlng, {
        radius: 7,
        color: '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<div style="font-size:12px"><strong>${pt.hazard_type.toUpperCase()}</strong><br/>Risk: ${pt.risk_level} (${(pt.probability * 100).toFixed(1)}%)<br/>${pt.latitude.toFixed(4)}°N, ${pt.longitude.toFixed(4)}°E</div>`
        )
        .addTo(layer);
    });
    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 7 });
    }
    map.invalidateSize();
  }, [data, loading]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hazard Monitoring"
        subtitle="System-wide wildfire and landslide risk distributions and geographical telemetry"
        icon={<Activity size={22} className="text-purple-400" />}
        actions={
          <button onClick={loadData} disabled={loading} className="btn-secondary flex items-center gap-2 text-xs">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      {loading ? (
        <div className="card p-10 flex justify-center">
          <LoadingSpinner size="md" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Risk Level Distribution</h3>
              <div className="h-56">
                {data?.risk_distribution.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.risk_distribution} dataKey="value" nameKey="name" outerRadius={80} label>
                        {data.risk_distribution.map(entry => (
                          <Cell key={entry.name} fill={RISK_COLORS[entry.name] || '#64748b'} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    No stored prediction data yet.
                  </div>
                )}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Predictions by Hazard Type</h3>
              <div className="h-56">
                {data?.hazard_distribution.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.hazard_distribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                      <XAxis dataKey="name" stroke={chart.axisStroke} tick={{ fill: chart.axisStroke, fontSize: 12 }} />
                      <YAxis stroke={chart.axisStroke} tick={{ fill: chart.axisStroke, fontSize: 12 }} allowDecimals={false} />
                      <Tooltip contentStyle={chart.tooltipStyle} labelStyle={chart.tooltipLabelStyle} itemStyle={chart.tooltipItemStyle} />
                      <Bar dataKey="value" fill={chart.barPurple} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    No stored prediction data yet.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="p-3 border-b border-slate-800 text-xs text-slate-300 font-medium">
              Geographical Hazard Activity Map ({data?.points.length || 0} recorded points)
            </div>
            <div ref={containerRef} style={{ height: 380, width: '100%' }} />
          </div>
        </>
      )}
    </div>
  );
}
