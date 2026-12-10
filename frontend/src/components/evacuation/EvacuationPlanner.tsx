import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Route,
  MapPin,
  AlertTriangle,
  Send,
  RotateCcw,
  Navigation,
  Home,
  Shield,
  Phone,
  Sparkles,
  ArrowUp,
  CornerUpRight,
  CornerUpLeft,
  RotateCw,
  Flag,
  Compass,
  ChevronRight,
  ListOrdered,
  ArrowUpDown,
  Search,
  X,
  Info,
} from 'lucide-react';
import { api } from '../../services/api';
import PageHeader from '../common/PageHeader';
import { RiskBadge } from '../common/RiskIndicator';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { INDIA_BOUNDS, INDIA_LOCATIONS, getRiskColor } from '../../utils';
import type {
  RouteRequest,
  EvacuationRouteResponse,
  EvacuationRoute,
  NavigationStep,
  HomestayRecommendation,
  HomestayResponse,
} from '../../types';

// ─── Geocode types ────────────────────────────────────────────────────────────
interface GeocodeSuggestion {
  place_id: string;
  display_name: string;
  lat: number;
  lon: number;
}

// ─── Default request (Dehradun → Rishikesh) ──────────────────────────────────
const DEFAULT_REQUEST: RouteRequest = {
  start_latitude: 30.3165,
  start_longitude: 78.0322,
  end_latitude: 30.0869,
  end_longitude: 78.2676,
  avoid_high_risk: true,
  max_risk_threshold: 0.70,
  include_alternative_routes: true,
  gamma: 2.0,
};

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

// ─── Geocode hook ─────────────────────────────────────────────────────────────
function useGeocodeSearch() {
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback((query: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query || query.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const url = `${BASE_URL}/geocode?q=${encodeURIComponent(query)}&limit=6`;
        const res = await fetch(url);
        const data = await res.json();
        setSuggestions(data.results || []);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 350);
  }, []);

  const clear = () => setSuggestions([]);

  return { suggestions, loading, search, clear };
}

// ─── Location search input component ─────────────────────────────────────────
interface LocationSearchProps {
  label: string;
  lat: number;
  lon: number;
  color: 'green' | 'red';
  onSelect: (lat: number, lon: number, name: string) => void;
  onPickMap: () => void;
  isPicking: boolean;
}

