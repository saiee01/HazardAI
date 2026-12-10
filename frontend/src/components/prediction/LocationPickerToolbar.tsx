import { useState, useRef } from 'react';
import {
  MapPin,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Globe,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { INDIA_LOCATIONS } from '../../utils';
import { LoadingSpinner } from '../common/Feedback';
import type { EnvironmentalDataResponse } from '../../types';

interface GeocodeItem {
  place_id: string;
  display_name: string;
  lat: number;
  lon: number;
}

interface LocationPickerToolbarProps {
  latitude: number | null;
  longitude: number | null;
  fetching: boolean;
  fetchError: string | null;
  envMeta: EnvironmentalDataResponse | null;
  onSelectCoordinates: (lat: number, lon: number) => void;
  onRefresh: () => void;
  accentColor?: 'blue' | 'orange';
}

export default function LocationPickerToolbar({
  latitude,
  longitude,
  fetching,
  fetchError,
  envMeta,
  onSelectCoordinates,
  onRefresh,
  accentColor = 'blue',
}: LocationPickerToolbarProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodeItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (value.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.geocode(value, 6);
        setSuggestions(res?.results || []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);
  };

  const quickMatches = query.trim()
    ? INDIA_LOCATIONS.filter(l => l.name.toLowerCase().includes(query.toLowerCase())).slice(0, 4)
    : [];

  const combinedResults: GeocodeItem[] = [
    ...quickMatches.map(l => ({ place_id: l.name, display_name: l.name, lat: l.lat, lon: l.lng })),
    ...suggestions.filter(s => !quickMatches.some(q => Math.abs(q.lat - s.lat) < 0.01)),
  ].slice(0, 7);

  const showDropdown = focused && (combinedResults.length > 0 || searching);

  const pickPlace = (item: GeocodeItem) => {
    setQuery(item.display_name.split(',').slice(0, 2).join(', '));
    setSuggestions([]);
    setFocused(false);
    onSelectCoordinates(parseFloat(item.lat.toFixed(6)), parseFloat(item.lon.toFixed(6)));
  };

  const accentText = accentColor === 'orange' ? 'text-orange-400' : 'text-blue-400';

  return (
    <div className="space-y-3">
      {/* Search + Quick City + Refresh bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={e => handleSearchChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 200)}
            placeholder="Search any city, town, village across India…"
            className="input-field text-xs pl-8 pr-7 w-full"
          />
          {query && (
            <button
              type="button"
              onMouseDown={e => {
                e.preventDefault();
                setQuery('');
                setSuggestions([]);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              <X size={12} />
            </button>
          )}
          {showDropdown && (
            <div className="absolute z-[2000] top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-56 overflow-y-auto">
              {searching && (
                <div className="px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
                  <LoadingSpinner size="sm" /> Searching India…
                </div>
              )}
              {combinedResults.map(item => (
                <button
                  key={`${item.place_id}-${item.lat}`}
                  type="button"
                  onMouseDown={() => pickPlace(item)}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800 text-slate-200 flex items-start gap-2 border-b border-slate-800 last:border-0"
                >
                  <MapPin size={12} className={`flex-shrink-0 mt-0.5 ${accentText}`} />
                  <span className="truncate">{item.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <select
          className="input-field text-xs sm:w-52"
          value=""
          onChange={e => {
            const loc = INDIA_LOCATIONS.find(l => l.name === e.target.value);
            if (loc) {
              setQuery(loc.name);
              onSelectCoordinates(loc.lat, loc.lng);
            }
          }}
        >
          <option value="">Jump to Indian city…</option>
          {INDIA_LOCATIONS.map(loc => (
            <option key={loc.name} value={loc.name}>
              {loc.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onRefresh}
          disabled={fetching || latitude === null || longitude === null}
          className="btn-secondary text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <RefreshCw size={13} className={fetching ? 'animate-spin' : ''} />
          {fetching ? 'Fetching…' : 'Refresh Environmental Data'}
        </button>
      </div>

      {/* Live Fetching Status Banner */}
      {fetching && (
        <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center gap-2.5 text-xs text-blue-300">
          <LoadingSpinner size="sm" />
          <span>
            Fetching environmental data (DEM terrain, rainfall &amp; weather) for{' '}
            <strong className="font-mono">
              {latitude?.toFixed(5)}°N, {longitude?.toFixed(5)}°E
            </strong>
            …
          </span>
        </div>
      )}

      {/* Detected Location & Data Sources Summary */}
      {!fetching && envMeta && (
        <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-700/60 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              {envMeta.data_status === 'success' ? (
                <CheckCircle2 size={14} className="text-emerald-400 flex-shrink-0" />
              ) : (
                <AlertTriangle size={14} className="text-amber-400 flex-shrink-0" />
              )}
              <span className="font-semibold text-slate-200">
                {envMeta.location_name || 'Detected Location'}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                ({envMeta.latitude.toFixed(5)}°N, {envMeta.longitude.toFixed(5)}°E)
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <Clock size={11} />
              <span>Updated: {new Date(envMeta.fetched_at).toLocaleTimeString('en-IN')}</span>
            </div>
          </div>

          {Object.keys(envMeta.data_sources).length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[10px]">
              {Object.entries(envMeta.data_sources).map(([key, src]) => (
                <span
                  key={key}
                  className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/70 text-slate-300"
                >
                  <strong className="capitalize text-slate-400">{key}:</strong> {src}
                </span>
              ))}
            </div>
          )}

          {envMeta.within_india && envMeta.within_validated_model_domain && (
            <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 flex items-center gap-2">
              <Globe size={13} className="flex-shrink-0" />
              <span>
                <strong>All-India Coverage Active:</strong> Live terrain &amp; weather fetched for{' '}
                <strong>{envMeta.location_name || 'this Indian location'}</strong> — supported by the
                India-wide National Random Forest model.
              </span>
            </div>
          )}

          {!envMeta.within_india && (
            <div className="p-2 rounded bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300 flex items-start gap-2">
              <Globe size={13} className="flex-shrink-0 mt-0.5" />
              <span>
                <strong>Outside India Boundary:</strong> Coordinates lie outside the Indian geographical
                extent (6.0°N–38.0°N, 68.0°E–98.0°E). Predictions outside India are unvalidated.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Fetch error */}
      {!fetching && fetchError && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-start gap-2 text-xs text-red-300">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <span>{fetchError}</span>
        </div>
      )}
    </div>
  );
}
