import { useState, useEffect, useRef, useCallback } from 'react';
import { Mountain, MapPin, RotateCcw, Send, Info, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { usePredictionHistory } from '../../hooks/usePredictionHistory';
import { useEnvironmentalData, type FieldOrigin } from '../../hooks/useEnvironmentalData';
import PageHeader from '../common/PageHeader';
import { RiskGauge, RiskBar } from '../common/RiskIndicator';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { generateId } from '../../utils';
import type { EnvironmentalDataResponse, LandslideInput, LandslidePrediction } from '../../types';
import PredictionMap from '../maps/PredictionMap';
import LocationPickerToolbar from './LocationPickerToolbar';
import EnvironmentalInputField from './EnvironmentalInputField';

const INITIAL_LAT = '30.3165';
const INITIAL_LON = '78.0322';

type LandslideFormStrings = Record<keyof LandslideInput, string>;
type FormErrors = Partial<Record<keyof LandslideInput, string>>;
type EnvFieldKey = 'rainfall' | 'elevation' | 'slope' | 'aspect';

const EMPTY_ENV_FIELDS: Pick<LandslideFormStrings, EnvFieldKey> = {
  rainfall: '',
  elevation: '',
  slope: '',
  aspect: '',
};

const INITIAL_ORIGINS: Record<EnvFieldKey, FieldOrigin> = {
  rainfall: 'missing',
  elevation: 'missing',
  slope: 'missing',
  aspect: 'missing',
};

function parseFormValues(form: LandslideFormStrings): { parsed: LandslideInput | null; errors: FormErrors } {
  const errors: FormErrors = {};
  const lat = parseFloat(form.latitude);
  const lon = parseFloat(form.longitude);
  const rainfall = parseFloat(form.rainfall);
  const elevation = parseFloat(form.elevation);
  const slope = parseFloat(form.slope);
  const aspect = parseFloat(form.aspect);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    errors.latitude = 'Latitude must be between -90° and 90°';
  } else if (lat < 6.0 || lat > 38.0) {
    errors.latitude = 'Latitude must be within India (6.0°N – 38.0°N)';
  }

  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    errors.longitude = 'Longitude must be between -180° and 180°';
  } else if (lon < 68.0 || lon > 98.0) {
    errors.longitude = 'Longitude must be within India (68.0°E – 98.0°E)';
  }

  if (!Number.isFinite(rainfall) || rainfall < 0) errors.rainfall = 'Rainfall must be ≥ 0 mm';
  if (!Number.isFinite(elevation)) errors.elevation = 'Elevation is required (metres)';
  if (!Number.isFinite(slope) || slope < 0 || slope > 90) errors.slope = 'Slope must be 0–90°';
  if (!Number.isFinite(aspect) || aspect < 0 || aspect > 360) errors.aspect = 'Aspect must be 0–360°';

  if (Object.keys(errors).length > 0) return { parsed: null, errors };

  return {
    parsed: {
      latitude: lat,
      longitude: lon,
      rainfall,
      elevation,
      slope,
      aspect,
    },
    errors: {},
  };
}

