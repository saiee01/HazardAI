import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { INDIA_BOUNDS } from '../../utils';
import type { SOSRecord, SOSStatistics } from '../../types';

const STATUS_MARKER_COLOR: Record<string, string> = {
  Pending: '#ef4444',      // Red
  Acknowledged: '#f97316', // Orange
  Responding: '#3b82f6',   // Blue
  Resolved: '#10b981',     // Green
  Cancelled: '#64748b',    // Grey
};

const STATUS_BADGE: Record<string, string> = {
  Pending: 'bg-red-500/15 text-red-300 border-red-500/30',
  Acknowledged: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  Responding: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Cancelled: 'bg-slate-600/20 text-slate-400 border-slate-600/30',
};

export default function AdminSOSMonitoring() {
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [stats, setStats] = useState<SOSStatistics | null>(null);
  const [requests, setRequests] = useState<SOSRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedSOS, setSelectedSOS] = useState<SOSRecord | null>(null);
  const [responderInput, setResponderInput] = useState<string>('');
  const [notesInput, setNotesInput] = useState<string>('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, listRes] = await Promise.all([
        api.getAdminSOSStatistics(),
        api.getAdminSOSList({
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          q: searchQuery.trim() || undefined,
        }),
      ]);
      setStats(statsRes);
      setRequests(listRes.requests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SOS monitoring data');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll every 15s for live incoming SOS alerts
  useEffect(() => {
    const timer = setInterval(() => {
      loadData();
    }, 15000);
    return () => clearInterval(timer);
  }, [loadData]);

  // Initialize Leaflet map once container mounts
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

    const t = setTimeout(() => map.invalidateSize(), 100);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [loading]);

  // Render SOS markers with distinct colors
  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    const bounds: L.LatLngExpression[] = [];
    requests.forEach((r) => {
      const color = STATUS_MARKER_COLOR[r.response_status] || '#ef4444';
      const latlng: L.LatLngExpression = [r.latitude, r.longitude];
      bounds.push(latlng);

      const marker = L.circleMarker(latlng, {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindPopup(
        `<div style="font-size:12px;min-width:190px">
          <div style="font-weight:700;color:${color}">${r.sos_id} — ${r.emergency_type}</div>
          <div><strong>Status:</strong> ${r.response_status}</div>
          <div><strong>Location:</strong> ${r.location_description || `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`}</div>
          <div><strong>Affected:</strong> ${r.affected_people} person(s)</div>
          <div style="opacity:0.75;font-size:11px;margin-top:3px">${new Date(r.created_at).toLocaleString('en-IN')}</div>
        </div>`
      );
      marker.on('click', () => {
        openDetail(r);
      });
      marker.addTo(layer);
    });

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 10 });
    }
    map.invalidateSize();
  }, [requests, loading]);

  const openDetail = (record: SOSRecord) => {
    setSelectedSOS(record);
    setResponderInput(record.assigned_responder || '');
    setNotesInput(record.admin_notes || '');
  };

  const handleStatusUpdate = async (
    sosId: string,
    newStatus: 'Acknowledged' | 'Responding' | 'Resolved' | 'Cancelled'
  ) => {
    setUpdatingStatus(true);
    setError(null);
    try {
      const updated = await api.updateAdminSOSStatus(sosId, {
        status: newStatus,
        assigned_responder: responderInput.trim() || undefined,
        admin_notes: notesInput.trim() || undefined,
      });
      setRequests((prev) => prev.map((r) => (r.sos_id === sosId ? updated : r)));
      if (selectedSOS?.sos_id === sosId) {
        setSelectedSOS(updated);
      }
      const statsRes = await api.getAdminSOSStatistics();
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update SOS status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SOS Monitoring"
        subtitle="Monitor live emergency alerts across India, dispatch responders, and track resolution history"
        icon={<AlertOctagon size={22} className="text-red-400" />}
        actions={
          <button
            onClick={loadData}
            disabled={loading}
            className="btn-secondary flex items-center gap-2 text-xs"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total SOS', value: stats?.total ?? 0, color: 'text-slate-100', border: 'border-slate-700' },
          { label: 'Pending', value: stats?.pending ?? 0, color: 'text-red-400', border: 'border-red-500/30' },
          { label: 'Acknowledged', value: stats?.acknowledged ?? 0, color: 'text-orange-400', border: 'border-orange-500/30' },
          { label: 'Responding', value: stats?.responding ?? 0, color: 'text-blue-400', border: 'border-blue-500/30' },
          { label: 'Resolved', value: stats?.resolved ?? 0, color: 'text-emerald-400', border: 'border-emerald-500/30' },
          { label: 'Cancelled', value: stats?.cancelled ?? 0, color: 'text-slate-400', border: 'border-slate-700' },
        ].map((card) => (
          <div key={card.label} className={`card p-3.5 border ${card.border}`}>
            <p className="text-[11px] text-slate-400">{card.label}</p>
            <p className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search SOS ID, user, location, or message..."
            className="input-field w-full pl-9 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Acknowledged">Acknowledged</option>
          <option value="Responding">Responding</option>
          <option value="Resolved">Resolved</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="card p-10 flex justify-center">
          <LoadingSpinner size="md" />
        </div>
      ) : (
        <>
          {/* Map Visualization */}
          <div className="card overflow-hidden">
            <div className="p-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-300 font-medium flex items-center gap-2">
                <MapPin size={14} className="text-red-400" />
                Admin SOS Emergency Map ({requests.length} requests)
              </span>
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                {Object.entries(STATUS_MARKER_COLOR).map(([st, col]) => (
                  <span key={st} className="flex items-center gap-1.5 text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: col }} />
                    {st}
                  </span>
                ))}
              </div>
            </div>
            <div ref={containerRef} style={{ height: 360, width: '100%' }} />
          </div>

          {/* SOS Requests Table */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3">SOS ID</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Emergency</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">People</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {requests.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                        No SOS requests match the current filters.
                      </td>
                    </tr>
                  ) : (
                    requests.map((r) => (
                      <tr key={r.sos_id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-200">{r.sos_id}</td>
                        <td className="px-4 py-3">
                          <div className="text-slate-200">{r.user_name || 'Unknown'}</div>
                          <div className="text-[10px] text-slate-500">{r.user_email || '-'}</div>
                        </td>
                        <td className="px-4 py-3 font-medium text-red-300">{r.emergency_type}</td>
                        <td className="px-4 py-3 text-slate-300 max-w-[200px] truncate">
                          {r.location_description || `${r.latitude.toFixed(4)}°N, ${r.longitude.toFixed(4)}°E`}
                        </td>
                        <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                          {new Date(r.created_at).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-slate-200">{r.affected_people}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              STATUS_BADGE[r.response_status] || STATUS_BADGE.Pending
                            }`}
                          >
                            {r.response_status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => openDetail(r)}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1"
                          >
                            <Eye size={12} /> Manage
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SOS Detail & Status Management Modal */}
      {selectedSOS && (
        <div className="fixed inset-0 z-[2000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto border-slate-700">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white font-mono">{selectedSOS.sos_id}</h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      STATUS_BADGE[selectedSOS.response_status] || STATUS_BADGE.Pending
                    }`}
                  >
                    {selectedSOS.response_status}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {selectedSOS.emergency_type} · {selectedSOS.affected_people} person(s) affected ·{' '}
                  {new Date(selectedSOS.created_at).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                onClick={() => setSelectedSOS(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-900/80 p-3.5 rounded-xl border border-slate-800">
              <div>
                <span className="text-slate-500">User:</span>{' '}
                <strong className="text-slate-200">{selectedSOS.user_name || 'N/A'}</strong> (
                {selectedSOS.user_email || 'N/A'})
              </div>
              <div>
                <span className="text-slate-500">Contact:</span>{' '}
                <strong className="text-slate-200">{selectedSOS.contact_info || 'Not provided'}</strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500">Coordinates:</span>{' '}
                <span className="font-mono text-slate-200">
                  {selectedSOS.latitude.toFixed(6)}°N, {selectedSOS.longitude.toFixed(6)}°E
                </span>{' '}
                — {selectedSOS.location_description}
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500">Emergency Message:</span>
                <p className="text-slate-200 mt-1">{selectedSOS.message}</p>
              </div>
            </div>

            {/* Admin Response Controls */}
            <div className="space-y-3 border-t border-slate-800 pt-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Assigned Responder</label>
                  <input
                    type="text"
                    value={responderInput}
                    onChange={(e) => setResponderInput(e.target.value)}
                    placeholder="e.g., District NDRF Team / Unit 4"
                    className="input-field w-full text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Internal Response Notes</label>
                  <input
                    type="text"
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    placeholder="Add coordination notes..."
                    className="input-field w-full text-xs"
                  />
                </div>
              </div>

              {selectedSOS.response_status !== 'Resolved' &&
                selectedSOS.response_status !== 'Cancelled' && (
                  <div className="flex flex-wrap gap-2">
                    {selectedSOS.response_status === 'Pending' && (
                      <button
                        disabled={updatingStatus}
                        onClick={() => handleStatusUpdate(selectedSOS.sos_id, 'Acknowledged')}
                        className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <ShieldCheck size={13} /> Acknowledge
                      </button>
                    )}
                    {(selectedSOS.response_status === 'Pending' ||
                      selectedSOS.response_status === 'Acknowledged') && (
                      <button
                        disabled={updatingStatus}
                        onClick={() => handleStatusUpdate(selectedSOS.sos_id, 'Responding')}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Truck size={13} /> Mark Responding
                      </button>
                    )}
                    <button
                      disabled={updatingStatus}
                      onClick={() => handleStatusUpdate(selectedSOS.sos_id, 'Resolved')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 size={13} /> Mark Resolved
                    </button>
                  </div>
                )}
            </div>

            {/* Status Change History */}
            {selectedSOS.status_history && selectedSOS.status_history.length > 0 && (
              <div className="border-t border-slate-800 pt-3 space-y-2">
                <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Clock size={13} className="text-slate-400" /> Status Change History
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedSOS.status_history.map((h) => (
                    <div
                      key={h.id}
                      className="text-[11px] bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2 flex flex-wrap justify-between gap-2"
                    >
                      <div>
                        <strong className="text-slate-200">{h.new_status}</strong>
                        {h.previous_status && (
                          <span className="text-slate-500"> (from {h.previous_status})</span>
                        )}
                        {h.note && <span className="text-slate-300"> — {h.note}</span>}
                      </div>
                      <span className="text-slate-500 font-mono">
                        {new Date(h.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
