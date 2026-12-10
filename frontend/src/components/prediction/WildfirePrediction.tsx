import { useState, useEffect, useRef, useCallback } from 'react';
import { Flame, MapPin, RotateCcw, Send, Info, Wind, Thermometer, Droplets, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { usePredictionHistory } from '../../hooks/usePredictionHistory';
import { useEnvironmentalData, type FieldOrigin } from '../../hooks/useEnvironmentalData';
import PageHeader from '../common/PageHeader';
import { RiskGauge, RiskBar } from '../common/RiskIndicator';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { generateId } from '../../utils';
import type { EnvironmentalDataResponse, WildfireInput, WildfirePrediction } from '../../types';
import PredictionMap from '../maps/PredictionMap';
import LocationPickerToolbar from './LocationPickerToolbar';
import EnvironmentalInputField from './EnvironmentalInputField';

const INITIAL_LAT = '30.0668';
const INITIAL_LON = '79.0193';

type WildfireFormStrings = Record<keyof WildfireInput, string>;
type FormErrors = Partial<Record<keyof WildfireInput, string>>;
type EnvFieldKey =
  | 'rainfall'
  | 'elevation'
  | 'slope'
  | 'aspect'
  | 'temperature'
  | 'humidity'
  | 'wind_speed'
  | 'wind_direction';

const EMPTY_ENV_FIELDS: Pick<WildfireFormStrings, EnvFieldKey> = {
  rainfall: '',
  elevation: '',
  slope: '',
  aspect: '',
  temperature: '',
  humidity: '',
  wind_speed: '',
  wind_direction: '',
};

const INITIAL_ORIGINS: Record<EnvFieldKey, FieldOrigin> = {
  rainfall: 'missing',
  elevation: 'missing',
  slope: 'missing',
  aspect: 'missing',
  temperature: 'missing',
  humidity: 'missing',
  wind_speed: 'missing',
  wind_direction: 'missing',
};

function parseFormValues(form: WildfireFormStrings): { parsed: WildfireInput | null; errors: FormErrors } {
  const errors: FormErrors = {};
  const lat = parseFloat(form.latitude);
  const lon = parseFloat(form.longitude);
  const rainfall = parseFloat(form.rainfall);
  const elevation = parseFloat(form.elevation);
  const slope = parseFloat(form.slope);
  const aspect = parseFloat(form.aspect);
  const temperature = parseFloat(form.temperature);
  const humidity = parseFloat(form.humidity);
  const wind_speed = parseFloat(form.wind_speed);
  const wind_direction = parseFloat(form.wind_direction);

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
  if (!Number.isFinite(temperature)) errors.temperature = 'Temperature is required (°C)';
  if (!Number.isFinite(humidity) || humidity < 0 || humidity > 100) errors.humidity = 'Humidity must be 0–100%';
  if (!Number.isFinite(wind_speed) || wind_speed < 0) errors.wind_speed = 'Wind speed must be ≥ 0 m/s';
  if (!Number.isFinite(wind_direction) || wind_direction < 0 || wind_direction > 360)
    errors.wind_direction = 'Wind direction must be 0–360°';

  if (Object.keys(errors).length > 0) return { parsed: null, errors };

  return {
    parsed: {
      latitude: lat,
      longitude: lon,
      rainfall,
      elevation,
      slope,
      aspect,
      temperature,
      humidity,
      wind_speed,
      wind_direction,
    },
    errors: {},
  };
}

export default function WildfirePrediction() {
  const [form, setForm] = useState<WildfireFormStrings>({
    latitude: INITIAL_LAT,
    longitude: INITIAL_LON,
    ...EMPTY_ENV_FIELDS,
  });
  const [origins, setOrigins] = useState<Record<EnvFieldKey, FieldOrigin>>(INITIAL_ORIGINS);
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<WildfirePrediction | null>(null);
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
      temperature: data.temperature !== null ? String(data.temperature) : '',
      humidity: data.humidity !== null ? String(data.humidity) : '',
      wind_speed: data.wind_speed !== null ? String(data.wind_speed) : '',
      wind_direction: data.wind_direction !== null ? String(data.wind_direction) : '',
    }));
    setOrigins({
      rainfall: data.rainfall !== null ? 'auto' : 'missing',
      elevation: data.elevation !== null ? 'auto' : 'missing',
      slope: data.slope !== null ? 'auto' : 'missing',
      aspect: data.aspect !== null ? 'auto' : 'missing',
      temperature: data.temperature !== null ? 'auto' : 'missing',
      humidity: data.humidity !== null ? 'auto' : 'missing',
      wind_speed: data.wind_speed !== null ? 'auto' : 'missing',
      wind_direction: data.wind_direction !== null ? 'auto' : 'missing',
    });
    setErrors({});
  }, []);

  const { fetching, fetchError, envMeta, fetchForCoordinates, cancelPending } = useEnvironmentalData({
    hazardType: 'wildfire',
    onFetchStart: clearEnvFields,
    onDataFetched: applyFetchedData,
  });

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
    const key = name as keyof WildfireInput;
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
      const res = await api.predictWildfire(parsed);
      setResult(res);
      add({
        id: generateId(),
        type: 'wildfire',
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
        title="Wildfire Risk Prediction"
        subtitle="Automatic India-wide terrain & live weather acquisition · All-India National Random Forest model"
        icon={<Flame size={22} className="text-orange-400" />}
        actions={
          <button onClick={() => setShowMap(!showMap)} className="btn-secondary flex items-center gap-2 text-sm">
            <MapPin size={15} />
            {showMap ? 'Hide Map' : 'Show Map'}
          </button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className={`${result ? 'xl:col-span-3' : 'xl:col-span-5'} space-y-4`}>
          <LocationPickerToolbar
            latitude={Number.isFinite(mapLat) ? mapLat : null}
            longitude={Number.isFinite(mapLon) ? mapLon : null}
            fetching={fetching}
            fetchError={fetchError}
            envMeta={envMeta}
            onSelectCoordinates={selectAndFetchLocation}
            onRefresh={handleRefresh}
            accentColor="orange"
          />

          {showMap && (
            <div className="card overflow-hidden">
              <div className="p-3 border-b border-slate-700/50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin size={14} className="text-orange-400" />
                  <span className="text-sm text-slate-300 font-medium">
                    Click anywhere on the India map to capture coordinates and auto-fetch terrain &amp; live weather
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
                markerColor="orange"
              />
            </div>
          )}

          <div className="card p-5">
            <div className="flex items-center gap-2 mb-5">
              <Info size={15} className="text-orange-400 flex-shrink-0" />
              <p className="text-xs text-slate-400">
                All 10 features populate automatically via Open-Meteo (Copernicus DEM 3×3 terrain + live meteorological observations in °C, %, m/s, and °). You can refine any value manually before predicting.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-3">Location</p>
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
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-3">Terrain &amp; Rainfall</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-3">Weather Conditions</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <EnvironmentalInputField
                    label="Temperature"
                    name="temperature"
                    value={form.temperature}
                    onChange={handleFieldChange}
                    error={errors.temperature}
                    unit="°C"
                    origin={origins.temperature}
                    disabled={fetching}
                    placeholder={fetching ? 'Fetching…' : 'Enter temperature (°C)'}
                    icon={<Thermometer size={12} className="text-red-400" />}
                  />
                  <EnvironmentalInputField
                    label="Humidity"
                    name="humidity"
                    value={form.humidity}
                    onChange={handleFieldChange}
                    error={errors.humidity}
                    unit="%"
                    min={0}
                    max={100}
                    origin={origins.humidity}
                    disabled={fetching}
                    placeholder={fetching ? 'Fetching…' : 'Enter humidity (%)'}
                    icon={<Droplets size={12} className="text-blue-400" />}
                  />
                  <EnvironmentalInputField
                    label="Wind Speed"
                    name="wind_speed"
                    value={form.wind_speed}
                    onChange={handleFieldChange}
                    error={errors.wind_speed}
                    unit="m/s"
                    min={0}
                    origin={origins.wind_speed}
                    disabled={fetching}
                    placeholder={fetching ? 'Fetching…' : 'Enter wind speed (m/s)'}
                    icon={<Wind size={12} className="text-slate-400" />}
                  />
                  <EnvironmentalInputField
                    label="Wind Direction"
                    name="wind_direction"
                    value={form.wind_direction}
                    onChange={handleFieldChange}
                    error={errors.wind_direction}
                    unit="°"
                    min={0}
                    max={360}
                    origin={origins.wind_direction}
                    disabled={fetching}
                    placeholder={fetching ? 'Fetching…' : 'Enter wind direction (0–360°)'}
                    hint="Meteorological FROM direction: 0°=N, 90°=E, 180°=S, 270°=W"
                  />
                </div>
              </div>

              {apiError && <ErrorMessage message={apiError} onRetry={() => handleSubmit()} />}

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={!canPredict}
                  className="btn-primary flex items-center gap-2 flex-1 justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: canPredict ? 'linear-gradient(135deg, #ea580c, #c2410c)' : undefined }}
                >
                  {loading ? <LoadingSpinner size="sm" /> : <Send size={16} />}
                  {fetching
                    ? 'Waiting for Environmental Data…'
                    : loading
                    ? 'Predicting…'
                    : 'Run Prediction'}
                </button>
                <button type="button" onClick={handleReset} className="btn-secondary flex items-center gap-2">
                  <RotateCcw size={15} />
                  Reset
                </button>
              </div>
            </form>
          </div>
        </div>

        {result && validInput && (
          <div className="xl:col-span-2 space-y-4">
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                  <Flame size={15} className="text-orange-400" />
                  Prediction Result
                </h3>
                {envMeta?.location_name && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-orange-950/70 border border-orange-500/40 text-orange-300">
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
                <RiskGauge probability={result.fire_probability} level={result.risk_level} label="Wildfire Risk" />
              </div>
              <RiskBar probability={result.fire_probability} level={result.risk_level} label="Fire Probability" />
            </div>

            <div className="card p-5">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-3">Input Summary</h3>
              <div className="space-y-1.5 text-sm">
                {Object.entries(validInput).map(([k, v]) => (
                  <div key={k} className="flex justify-between items-center py-1 border-b border-slate-700/30 last:border-0">
                    <span className="text-slate-400 capitalize">{k.replace(/_/g, ' ')}</span>
                    <span className="text-slate-200 font-medium tabular-nums">
                      {k === 'latitude' || k === 'longitude' ? v.toFixed(6) : v.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-4 border border-orange-500/20 bg-orange-500/5">
              <p className="text-xs text-orange-300 leading-relaxed">
                <span className="font-semibold">Model Note:</span> Wildfire predictions are generated by the India-wide National Random Forest wildfire model (v1.0.0-national) trained across Indian forest and agro-ecological zones. Not a substitute for official fire alerts.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