export default function LandslidePrediction() {
  const [form, setForm] = useState<LandslideFormStrings>({
    latitude: INITIAL_LAT,
    longitude: INITIAL_LON,
    ...EMPTY_ENV_FIELDS,
  });
  const [origins, setOrigins] = useState<Record<EnvFieldKey, FieldOrigin>>(INITIAL_ORIGINS);
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LandslidePrediction | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(true);
  const { add } = usePredictionHistory();
  const coordDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearEnvFields = useCallback(() => {
    setForm(prev => ({ ...prev, ...EMPTY_ENV_FIELDS }));
    setOrigins({ ...INITIAL_ORIGINS });
    setErrors({});
    setResult(null);
    setApiError(null);
  }, []);

  const applyFetchedData = useCallback((data: EnvironmentalDataResponse) => {
    setForm(prev => ({
      ...prev,
      latitude: String(data.latitude),
      longitude: String(data.longitude),
      rainfall: data.rainfall !== null ? String(data.rainfall) : '',
      elevation: data.elevation !== null ? String(data.elevation) : '',
      slope: data.slope !== null ? String(data.slope) : '',
      aspect: data.aspect !== null ? String(data.aspect) : '',
    }));
    setOrigins({
      rainfall: data.rainfall !== null ? 'auto' : 'missing',
      elevation: data.elevation !== null ? 'auto' : 'missing',
      slope: data.slope !== null ? 'auto' : 'missing',
      aspect: data.aspect !== null ? 'auto' : 'missing',
    });
    setErrors({});
  }, []);

  const { fetching, fetchError, envMeta, fetchForCoordinates, cancelPending } = useEnvironmentalData({
    hazardType: 'landslide',
    onFetchStart: clearEnvFields,
    onDataFetched: applyFetchedData,
  });

  // Initial environmental fetch on mount
  useEffect(() => {
    fetchForCoordinates(parseFloat(INITIAL_LAT), parseFloat(INITIAL_LON));
    return () => {
      if (coordDebounceRef.current) clearTimeout(coordDebounceRef.current);
    };
  }, [fetchForCoordinates]);

  const selectAndFetchLocation = useCallback(
    (lat: number, lng: number) => {
      if (coordDebounceRef.current) clearTimeout(coordDebounceRef.current);
      const latVal = parseFloat(lat.toFixed(6));
      const lonVal = parseFloat(lng.toFixed(6));
      setForm(prev => ({
        ...prev,
        latitude: String(latVal),
        longitude: String(lonVal),
        ...EMPTY_ENV_FIELDS,
      }));
      setOrigins({ ...INITIAL_ORIGINS });
      setErrors({});
      setResult(null);
      setApiError(null);
      fetchForCoordinates(latVal, lonVal);
    },
    [fetchForCoordinates],
  );

  const handleFieldChange = (name: string, rawValue: string) => {
    const key = name as keyof LandslideInput;
    setForm(prev => ({ ...prev, [key]: rawValue }));
    if (errors[key]) setErrors(prev => ({ ...prev, [key]: undefined }));
    setResult(null);
    setApiError(null);

    if (key === 'latitude' || key === 'longitude') {
      const nextLat = parseFloat(key === 'latitude' ? rawValue : form.latitude);
      const nextLon = parseFloat(key === 'longitude' ? rawValue : form.longitude);
      if (coordDebounceRef.current) clearTimeout(coordDebounceRef.current);
      if (
        Number.isFinite(nextLat) &&
        Number.isFinite(nextLon) &&
        nextLat >= 6.0 &&
        nextLat <= 38.0 &&
        nextLon >= 68.0 &&
        nextLon <= 98.0
      ) {
        coordDebounceRef.current = setTimeout(() => {
          fetchForCoordinates(nextLat, nextLon);
        }, 650);
      }
    } else {
      const envKey = key as EnvFieldKey;
      setOrigins(prev => ({
        ...prev,
        [envKey]: rawValue.trim() === '' ? 'missing' : 'manual',
      }));
    }
  };

  const handleRefresh = () => {
    const lat = parseFloat(form.latitude);
    const lon = parseFloat(form.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      fetchForCoordinates(lat, lon);
    }
  };

  const { parsed: validInput } = parseFormValues(form);
  const canPredict = !fetching && !loading && validInput !== null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const { parsed, errors: validationErrors } = parseFormValues(form);
    if (!parsed) {
      setErrors(validationErrors);
      return;
    }
    setLoading(true);
    setApiError(null);
    setResult(null);
    try {
      const res = await api.predictLandslide(parsed);
      setResult(res);
      add({
        id: generateId(),
        type: 'landslide',
        timestamp: new Date().toISOString(),
        input: parsed,
        result: res,
        latitude: parsed.latitude,
        longitude: parsed.longitude,
      });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Prediction failed');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    if (coordDebounceRef.current) clearTimeout(coordDebounceRef.current);
    cancelPending();
    selectAndFetchLocation(parseFloat(INITIAL_LAT), parseFloat(INITIAL_LON));
  };

  const mapLat = Number.isFinite(parseFloat(form.latitude)) ? parseFloat(form.latitude) : 22.5937;
  const mapLon = Number.isFinite(parseFloat(form.longitude)) ? parseFloat(form.longitude) : 78.9629;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Landslide Risk Prediction"
        subtitle="Automatic India-wide terrain & rainfall acquisition · All-India National Random Forest model"
        icon={<Mountain size={22} className="text-blue-400" />}
        actions={
          <button
            onClick={() => setShowMap(!showMap)}
            className="btn-secondary flex items-center gap-2 text-sm"
          >
            <MapPin size={15} />
            {showMap ? 'Hide Map' : 'Show Map'}
          </button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Left: Map + Form */}
        <div className={`${result ? 'xl:col-span-3' : 'xl:col-span-5'} space-y-4`}>
          <LocationPickerToolbar
            latitude={Number.isFinite(mapLat) ? mapLat : null}
            longitude={Number.isFinite(mapLon) ? mapLon : null}
            fetching={fetching}
            fetchError={fetchError}
            envMeta={envMeta}
            onSelectCoordinates={selectAndFetchLocation}
            onRefresh={handleRefresh}
            accentColor="blue"
          />

          {showMap && (
            <div className="card overflow-hidden">
              <div className="p-3 border-b border-slate-700/50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin size={14} className="text-blue-400" />
                  <span className="text-sm text-slate-300 font-medium">
                    Click anywhere on the India map to capture coordinates and auto-fetch terrain &amp; rainfall
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {mapLat.toFixed(5)}°N, {mapLon.toFixed(5)}°E
                </span>
              </div>
              <PredictionMap
                lat={mapLat}
                lng={mapLon}
                onLocationSelect={selectAndFetchLocation}
                locationLabel={envMeta?.location_name}
                height="320px"
              />
            </div>
          )}

          <div className="card p-5">
            <div className="flex items-center gap-2 mb-5">
              <Info size={15} className="text-blue-400 flex-shrink-0" />
              <p className="text-xs text-slate-400">
                Coordinates support 6+ decimal precision. Trailing 24h rainfall (Open-Meteo) and DEM elevation, slope, and aspect (Copernicus DEM 3×3 stencil) populate automatically and can be adjusted manually if needed.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <EnvironmentalInputField
                  label="Latitude"
                  name="latitude"
                  value={form.latitude}
                  onChange={handleFieldChange}
                  error={errors.latitude}
                  unit="°N"
                  min={-90}
                  max={90}
                  hint="India bounds: 6.0°–38.0°N (6-decimal precision)"
                />
                <EnvironmentalInputField
                  label="Longitude"
                  name="longitude"
                  value={form.longitude}
                  onChange={handleFieldChange}
                  error={errors.longitude}
                  unit="°E"
                  min={-180}
                  max={180}
                  hint="India bounds: 68.0°–98.0°E (6-decimal precision)"
                />
                <EnvironmentalInputField
                  label="Rainfall (24h)"
                  name="rainfall"
                  value={form.rainfall}
                  onChange={handleFieldChange}
                  error={errors.rainfall}
                  unit="mm"
                  min={0}
                  origin={origins.rainfall}
                  disabled={fetching}
                  placeholder={fetching ? 'Fetching…' : 'Enter rainfall (mm)'}
                  hint="Trailing 24-hour precipitation total"
                />
                <EnvironmentalInputField
                  label="Elevation"
                  name="elevation"
                  value={form.elevation}
                  onChange={handleFieldChange}
                  error={errors.elevation}
                  unit="m"
                  origin={origins.elevation}
                  disabled={fetching}
                  placeholder={fetching ? 'Fetching…' : 'Enter elevation (m)'}
                  hint="Copernicus DEM height above sea level"
                />
                <EnvironmentalInputField
                  label="Slope"
                  name="slope"
                  value={form.slope}
                  onChange={handleFieldChange}
                  error={errors.slope}
                  unit="°"
                  min={0}
                  max={90}
                  origin={origins.slope}
                  disabled={fetching}
                  placeholder={fetching ? 'Fetching…' : 'Enter slope (0–90°)'}
                  hint="Derived from 3×3 DEM elevation grid"
                />
                <EnvironmentalInputField
                  label="Aspect"
                  name="aspect"
                  value={form.aspect}
                  onChange={handleFieldChange}
                  error={errors.aspect}
                  unit="°"
                  min={0}
                  max={360}
                  origin={origins.aspect}
                  disabled={fetching}
                  placeholder={fetching ? 'Fetching…' : 'Enter aspect (0–360°)'}
                  hint="Downslope direction (0°=N, 90°=E, 180°=S, 270°=W)"
                />
              </div>

              {apiError && <ErrorMessage message={apiError} onRetry={() => handleSubmit()} />}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={!canPredict}
                  className="btn-primary flex items-center gap-2 flex-1 justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? <LoadingSpinner size="sm" /> : <Send size={16} />}
                  {fetching
                    ? 'Waiting for Environmental Data…'
                    : loading
                    ? 'Predicting…'
                    : 'Run Prediction'}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-secondary flex items-center gap-2"
                >
                  <RotateCcw size={15} />
                  Reset
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right: Result */}
        {result && validInput && (
          <div className="xl:col-span-2 space-y-4">
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                  <Mountain size={15} className="text-blue-400" />
                  Prediction Result
                </h3>
                {envMeta?.location_name && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-950/70 border border-blue-500/40 text-blue-300">
                    {envMeta.location_name}
                  </span>
                )}
              </div>

              {result.geographical_scope && (
                <div className="mb-4 p-2 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-400">Validation Scope:</span>
                  <span className={result.within_validated_domain === false ? 'text-amber-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                    {result.geographical_scope}
                  </span>
                </div>
              )}

              {result.warning && (
                <div className="mb-4 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>{result.warning}</span>
                </div>
              )}

              <div className="flex justify-center mb-5">
                <RiskGauge
                  probability={result.landslide_probability}
                  level={result.risk_level}
                  label="Landslide Risk"
                />
              </div>
              <RiskBar
                probability={result.landslide_probability}
                level={result.risk_level}
                label="Landslide Probability"
              />
            </div>

            <div className="card p-5">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-3">Input Summary</h3>
              <div className="space-y-2 text-sm">
                {Object.entries(validInput).map(([k, v]) => (
                  <div key={k} className="flex justify-between items-center py-1 border-b border-slate-700/30 last:border-0">
                    <span className="text-slate-400 capitalize">{k.replace('_', ' ')}</span>
                    <span className="text-slate-200 font-medium tabular-nums">
                      {k === 'latitude' || k === 'longitude' ? v.toFixed(6) : v.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-4 border border-blue-500/20 bg-blue-500/5">
              <p className="text-xs text-blue-300 leading-relaxed">
                <span className="font-semibold">Model Note:</span> This prediction is generated by the India-wide National Random Forest landslide model (v1.0.0-national) trained across Indian Himalayan, Western Ghats, Eastern Ghats, and plateau zones. Results are for decision support and research only.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
