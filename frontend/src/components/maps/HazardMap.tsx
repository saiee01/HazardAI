import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Mountain, Flame, Layers, MapPin, X, Globe, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { usePredictionHistory } from '../../hooks/usePredictionHistory';
import { getRiskColor, generateId } from '../../utils';
import { RiskBadge } from '../common/RiskIndicator';
import { LoadingSpinner } from '../common/Feedback';
import PageHeader from '../common/PageHeader';
import type { LandslideInput, WildfireInput, RegionSummary } from '../../types';

interface PanelPrediction {
  type: 'landslide' | 'wildfire';
  source: 'live' | 'saved';
  lat: number;
  lng: number;
  probability: number;
  risk_level: string;
  model_version?: string;
  geographical_scope?: string;
  state_name?: string | null;
  warning?: string | null;
  timestamp?: string;
  envSummary?: {
    rainfall: number;
    elevation: number;
    slope: number;
    temperature?: number;
    humidity?: number;
  };
  loading: boolean;
  error?: string;
}

export default function HazardMap() {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const boundaryLayerRef = useRef<L.GeoJSON | null>(null);
  const statesLayerRef = useRef<L.GeoJSON | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [activeLayers, setActiveLayers] = useState({
    landslide: true,
    wildfire: true,
    statesBoundary: true,
    localBoundary: true,
  });

  const [regions, setRegions] = useState<RegionSummary[]>([]);
  const [selectedStateId, setSelectedStateId] = useState<string>('all_india');
  const [selectedRegionInfo, setSelectedRegionInfo] = useState<RegionSummary | null>(null);

  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [panel, setPanel] = useState<PanelPrediction | null>(null);
  const { history, add, clear } = usePredictionHistory();

  // Load regions metadata
  useEffect(() => {
    api.getRegions()
      .then(res => {
        setRegions(res.regions || []);
      })
      .catch(() => {
        // Fallback defaults
      });
  }, []);

  // Initialize Map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Centered on India
    const map = L.map(containerRef.current, {
      center: [22.5937, 78.9629],
      zoom: 5,
      minZoom: 4,
      maxZoom: 18,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);

    // Load India States boundary
    fetch('/india_states.geojson')
      .then(r => r.json())
      .then(gj => {
        statesLayerRef.current = L.geoJSON(gj, {
          style: {
            color: '#64748b',
            weight: 1.2,
            opacity: 0.6,
            fillOpacity: 0.02,
            fillColor: '#38bdf8',
          },
        }).addTo(map);
      })
      .catch(() => {});

    // Load Uttarakhand high-resolution boundary
    fetch('/uttarakhand_boundary.geojson')
      .then(r => r.json())
      .then(gj => {
        boundaryLayerRef.current = L.geoJSON(gj, {
          style: {
            color: '#3b82f6',
            weight: 2,
            opacity: 0.8,
            fillOpacity: 0.05,
            fillColor: '#3b82f6',
          },
        }).addTo(map);
      })
      .catch(() => {});

    map.on('click', (e) => {
      setSelectedLocation({ lat: e.latlng.lat, lng: e.latlng.lng });
      setPanel(null);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      boundaryLayerRef.current = null;
      statesLayerRef.current = null;
    };
  }, []);

  // Handle State Selection change
  const handleStateChange = (stateId: string) => {
    setSelectedStateId(stateId);
    if (!mapRef.current) return;

    if (stateId === 'all_india') {
      setSelectedRegionInfo(null);
      mapRef.current.setView([22.5937, 78.9629], 5);
      return;
    }

    const reg = regions.find(r => r.state_id === stateId);
    if (reg) {
      setSelectedRegionInfo(reg);
      const bounds = L.latLngBounds(
        [reg.min_lat, reg.min_lon],
        [reg.max_lat, reg.max_lon]
      );
      mapRef.current.fitBounds(bounds, { padding: [30, 30] });
    }
  };

  // Render Markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    history.forEach(entry => {
      const prob = 'fire_probability' in entry.result ? entry.result.fire_probability : entry.result.landslide_probability;
      const color = getRiskColor(entry.result.risk_level);
      const isWildfire = entry.type === 'wildfire';

      const icon = L.divIcon({
        html: `<div title="${entry.type}" style="width:14px;height:14px;background:${color};border:2px solid white;border-radius:${isWildfire ? '3px' : '50%'};box-shadow:0 2px 6px rgba(0,0,0,0.5);opacity:0.9"></div>`,
        className: '',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });

      const marker = L.marker([entry.latitude, entry.longitude], { icon });
      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setSelectedLocation({ lat: entry.latitude, lng: entry.longitude });
        const inp = entry.input as Partial<WildfireInput & LandslideInput>;
        setPanel({
          type: entry.type,
          source: 'saved',
          lat: entry.latitude,
          lng: entry.longitude,
          probability: prob,
          risk_level: entry.result.risk_level,
          model_version: entry.result.model_version,
          geographical_scope: entry.result.geographical_scope,
          state_name: entry.result.state_name,
          warning: entry.result.warning,
          timestamp: entry.timestamp,
          envSummary:
            inp.rainfall !== undefined && inp.elevation !== undefined && inp.slope !== undefined
              ? {
                  rainfall: inp.rainfall,
                  elevation: inp.elevation,
                  slope: inp.slope,
                  temperature: inp.temperature,
                  humidity: inp.humidity,
                }
              : undefined,
          loading: false,
        });
      });
      marker.bindPopup(`
        <div style="min-width:180px;font-size:13px">
          <div style="font-weight:600;margin-bottom:4px;color:${color}">
            ${entry.type === 'wildfire' ? '🔥 Wildfire Risk' : '🏔️ Landslide Risk'} (Saved)
          </div>
          <div>Probability: <strong>${(prob * 100).toFixed(1)}%</strong></div>
          <div>Risk Level: <strong style="color:${color}">${entry.result.risk_level}</strong></div>
          ${entry.result.geographical_scope ? `<div style="font-size:11px;color:#38bdf8;margin-top:2px">${entry.result.geographical_scope}</div>` : ''}
          <div style="color:#94a3b8;font-size:11px;margin-top:4px">${entry.latitude.toFixed(4)}°N, ${entry.longitude.toFixed(4)}°E</div>
        </div>
      `, { maxWidth: 240 });

      if ((isWildfire && activeLayers.wildfire) || (!isWildfire && activeLayers.landslide)) {
        marker.addTo(layer);
      }
    });
  }, [history, activeLayers]);

  // Toggle boundary visibility
  useEffect(() => {
    if (!mapRef.current) return;
    if (boundaryLayerRef.current) {
      if (activeLayers.localBoundary) boundaryLayerRef.current.addTo(mapRef.current);
      else boundaryLayerRef.current.removeFrom(mapRef.current);
    }
    if (statesLayerRef.current) {
      if (activeLayers.statesBoundary) statesLayerRef.current.addTo(mapRef.current);
      else statesLayerRef.current.removeFrom(mapRef.current);
    }
  }, [activeLayers.localBoundary, activeLayers.statesBoundary]);

  const runPrediction = async (type: 'landslide' | 'wildfire') => {
    if (!selectedLocation) return;
    setPanel({
      type,
      source: 'live',
      lat: selectedLocation.lat,
      lng: selectedLocation.lng,
      probability: 0,
      risk_level: '',
      loading: true,
    });

    try {
      const env = await api.fetchEnvironmentalData({
        latitude: parseFloat(selectedLocation.lat.toFixed(6)),
        longitude: parseFloat(selectedLocation.lng.toFixed(6)),
        hazard_type: type,
      });

      if (
        env.data_status === 'error' ||
        env.rainfall === null ||
        env.elevation === null ||
        env.slope === null ||
        env.aspect === null
      ) {
        throw new Error(
          env.message ||
            `Live terrain/rainfall data unavailable for (${selectedLocation.lat.toFixed(5)}, ${selectedLocation.lng.toFixed(5)}).`
        );
      }

      if (type === 'landslide') {
        const input: LandslideInput = {
          latitude: env.latitude,
          longitude: env.longitude,
          rainfall: env.rainfall,
          elevation: env.elevation,
          slope: env.slope,
          aspect: env.aspect,
        };
        const res = await api.predictLandslide(input);
        setPanel({
          type,
          source: 'live',
          lat: env.latitude,
          lng: env.longitude,
          probability: res.landslide_probability,
          risk_level: res.risk_level,
          model_version: res.model_version,
          geographical_scope: res.geographical_scope,
          state_name: env.location_name || res.state_name,
          warning: res.warning,
          envSummary: {
            rainfall: env.rainfall,
            elevation: env.elevation,
            slope: env.slope,
          },
          loading: false,
        });
        add({
          id: generateId(),
          type,
          timestamp: new Date().toISOString(),
          input,
          result: res,
          latitude: env.latitude,
          longitude: env.longitude,
        });
      } else {
        if (
          env.temperature === null ||
          env.humidity === null ||
          env.wind_speed === null ||
          env.wind_direction === null
        ) {
          throw new Error('Live weather fields are unavailable for this coordinate.');
        }
        const input: WildfireInput = {
          latitude: env.latitude,
          longitude: env.longitude,
          rainfall: env.rainfall,
          elevation: env.elevation,
          slope: env.slope,
          aspect: env.aspect,
          temperature: env.temperature,
          humidity: env.humidity,
          wind_speed: env.wind_speed,
          wind_direction: env.wind_direction,
        };
        const res = await api.predictWildfire(input);
        setPanel({
          type,
          source: 'live',
          lat: env.latitude,
          lng: env.longitude,
          probability: res.fire_probability,
          risk_level: res.risk_level,
          model_version: res.model_version,
          geographical_scope: res.geographical_scope,
          state_name: env.location_name || res.state_name,
          warning: res.warning,
          envSummary: {
            rainfall: env.rainfall,
            elevation: env.elevation,
            slope: env.slope,
            temperature: env.temperature,
            humidity: env.humidity,
          },
          loading: false,
        });
        add({
          id: generateId(),
          type,
          timestamp: new Date().toISOString(),
          input,
          result: res,
          latitude: env.latitude,
          longitude: env.longitude,
        });
      }
    } catch (err) {
      setPanel(p => p ? { ...p, loading: false, error: err instanceof Error ? err.message : 'Prediction failed' } : null);
    }
  };

  return (
    <div className="space-y-4 h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <PageHeader
          title="National Multi-Hazard Map (India-Wide)"
          subtitle="Explore landslide and wildfire risk across 35 States & UTs with region-aware machine learning"
          icon={<Globe size={22} className="text-cyan-400" />}
        />

        {/* State Selection Dropdown */}
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-700/60 p-2 rounded-xl">
          <MapPin size={16} className="text-slate-400 ml-1" />
          <select
            value={selectedStateId}
            onChange={(e) => handleStateChange(e.target.value)}
            className="bg-transparent text-sm text-slate-200 font-medium focus:outline-none cursor-pointer pr-4"
          >
            <option value="all_india" className="bg-slate-900 text-slate-200">🇮🇳 All India (National View)</option>
            {regions.map((r) => (
              <option key={r.state_id} value={r.state_id} className="bg-slate-900 text-slate-200">
                {r.state_name} ({r.validation_status.split(' ')[0]})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Selected State Validation Profile Banner */}
      {selectedRegionInfo && (
        <div className="card p-3 bg-slate-900/80 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-cyan-400 flex-shrink-0" />
            <span className="text-slate-300 font-medium">{selectedRegionInfo.state_name} Profile:</span>
            <span className="px-2 py-0.5 rounded-full bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 font-semibold">
              {selectedRegionInfo.validation_status}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <span>Supported Hazards:</span>
            {selectedRegionInfo.supported_hazards.map(h => (
              <span key={h} className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 capitalize font-mono text-[11px]">
                {h === 'wildfire' ? '🔥 Wildfire' : '🏔️ Landslide'}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4" style={{ height: 'calc(100vh - 240px)', minHeight: 520 }}>
        <div className="xl:col-span-3 card overflow-hidden relative" style={{ minHeight: 480 }}>
          <div ref={containerRef} className="w-full h-full" style={{ minHeight: 480 }} />

          {/* Layer Controls */}
          <div className="absolute top-3 right-3 z-[1000] bg-slate-900/95 border border-slate-700/50 rounded-xl p-3 backdrop-blur-sm shadow-xl">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">Layers</p>
            {[
              { key: 'statesBoundary', label: 'India States Grid', color: '#64748b' },
              { key: 'localBoundary', label: 'Uttarakhand High-Res', color: '#3b82f6' },
              { key: 'landslide', label: 'Landslide Markers', color: '#3b82f6' },
              { key: 'wildfire', label: 'Wildfire Markers', color: '#f97316' },
            ].map(({ key, label, color }) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={activeLayers[key as keyof typeof activeLayers]}
                  onChange={() => setActiveLayers(p => ({ ...p, [key]: !p[key as keyof typeof p] }))}
                  className="rounded"
                />
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: color }} />
                <span className="text-xs text-slate-300">{label}</span>
              </label>
            ))}
          </div>

          {/* Risk Legend */}
          <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/95 border border-slate-700/50 rounded-xl p-3 backdrop-blur-sm">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">Risk Legend</p>
            {[['Low', '#10b981'], ['Moderate', '#f59e0b'], ['High', '#f97316'], ['Very High', '#ef4444']].map(([label, color]) => (
              <div key={label} className="flex items-center gap-2 py-0.5">
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: color }} />
                <span className="text-xs text-slate-300">{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Action Panel */}
        <div className="space-y-3 overflow-y-auto">
          {selectedLocation ? (
            <div className="card p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                  <MapPin size={14} className="text-green-400" /> Selected Location
                </h3>
                <button onClick={() => { setSelectedLocation(null); setPanel(null); }} className="text-slate-500 hover:text-slate-300">
                  <X size={14} />
                </button>
              </div>
              <div className="text-xs text-slate-400 space-y-1 mb-4">
                <p>Lat: <span className="text-slate-200 font-mono">{selectedLocation.lat.toFixed(5)}°N</span></p>
                <p>Lng: <span className="text-slate-200 font-mono">{selectedLocation.lng.toFixed(5)}°E</span></p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-slate-500 uppercase tracking-wider">Run Multi-Hazard Inference</p>
                <button onClick={() => runPrediction('landslide')} disabled={panel?.loading} className="btn-primary w-full text-sm flex items-center justify-center gap-2">
                  <Mountain size={14} /> Landslide Model
                </button>
                <button
                  onClick={() => runPrediction('wildfire')}
                  disabled={panel?.loading}
                  className="w-full text-sm flex items-center justify-center gap-2 font-medium px-4 py-2 rounded-lg transition-all duration-200 disabled:opacity-50"
                  style={{ background: '#ea580c', color: 'white' }}
                >
                  <Flame size={14} /> Wildfire Model
                </button>
              </div>
              <p className="text-[10px] text-slate-500 mt-3 leading-relaxed">
                Automatically routes to Specialized Uttarakhand Model (if within boundary) or India National Model.
              </p>
            </div>
          ) : (
            <div className="card p-4 text-center">
              <MapPin size={28} className="mx-auto mb-2 text-slate-600" />
              <p className="text-sm text-slate-400">Click anywhere in India to inspect risk and run regional predictions</p>
            </div>
          )}

          {/* Prediction Result Card */}
          {panel && (
            <div className="card p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  {panel.type === 'wildfire' ? <Flame size={15} className="text-orange-400" /> : <Mountain size={15} className="text-blue-400" />}
                  <h3 className="text-sm font-semibold text-slate-300 capitalize">
                    {panel.type} Result{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      ({panel.source === 'saved' ? 'Saved Marker' : 'Live Weather'})
                    </span>
                  </h3>
                </div>
                {panel.state_name && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                    {panel.state_name}
                  </span>
                )}
              </div>

              {panel.loading ? (
                <div className="flex justify-center py-4"><LoadingSpinner label="Running Model..." /></div>
              ) : panel.error ? (
                <p className="text-xs text-red-400">{panel.error}</p>
              ) : (
                <div className="space-y-3">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-slate-100">{(panel.probability * 100).toFixed(1)}%</div>
                    <div className="text-xs text-slate-400 mt-1">Hazard Probability</div>
                  </div>
                  <div className="flex justify-center">
                    <RiskBadge level={panel.risk_level} size="md" />
                  </div>

                  {/* Model & Scope Attribution */}
                  <div className="mt-3 p-2 bg-slate-900 rounded-lg border border-slate-800 text-[11px] space-y-1">
                    {panel.envSummary && (
                      <div className="pb-1.5 mb-1.5 border-b border-slate-800 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-400">
                        <span>Rain (24h): <strong className="text-slate-200">{panel.envSummary.rainfall.toFixed(1)} mm</strong></span>
                        <span>Slope: <strong className="text-slate-200">{panel.envSummary.slope.toFixed(1)}°</strong></span>
                        <span>Elev: <strong className="text-slate-200">{panel.envSummary.elevation.toFixed(0)} m</strong></span>
                        {panel.envSummary.temperature !== undefined && (
                          <span>Temp: <strong className="text-slate-200">{panel.envSummary.temperature.toFixed(1)}°C</strong></span>
                        )}
                        {panel.envSummary.humidity !== undefined && (
                          <span>Humidity: <strong className="text-slate-200">{panel.envSummary.humidity.toFixed(0)}%</strong></span>
                        )}
                      </div>
                    )}
                    <div className="flex justify-between text-slate-400">
                      <span>Engine:</span>
                      <span className="text-cyan-300 font-mono">{panel.geographical_scope || 'National Model'}</span>
                    </div>
                    {panel.model_version && (
                      <div className="flex justify-between text-slate-400">
                        <span>Version:</span>
                        <span className="text-slate-300 font-mono">{panel.model_version}</span>
                      </div>
                    )}
                  </div>

                  {panel.warning && (
                    <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded text-[10px] text-amber-300 flex items-start gap-1.5">
                      <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" />
                      <span>{panel.warning}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Model Coverage & Regional Status */}
          <div className="card p-4">
            <div className="flex items-center gap-2 mb-2">
              <Layers size={14} className="text-slate-400" />
              <p className="text-xs font-semibold text-slate-300">National Coverage Status</p>
            </div>
            <div className="text-xs text-slate-400 space-y-1.5">
              <div className="flex justify-between">
                <span>States & UTs Covered:</span>
                <strong className="text-slate-200">35 Divisions</strong>
              </div>
              <div className="flex justify-between">
                <span>Districts Mapped:</span>
                <strong className="text-slate-200">594 Districts</strong>
              </div>
              <div className="flex justify-between">
                <span>Historical Events:</span>
                <strong className="text-slate-200">24,941 Events</strong>
              </div>
              <p className="mt-2 text-[10px] text-slate-500 leading-relaxed border-t border-slate-800 pt-2">
                All India model utilizes spatially stratified cross-validation to prevent geographical leakage.
              </p>
              {history.length > 0 && (
                <button
                  onClick={() => { clear(); setPanel(null); }}
                  className="mt-2 w-full py-1.5 text-[11px] rounded-lg border border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
                >
                  Clear Map Markers ({history.length})
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