function LocationSearch({ label, lat, lon, color, onSelect, onPickMap, isPicking }: LocationSearchProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const { suggestions, loading, search, clear } = useGeocodeSearch();
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Filter quick-select locations
  const quickMatches = query.length >= 1
    ? INDIA_LOCATIONS.filter(l =>
        l.name.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 4)
    : [];

  const handleChange = (v: string) => {
    setQuery(v);
    search(v);
  };

  const handleSelect = (sug: GeocodeSuggestion) => {
    setQuery(sug.display_name.split(',').slice(0, 2).join(','));
    onSelect(sug.lat, sug.lon, sug.display_name);
    clear();
    setFocused(false);
  };

  const colorClass = color === 'green'
    ? { ring: 'ring-green-500/40', dot: 'bg-green-500', btn: 'border-green-500 text-green-400 bg-green-500/10' }
    : { ring: 'ring-red-500/40', dot: 'bg-red-500', btn: 'border-red-500 text-red-400 bg-red-500/10' };

  const allSuggestions: GeocodeSuggestion[] = [
    ...quickMatches.map(l => ({ place_id: l.name, display_name: l.name, lat: l.lat, lon: l.lng })),
    ...suggestions.filter(s => !quickMatches.some(q => Math.abs(q.lat - s.lat) < 0.01)),
  ].slice(0, 7);

  const showDropdown = focused && (allSuggestions.length > 0 || loading);

  return (
    <div className="space-y-1" ref={wrapRef}>
      <label className="label flex items-center gap-1.5">
        <span className={`w-2 h-2 rounded-full ${colorClass.dot}`} />
        {label}
      </label>
      <div className="relative flex gap-1.5">
        <div className="flex-1 relative">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            placeholder="Search city, town, address…"
            className="input-field text-xs pl-7 pr-6"
            onChange={e => handleChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 200)}
          />
          {query && (
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              onMouseDown={e => { e.preventDefault(); setQuery(''); clear(); }}
            >
              <X size={11} />
            </button>
          )}
          {showDropdown && (
            <div className="absolute z-[2000] top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-56 overflow-y-auto">
              {loading && (
                <div className="px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
                  <LoadingSpinner size="sm" /> Searching…
                </div>
              )}
              {allSuggestions.map(s => (
                <button
                  key={s.place_id + s.lat}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800 text-slate-300 flex items-start gap-2 border-b border-slate-800 last:border-0"
                  onMouseDown={() => handleSelect(s)}
                >
                  <MapPin size={11} className={`flex-shrink-0 mt-0.5 ${colorClass.dot === 'bg-green-500' ? 'text-green-400' : 'text-red-400'}`} />
                  <span className="truncate">{s.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={onPickMap}
          title="Pick on map"
          className={`px-2 rounded-lg border text-xs transition-colors flex-shrink-0 ${
            isPicking ? colorClass.btn : 'border-slate-600 text-slate-400 hover:border-slate-500'
          }`}
        >
          <MapPin size={12} />
        </button>
      </div>
      <p className="text-[10px] text-slate-500 font-mono">
        {lat.toFixed(4)}°N, {lon.toFixed(4)}°E
      </p>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function EvacuationPlanner() {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const routeLayersRef = useRef<L.LayerGroup | null>(null);
  const shelterLayersRef = useRef<L.LayerGroup | null>(null);

  const [mode, setMode] = useState<'route' | 'shelters'>('route');
  const [request, setRequest] = useState<RouteRequest>(DEFAULT_REQUEST);
  const [result, setResult] = useState<EvacuationRouteResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [pickingMode, setPickingMode] = useState<'start' | 'end' | 'user' | null>(null);

  // Turn-by-Turn Navigation & Active Step State
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [routeViewTab, setRouteViewTab] = useState<'steps' | 'overview'>('steps');
  const activeStepMarkerRef = useRef<L.Marker | null>(null);

  // Safe Shelters Recommendation State
  const [shelterRadius, setShelterRadius] = useState<number>(50.0);
  const [sheltersOnly, setSheltersOnly] = useState<boolean>(false);
  const [shelterResult, setShelterResult] = useState<HomestayResponse | null>(null);
  const [shelterLoading, setShelterLoading] = useState<boolean>(false);

  // Map initialisation
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [INDIA_BOUNDS.centerLat, INDIA_BOUNDS.centerLng],
      zoom: 5,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors', maxZoom: 19,
    }).addTo(map);

    routeLayersRef.current = L.layerGroup().addTo(map);
    shelterLayersRef.current = L.layerGroup().addTo(map);

    map.on('click', (e) => {
      if (pickingMode === 'start' || pickingMode === 'user') {
        setRequest(r => ({ ...r, start_latitude: parseFloat(e.latlng.lat.toFixed(5)), start_longitude: parseFloat(e.latlng.lng.toFixed(5)) }));
        setPickingMode(null);
      } else if (pickingMode === 'end') {
        setRequest(r => ({ ...r, end_latitude: parseFloat(e.latlng.lat.toFixed(5)), end_longitude: parseFloat(e.latlng.lng.toFixed(5)) }));
        setPickingMode(null);
      }
    });

    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, [pickingMode]);

  useEffect(() => {
    if (!mapRef.current) return;
    const container = mapRef.current.getContainer();
    container.style.cursor = pickingMode ? 'crosshair' : '';
  }, [pickingMode]);

  // Update start/end markers when no route result is displayed
  useEffect(() => {
    const layer = routeLayersRef.current;
    if (!layer || result) return;

    layer.clearLayers();
    const startIcon = L.divIcon({ html: '<div style="width:14px;height:14px;background:#22c55e;border:3px solid white;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.5)"></div>', className: '', iconSize: [14, 14], iconAnchor: [7, 7] });
    const endIcon = L.divIcon({ html: '<div style="width:14px;height:14px;background:#ef4444;border:3px solid white;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.5)"></div>', className: '', iconSize: [14, 14], iconAnchor: [7, 7] });
    L.marker([request.start_latitude, request.start_longitude], { icon: startIcon }).bindPopup('Origin / Current Location').addTo(layer);
    if (mode === 'route') {
      L.marker([request.end_latitude, request.end_longitude], { icon: endIcon }).bindPopup('Destination').addTo(layer);
    }
  }, [request.start_latitude, request.start_longitude, request.end_latitude, request.end_longitude, result, mode]);

  // Render Evacuation Routes
  useEffect(() => {
    if (!result || !routeLayersRef.current || !mapRef.current) return;
    const layer = routeLayersRef.current;
    layer.clearLayers();

    if (activeStepMarkerRef.current) {
      activeStepMarkerRef.current.remove();
      activeStepMarkerRef.current = null;
    }

    const drawRoute = (route: EvacuationRoute, isSelected: boolean) => {
      if (route.path_coordinates.length < 2) return;
      const coords = route.path_coordinates.map(([lat, lng]) => [lat, lng] as [number, number]);

      if (isSelected) {
        L.polyline(coords, { color: '#1d4ed8', weight: 8, opacity: 0.4, lineCap: 'round', lineJoin: 'round' }).addTo(layer);
        L.polyline(coords, {
          color: '#3b82f6', weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round',
        }).bindPopup(`
          <div style="font-size:13px; color:#f8fafc; min-width:180px">
            <strong style="color:#60a5fa">${route.route_name || 'Selected Evacuation Route'}</strong><br/>
            Provider: <b>${route.routing_provider || 'OpenStreetMap Road Network'}</b><br/>
            Distance: <b>${route.total_distance_km.toFixed(1)} km</b><br/>
            Drive Time: <b>${route.estimated_time_minutes ? Math.round(route.estimated_time_minutes) + ' mins' : 'N/A'}</b><br/>
            Risk Level: <span style="color:${getRiskColor(route.overall_risk_level)};font-weight:bold">${route.overall_risk_level} (${(route.overall_hazard_risk * 100).toFixed(0)}%)</span>
          </div>
        `).addTo(layer);
      } else {
        const altLine = L.polyline(coords, {
          color: '#64748b', weight: 4, opacity: 0.65, dashArray: '6 6', lineCap: 'round', lineJoin: 'round',
        }).bindPopup(`
          <div style="font-size:13px; color:#f8fafc">
            <strong style="color:#cbd5e1">${route.route_name || 'Alternative Route'}</strong><br/>
            Distance: <b>${route.total_distance_km.toFixed(1)} km</b><br/>
            Drive Time: <b>${route.estimated_time_minutes ? Math.round(route.estimated_time_minutes) + ' mins' : 'N/A'}</b><br/>
            Risk Level: <span style="color:${getRiskColor(route.overall_risk_level)};font-weight:bold">${route.overall_risk_level}</span><br/>
            <span style="color:#38bdf8;font-size:11px">Click route to select</span>
          </div>
        `).addTo(layer);
        altLine.on('click', () => { setSelectedRouteId(route.route_id); setActiveStep(null); });
      }
    };

    const allRoutes = [
      ...(result.primary_route ? [result.primary_route] : []),
      ...result.alternative_routes,
    ];
    const nonSelected = allRoutes.filter(r => r.route_id !== selectedRouteId);
    const selected = allRoutes.find(r => r.route_id === selectedRouteId) || result.primary_route;

    nonSelected.forEach(r => drawRoute(r, false));
    if (selected) drawRoute(selected, true);

    const startIcon = L.divIcon({
      html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:24px;height:24px;"><div style="position:absolute;width:24px;height:24px;background:#22c55e;opacity:0.3;border-radius:50%;"></div><div style="width:14px;height:14px;background:#22c55e;border:2px solid #ffffff;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.6);"></div></div>`,
      className: '', iconSize: [24, 24], iconAnchor: [12, 12],
    });
    const endIcon = L.divIcon({
      html: `<div style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;background:#ef4444;border:2px solid #ffffff;border-radius:6px;box-shadow:0 3px 8px rgba(0,0,0,0.6);color:white;font-weight:bold;font-size:13px;">🏁</div>`,
      className: '', iconSize: [26, 26], iconAnchor: [13, 26],
    });
    L.marker([request.start_latitude, request.start_longitude], { icon: startIcon }).bindPopup('<b>Origin Point</b>').addTo(layer);
    L.marker([request.end_latitude, request.end_longitude], { icon: endIcon }).bindPopup('<b>Safe Destination</b>').addTo(layer);

    const activeCoords = selected?.path_coordinates || [];
    const allCoords: [number, number][] = [
      [request.start_latitude, request.start_longitude],
      [request.end_latitude, request.end_longitude],
      ...activeCoords.map(([la, lg]) => [la, lg] as [number, number]),
    ];
    if (allCoords.length > 1) mapRef.current.fitBounds(L.latLngBounds(allCoords), { padding: [35, 35] });
  }, [result, selectedRouteId, request.start_latitude, request.start_longitude, request.end_latitude, request.end_longitude]);

  // Focus and highlight a specific navigation step on map
  const focusStep = (step: NavigationStep) => {
    setActiveStep(step.step_number);
    if (!mapRef.current || !step.location || step.location.length < 2) return;

    if (activeStepMarkerRef.current) activeStepMarkerRef.current.remove();

    const stepIcon = L.divIcon({
      html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;background:#2563eb;color:white;font-weight:bold;font-size:12px;border:3px solid #ffffff;border-radius:50%;box-shadow:0 0 15px rgba(37,99,235,0.9);">${step.step_number}</div>`,
      className: '', iconSize: [28, 28], iconAnchor: [14, 14],
    });

    const marker = L.marker([step.location[0], step.location[1]], { icon: stepIcon })
      .bindPopup(`
        <div style="font-size:12px;color:#f8fafc;min-width:160px">
          <strong style="color:#60a5fa">Step ${step.step_number}</strong><br/>
          <b>${step.instruction}</b><br/>
          ${step.road_name ? `<span style="color:#94a3b8">Road: ${step.road_name}</span><br/>` : ''}
          <span style="color:#cbd5e1">Distance: ${formatDistance(step.distance_km)}</span>
          ${step.duration_minutes ? ` &bull; ${step.duration_minutes} min` : ''}
        </div>
      `)
      .addTo(mapRef.current)
      .openPopup();

    activeStepMarkerRef.current = marker;
    mapRef.current.panTo([step.location[0], step.location[1]], { animate: true });
  };

  // Render Shelters on Map
  useEffect(() => {
    if (!shelterLayersRef.current || !mapRef.current) return;
    const layer = shelterLayersRef.current;
    layer.clearLayers();
    if (!shelterResult || shelterResult.recommendations.length === 0) return;

    shelterResult.recommendations.forEach((rec, idx) => {
      const color = rec.is_emergency_shelter ? '#ef4444' : '#10b981';
      const icon = L.divIcon({
        html: `<div style="width:24px;height:24px;background:#1e293b;border:2px solid ${color};border-radius:6px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.5);font-size:11px;font-weight:bold;color:${color}">#${idx + 1}</div>`,
        className: '', iconSize: [24, 24], iconAnchor: [12, 12],
      });
      const marker = L.marker([rec.latitude, rec.longitude], { icon });
      marker.bindPopup(`
        <div style="font-size:12px; color:#f1f5f9; min-width:180px">
          <strong style="font-size:13px; color:${color}">${rec.name || 'Emergency Facility'}</strong><br/>
          Type: <b>${rec.facility_type}</b><br/>
          Safety Score: <b>${rec.recommendation_score.toFixed(1)} / 100</b><br/>
          Risk Level: <b style="color:${getRiskColor(rec.risk_level)}">${rec.risk_level}</b><br/>
          Distance: <b>${rec.distance_from_user_km.toFixed(1)} km</b><br/>
          ${rec.contact_phone ? `Phone: <a href="tel:${rec.contact_phone}" style="color:#38bdf8">${rec.contact_phone}</a>` : ''}
        </div>
      `);
      marker.addTo(layer);
    });

    const coords: [number, number][] = [
      [request.start_latitude, request.start_longitude],
      ...shelterResult.recommendations.map(s => [s.latitude, s.longitude] as [number, number]),
    ];
    mapRef.current.fitBounds(L.latLngBounds(coords), { padding: [40, 40] });
  }, [shelterResult, request.start_latitude, request.start_longitude]);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    setSelectedRouteId(null);
    setActiveStep(null);
    try {
      const res = await api.planEvacuationRoute(request);
      if (res.status !== 'success' || !res.primary_route) {
        setError(res.message || 'No navigable road route could be calculated for these coordinates.');
      }
      setResult(res);
      if (res.primary_route) {
        setSelectedRouteId(res.primary_route.route_id);
        if (res.primary_route.steps && res.primary_route.steps.length > 0) {
          setRouteViewTab('steps');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Route planning failed');
    } finally {
      setLoading(false);
    }
  };

  const handleFindShelters = async () => {
    setShelterLoading(true);
    setError(null);
    setShelterResult(null);
    try {
      const res = await api.recommendHomestays({
        user_latitude: request.start_latitude,
        user_longitude: request.start_longitude,
        max_distance_km: shelterRadius,
        emergency_shelters_only: sheltersOnly,
        top_n: 6,
        w_location_safety: 0.4,
        w_route_safety: 0.4,
        w_proximity: 0.2,
      });
      setShelterResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to query accommodations');
    } finally {
      setShelterLoading(false);
    }
  };

  const evacuateToShelter = (shelter: HomestayRecommendation) => {
    setRequest(r => ({ ...r, end_latitude: shelter.latitude, end_longitude: shelter.longitude }));
    setMode('route');
    setTimeout(() => { handleSubmit(); }, 100);
  };

  const handleSwapLocations = () => {
    setRequest(r => ({
      ...r,
      start_latitude: r.end_latitude,
      start_longitude: r.end_longitude,
      end_latitude: r.start_latitude,
      end_longitude: r.start_longitude,
    }));
    setResult(null);
    setError(null);
  };

  const handleReset = () => {
    setRequest(DEFAULT_REQUEST);
    setResult(null);
    setShelterResult(null);
    setError(null);
    setSelectedRouteId(null);
    setActiveStep(null);
    if (activeStepMarkerRef.current) {
      activeStepMarkerRef.current.remove();
      activeStepMarkerRef.current = null;
    }
    routeLayersRef.current?.clearLayers();
    shelterLayersRef.current?.clearLayers();
    mapRef.current?.setView([INDIA_BOUNDS.centerLat, INDIA_BOUNDS.centerLng], 5);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="India-Wide Evacuation & Route Navigation"
        subtitle="Real road-network routing via OSRM · Hazard-aware pathfinding · Turn-by-turn navigation"
        icon={<Route size={22} className="text-purple-400" />}
      />

      {/* Coverage notice */}
      <div className="card border border-blue-500/20 bg-blue-500/5 p-3 flex items-start gap-3">
        <Info size={15} className="text-blue-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-300 leading-relaxed">
          <strong>India-Wide Road Routing &amp; Hazard Prediction</strong> — Routes follow real OpenStreetMap road geometry via OSRM across all Indian states and union territories, integrated with India-wide National Wildfire &amp; Landslide Random Forest models.
        </p>
      </div>

      {/* Mode Selector */}
      <div className="flex gap-2">
        <button
          onClick={() => setMode('route')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            mode === 'route' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Navigation size={14} />
          Route Navigation (A → B)
        </button>
        <button
          onClick={() => setMode('shelters')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            mode === 'shelters' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Home size={14} />
          Find Safe Shelters (MCDA)
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4" style={{ minHeight: 520 }}>
        <div className="space-y-3">
          {mode === 'route' ? (
            <div className="card p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <Navigation size={14} className="text-green-400" /> Route Configuration
              </h3>

              <div className="space-y-3">
                {/* Origin */}
                <LocationSearch
                  label="Origin / Start Location"
                  lat={request.start_latitude}
                  lon={request.start_longitude}
                  color="green"
                  onSelect={(lat, lon) => setRequest(r => ({ ...r, start_latitude: lat, start_longitude: lon }))}
                  onPickMap={() => setPickingMode(pickingMode === 'start' ? null : 'start')}
                  isPicking={pickingMode === 'start'}
                />

                {/* Swap button */}
                <div className="flex justify-center">
                  <button
                    onClick={handleSwapLocations}
                    title="Swap origin and destination"
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 hover:text-slate-200 text-xs transition-colors"
                  >
                    <ArrowUpDown size={12} /> Swap
                  </button>
                </div>

                {/* Destination */}
                <LocationSearch
                  label="Safe Destination"
                  lat={request.end_latitude}
                  lon={request.end_longitude}
                  color="red"
                  onSelect={(lat, lon) => setRequest(r => ({ ...r, end_latitude: lat, end_longitude: lon }))}
                  onPickMap={() => setPickingMode(pickingMode === 'end' ? null : 'end')}
                  isPicking={pickingMode === 'end'}
                />

                {/* Quick select – India-wide */}
                <div>
                  <label className="label">Quick Select Indian City</label>
                  <select
                    className="input-field text-xs"
                    value=""
                    onChange={e => {
                      const loc = INDIA_LOCATIONS.find(l => l.name === e.target.value);
                      if (loc) setRequest(r => ({ ...r, start_latitude: loc.lat, start_longitude: loc.lng }));
                    }}
                  >
                    <option value="">Set origin to…</option>
                    {INDIA_LOCATIONS.map(d => (
                      <option key={d.name} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label flex items-center justify-between">
                    Max Risk Threshold <span className="text-blue-400 normal-case">{(request.max_risk_threshold * 100).toFixed(0)}%</span>
                  </label>
                  <input type="range" min={0} max={1} step={0.05} value={request.max_risk_threshold}
                    onChange={e => setRequest(r => ({ ...r, max_risk_threshold: parseFloat(e.target.value) }))}
                    className="w-full accent-blue-500" />
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={request.avoid_high_risk} onChange={e => setRequest(r => ({ ...r, avoid_high_risk: e.target.checked }))} className="rounded" />
                    <span className="text-xs text-slate-300">Filter road segments above risk threshold</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={request.include_alternative_routes} onChange={e => setRequest(r => ({ ...r, include_alternative_routes: e.target.checked }))} className="rounded" />
                    <span className="text-xs text-slate-300">Generate alternative routes</span>
                  </label>
                </div>

                {pickingMode && (
                  <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 flex items-center gap-2">
                    <MapPin size={12} />
                    Click anywhere on the map to place {pickingMode === 'start' ? 'origin' : 'destination'}
                  </div>
                )}

                {error && <ErrorMessage message={error} />}

                <div className="flex gap-2 pt-1">
                  <button onClick={handleSubmit} disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2 text-sm">
                    {loading ? <LoadingSpinner size="sm" /> : <Send size={14} />}
                    {loading ? 'Calculating Route…' : 'Find Route'}
                  </button>
                  <button onClick={handleReset} className="btn-secondary flex items-center gap-2 text-sm">
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Safe Accommodations Recommender Form */
            <div className="card p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <Shield size={14} className="text-emerald-400" /> Accommodation Search
              </h3>

              <div className="space-y-3">
                <LocationSearch
                  label="Current Location"
                  lat={request.start_latitude}
                  lon={request.start_longitude}
                  color="green"
                  onSelect={(lat, lon) => setRequest(r => ({ ...r, start_latitude: lat, start_longitude: lon }))}
                  onPickMap={() => setPickingMode(pickingMode === 'user' ? null : 'user')}
                  isPicking={pickingMode === 'user'}
                />

                <div>
                  <label className="label flex items-center justify-between">
                    Search Radius <span className="text-blue-400 normal-case">{shelterRadius} km</span>
                  </label>
                  <input type="range" min={5} max={300} step={5} value={shelterRadius}
                    onChange={e => setShelterRadius(parseFloat(e.target.value))}
                    className="w-full accent-blue-500" />
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={sheltersOnly} onChange={e => setSheltersOnly(e.target.checked)} className="rounded" />
                  <span className="text-xs text-slate-300">Designated Emergency Shelters Only</span>
                </label>

                {error && <ErrorMessage message={error} />}

                <button onClick={handleFindShelters} disabled={shelterLoading} className="btn-primary w-full flex items-center justify-center gap-2 text-sm">
                  {shelterLoading ? <LoadingSpinner size="sm" /> : <Sparkles size={14} />}
                  {shelterLoading ? 'Analyzing Risk…' : 'Recommend Safe Havens'}
                </button>
              </div>
            </div>
          )}

          {/* Route results */}
          {mode === 'route' && result && (
            <div className="card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-300">Evacuation Routes</h3>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded">
                  ✓ Road-Following
                </span>
              </div>

              {/* Route Selector Pills */}
              <div className="space-y-1.5">
                {result.primary_route && (
                  <button
                    onClick={() => { setSelectedRouteId(result.primary_route!.route_id); setActiveStep(null); }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                      selectedRouteId === result.primary_route.route_id
                        ? 'border-blue-500 bg-blue-500/15 shadow-md ring-1 ring-blue-500/30'
                        : 'border-slate-700/60 bg-slate-900/40 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                        {result.primary_route.route_name || 'Primary Road Route'}
                      </span>
                      <RiskBadge level={result.primary_route.overall_risk_level} size="sm" />
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span>Distance: <b className="text-slate-200">{result.primary_route.total_distance_km.toFixed(1)} km</b></span>
                      {result.primary_route.estimated_time_minutes && (
                        <span>Drive: <b className="text-slate-200">{Math.round(result.primary_route.estimated_time_minutes)} min</b></span>
                      )}
                    </div>
                  </button>
                )}

                {result.alternative_routes.map((r, altIdx) => (
                  <button
                    key={r.route_id}
                    onClick={() => { setSelectedRouteId(r.route_id); setActiveStep(null); }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                      selectedRouteId === r.route_id
                        ? 'border-blue-500 bg-blue-500/15 shadow-md ring-1 ring-blue-500/30'
                        : 'border-slate-700/60 bg-slate-900/40 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
                        {r.route_name || `Alternative Route ${altIdx + 1}`}
                      </span>
                      <RiskBadge level={r.overall_risk_level} size="sm" />
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span>Distance: <b className="text-slate-200">{r.total_distance_km.toFixed(1)} km</b></span>
                      {r.estimated_time_minutes && (
                        <span>Drive: <b className="text-slate-200">{Math.round(r.estimated_time_minutes)} min</b></span>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {/* Selected Route detail */}
              {(() => {
                const activeRoute = (result.primary_route?.route_id === selectedRouteId
                  ? result.primary_route
                  : result.alternative_routes.find(r => r.route_id === selectedRouteId)) || result.primary_route;

                if (!activeRoute) return null;

                return (
                  <div className="space-y-2 pt-1 border-t border-slate-800">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-800">
                      <span className="flex items-center gap-1.5 text-blue-400 font-medium">
                        <Compass size={12} />
                        {activeRoute.routing_provider || 'OpenStreetMap Road Network (OSRM)'}
                      </span>
                      <span className="text-slate-400 font-mono text-[10px]">
                        {activeRoute.path_coordinates.length} waypoints
                      </span>
                    </div>

                    {/* View Switcher Tabs */}
                    <div className="flex border-b border-slate-800 pb-1 gap-1">
                      <button
                        onClick={() => setRouteViewTab('steps')}
                        className={`px-3 py-1 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors ${
                          routeViewTab === 'steps' ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <ListOrdered size={12} />
                        Turn-by-Turn ({activeRoute.steps?.length || 0})
                      </button>
                      <button
                        onClick={() => setRouteViewTab('overview')}
                        className={`px-3 py-1 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors ${
                          routeViewTab === 'overview' ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Shield size={12} />
                        Hazard Info
                      </button>
                    </div>

                    {/* Tab 1: Turn-by-Turn Navigation Steps */}
                    {routeViewTab === 'steps' && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Navigation size={10} className="text-blue-400" />
                          Click any step to pan the map to that road junction
                        </p>
                        <div className="max-h-[320px] overflow-y-auto space-y-1.5 pr-1">
                          {activeRoute.steps && activeRoute.steps.length > 0 ? (
                            activeRoute.steps.map(step => (
                              <button
                                key={step.step_number}
                                onClick={() => focusStep(step)}
                                className={`w-full text-left p-2 rounded-lg border transition-all flex items-start gap-2.5 ${
                                  activeStep === step.step_number
                                    ? 'border-blue-500 bg-blue-500/20 ring-1 ring-blue-500/40'
                                    : 'border-slate-800 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900/90'
                                }`}
                              >
                                <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border ${
                                  activeStep === step.step_number
                                    ? 'bg-blue-600 text-white border-blue-400'
                                    : 'bg-slate-800 text-slate-300 border-slate-700'
                                }`}>
                                  {getManeuverIcon(step.maneuver_type, step.maneuver_modifier)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-xs font-semibold text-slate-200 leading-tight">
                                    {step.instruction}
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                                    {step.road_name && (
                                      <span className="text-blue-300 font-medium truncate max-w-[120px]">
                                        {step.road_name}
                                      </span>
                                    )}
                                    <span>{formatDistance(step.distance_km)}</span>
                                    {step.duration_minutes ? (
                                      <span className="text-slate-500">&bull; {Math.max(1, Math.round(step.duration_minutes))} min</span>
                                    ) : null}
                                  </div>
                                </div>
                                <ChevronRight size={12} className="text-slate-600 flex-shrink-0 mt-1" />
                              </button>
                            ))
                          ) : (
                            <div className="text-xs text-slate-500 py-3 text-center">
                              Turn-by-turn guidance available for road routes.
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab 2: Hazard Breakdown */}
                    {routeViewTab === 'overview' && (
                      <div className="space-y-2 text-xs text-slate-300 pt-1">
                        <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Total Distance:</span>
                            <span className="font-semibold text-slate-200">{activeRoute.total_distance_km.toFixed(1)} km</span>
                          </div>
                          {activeRoute.estimated_time_minutes && (
                            <div className="flex justify-between">
                              <span className="text-slate-400">Estimated Drive Time:</span>
                              <span className="font-semibold text-slate-200">{Math.round(activeRoute.estimated_time_minutes)} mins</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span className="text-slate-400">Hazard Exposure Risk:</span>
                            <span className="font-semibold" style={{ color: getRiskColor(activeRoute.overall_risk_level) }}>
                              {(activeRoute.overall_hazard_risk * 100).toFixed(1)}% ({activeRoute.overall_risk_level})
                            </span>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-lg bg-blue-500/5 border border-blue-500/15 text-blue-300/90 text-[10px] flex items-start gap-2">
                          <Info size={12} className="flex-shrink-0 mt-0.5" />
                          <span>
                            {activeRoute.hazard_coverage_notes ||
                              'Route corridor hazard assessment powered by India-wide National Wildfire & Landslide Random Forest models.'}
                          </span>
                        </div>

                        {activeRoute.has_hazard_warnings && (
                          <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-[11px] flex items-start gap-2">
                            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                            <span>This route traverses corridors with elevated wildfire or landslide susceptibility. Drive with caution or choose an alternative.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Shelter results */}
          {mode === 'shelters' && shelterResult && (
            <div className="card p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-2">
                Safe Recommendations ({shelterResult.recommendations.length})
              </h3>
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                {shelterResult.recommendations.map((rec, i) => (
                  <div key={rec.osm_id} className="p-3 rounded-xl border border-slate-700/60 bg-slate-900/60 hover:border-slate-500 transition-all">
                    <div className="flex items-start justify-between gap-1 mb-1">
                      <div>
                        <span className="text-xs font-bold text-slate-200">#{i + 1} {rec.name || 'Emergency Facility'}</span>
                        <p className="text-[10px] text-slate-400 capitalize">{rec.facility_type}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="text-xs font-mono font-bold text-emerald-400">{rec.recommendation_score.toFixed(0)}</span>
                        <span className="text-[9px] text-slate-500">/100</span>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400 space-y-0.5">
                      <p>Distance: <span className="text-slate-200">{rec.distance_from_user_km.toFixed(1)} km</span></p>
                      <p>Site Risk: <span style={{ color: getRiskColor(rec.risk_level) }} className="font-semibold">{rec.risk_level}</span></p>
                      {rec.contact_phone && (
                        <p className="flex items-center gap-1 text-slate-300">
                          <Phone size={10} /> {rec.contact_phone}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => evacuateToShelter(rec)}
                      className="mt-2 w-full py-1 text-[11px] bg-blue-600/30 hover:bg-blue-600/50 border border-blue-500/40 text-blue-300 font-semibold rounded-lg transition-colors flex items-center justify-center gap-1"
                    >
                      <Navigation size={11} /> Plan Route Here
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Map panel */}
        <div className="xl:col-span-3 card overflow-hidden relative" style={{ minHeight: 520 }}>
          {/* Floating Map Route Header */}
          {(() => {
            const activeRoute = result ? ((result.primary_route?.route_id === selectedRouteId
              ? result.primary_route
              : result.alternative_routes.find(r => r.route_id === selectedRouteId)) || result.primary_route) : null;

            if (!activeRoute) return null;

            return (
              <div className="absolute top-3 left-3 right-3 z-[1000] pointer-events-none flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 px-3.5 py-2 rounded-xl shadow-xl">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-600/30 border border-blue-500/50 flex items-center justify-center text-blue-400">
                    <Navigation size={14} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                      <span>{activeRoute.route_name || 'Selected Evacuation Route'}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono">
                        {activeRoute.total_distance_km.toFixed(1)} km
                      </span>
                      {activeRoute.estimated_time_minutes && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                          ~{Math.round(activeRoute.estimated_time_minutes)} mins
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400">
                      Follows actual road network geometry &bull; {activeRoute.path_coordinates.length} road coordinates
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <RiskBadge level={activeRoute.overall_risk_level} size="sm" />
                </div>
              </div>
            );
          })()}

          <div ref={containerRef} className="w-full h-full" style={{ minHeight: 520 }} />
        </div>
      </div>
    </div>
  );
}

function getManeuverIcon(type?: string | null, modifier?: string | null) {
  const mod = (modifier || '').toLowerCase();
  const typ = (type || '').toLowerCase();

  if (typ === 'arrive') return <Flag size={13} className="text-red-400" />;
  if (typ === 'depart') return <MapPin size={13} className="text-emerald-400" />;
  if (typ === 'roundabout' || typ === 'rotary') return <RotateCw size={13} className="text-sky-400" />;
  if (mod.includes('left')) return <CornerUpLeft size={13} className="text-blue-400" />;
  if (mod.includes('right')) return <CornerUpRight size={13} className="text-blue-400" />;
  if (mod.includes('uturn')) return <RotateCcw size={13} className="text-amber-400" />;
  if (mod.includes('straight') || typ === 'continue') return <ArrowUp size={13} className="text-blue-400" />;
  return <Navigation size={13} className="text-blue-400" />;
}

function formatDistance(distKm: number): string {
  if (distKm < 1.0) {
    return `${Math.round(distKm * 1000)} m`;
  }
  return `${distKm.toFixed(1)} km`;
}
