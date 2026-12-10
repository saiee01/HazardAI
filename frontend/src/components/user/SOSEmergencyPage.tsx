import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crosshair,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { api } from '../../services/api';
import {
  generateClientMessageId,
  getOfflineSOSDrafts,
  removeOfflineSOSDraft,
  saveOfflineSOSDraft,
} from '../../services/sosOfflineQueue';
import type {
  SOSCreatePayload,
  SOSEmergencyType,
  SOSOfflineDraft,
  SOSRecord,
} from '../../types';

const EMERGENCY_TYPES: SOSEmergencyType[] = [
  'Landslide',
  'Wildfire',
  'Flood',
  'Medical Emergency',
  'Accident',
  'Trapped / Missing Person',
  'Other',
];

function formatDisplayStatus(record: SOSRecord): string {
  if (record.response_status === 'Pending') return 'Submitted to Server';
  if (record.response_status === 'Acknowledged') return 'Acknowledged by Admin';
  return record.response_status;
}

export default function SOSEmergencyPage() {
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [locationDescription, setLocationDescription] = useState<string>('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);

  const [emergencyType, setEmergencyType] = useState<SOSEmergencyType>('Landslide');
  const [affectedPeople, setAffectedPeople] = useState<number>(1);
  const [message, setMessage] = useState<string>('');
  const [contactInfo, setContactInfo] = useState<string>('');

  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeSOS, setActiveSOS] = useState<SOSRecord | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineDrafts, setOfflineDrafts] = useState<SOSOfflineDraft[]>(() =>
    getOfflineSOSDrafts()
  );
  const [retryingDraftId, setRetryingDraftId] = useState<string | null>(null);

  // Track online/offline connectivity
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Reverse geocode coordinates when available
  const reverseGeocode = useCallback(async (lat: number, lon: number) => {
    if (!navigator.onLine) return;
    setGeoLoading(true);
    try {
      const env = await api.fetchEnvironmentalData({
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lon.toFixed(6)),
        hazard_type: 'landslide',
      });
      if (env.location_name) {
        setLocationDescription(env.location_name);
      }
    } catch {
      // Keep user's manual description or coordinate fallback
    } finally {
      setGeoLoading(false);
    }
  }, []);

  const setCoordinates = useCallback(
    (lat: number, lon: number, skipReverse = false) => {
      const latStr = lat.toFixed(6);
      const lonStr = lon.toFixed(6);
      setLatitude(latStr);
      setLongitude(lonStr);
      setGpsError(null);
      if (!skipReverse) {
        reverseGeocode(lat, lon);
      }
    },
    [reverseGeocode]
  );

  // Initialize Leaflet map for manual location selection
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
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

    map.on('click', (e) => {
      setCoordinates(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [setCoordinates]);

  // Update map marker when coordinates change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const latNum = parseFloat(latitude);
    const lonNum = parseFloat(longitude);
    if (
      Number.isNaN(latNum) ||
      Number.isNaN(lonNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lonNum < -180 ||
      lonNum > 180
    ) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    if (markerRef.current) {
      markerRef.current.setLatLng([latNum, lonNum]);
    } else {
      markerRef.current = L.circleMarker([latNum, lonNum], {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: '#ef4444',
        fillOpacity: 0.95,
      }).addTo(map);
    }
    map.setView([latNum, lonNum], Math.max(map.getZoom(), 11));
  }, [latitude, longitude]);

  // Poll active SOS status every 15s
  useEffect(() => {
    if (
      !activeSOS ||
      activeSOS.response_status === 'Resolved' ||
      activeSOS.response_status === 'Cancelled'
    ) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const updated = await api.getSOSDetail(activeSOS.sos_id);
        setActiveSOS(updated);
      } catch {
        // Ignore transient polling error
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [activeSOS]);

  // Detect browser GPS only when user clicks the button
  const handleDetectGPS = () => {
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(
        'Geolocation is not supported by this browser. Please click on the map or enter coordinates manually.'
      );
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        setCoordinates(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission was denied. Please allow browser location access or click on the map / enter coordinates manually.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError(
            'GPS position is currently unavailable. Please select your location on the map or enter coordinates manually.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError(
            'GPS detection timed out. Please retry or select your location on the map.'
          );
        } else {
          setGpsError('Unable to detect GPS location. Please select your location manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const validateForm = (): { valid: boolean; error?: string; lat?: number; lon?: number } => {
    const latNum = parseFloat(latitude);
    const lonNum = parseFloat(longitude);
    if (
      latitude.trim() === '' ||
      longitude.trim() === '' ||
      Number.isNaN(latNum) ||
      Number.isNaN(lonNum)
    ) {
      return {
        valid: false,
        error: 'Valid GPS or manually selected coordinates are required before sending an SOS.',
      };
    }
    if (latNum < -90 || latNum > 90 || lonNum < -180 || lonNum > 180) {
      return {
        valid: false,
        error: 'Latitude must be between -90 and 90, and longitude between -180 and 180.',
      };
    }
    if (affectedPeople < 1 || affectedPeople > 500) {
      return { valid: false, error: 'Affected people must be between 1 and 500.' };
    }
    if (message.trim().length < 3) {
      return {
        valid: false,
        error: 'Please enter a brief emergency description (at least 3 characters).',
      };
    }
    return { valid: true, lat: latNum, lon: lonNum };
  };

  const handleOpenConfirm = () => {
    setSubmitError(null);
    const check = validateForm();
    if (!check.valid) {
      setSubmitError(check.error || 'Please complete all required fields.');
      return;
    }
    setShowConfirm(true);
  };

  const handleSaveLocalDraft = () => {
    setSubmitError(null);
    const check = validateForm();
    if (!check.valid || check.lat === undefined || check.lon === undefined) {
      setSubmitError(check.error || 'Please enter valid coordinates and message to save a draft.');
      return;
    }
    const clientId = generateClientMessageId();
    const createdAt = new Date().toISOString();
    const payload: SOSCreatePayload = {
      client_message_id: clientId,
      emergency_type: emergencyType,
      latitude: check.lat,
      longitude: check.lon,
      location_description: locationDescription.trim() || undefined,
      affected_people: affectedPeople,
      message: message.trim(),
      contact_info: contactInfo.trim() || undefined,
      client_created_at: createdAt,
    };
    const next = saveOfflineSOSDraft({
      client_message_id: clientId,
      payload,
      local_status: 'Draft',
      created_at: createdAt,
    });
    setOfflineDrafts(next);
  };

  const handleConfirmSendSOS = async () => {
    const check = validateForm();
    if (!check.valid || check.lat === undefined || check.lon === undefined) {
      setShowConfirm(false);
      setSubmitError(check.error || 'Invalid form input.');
      return;
    }

    const clientId = generateClientMessageId();
    const createdAt = new Date().toISOString();
    const payload: SOSCreatePayload = {
      client_message_id: clientId,
      emergency_type: emergencyType,
      latitude: check.lat,
      longitude: check.lon,
      location_description: locationDescription.trim() || undefined,
      affected_people: affectedPeople,
      message: message.trim(),
      contact_info: contactInfo.trim() || undefined,
      client_created_at: createdAt,
    };

    setSubmitting(true);
    setSubmitError(null);

    if (!navigator.onLine) {
      const next = saveOfflineSOSDraft({
        client_message_id: clientId,
        payload,
        local_status: 'Waiting for Internet',
        created_at: createdAt,
        last_attempt_at: createdAt,
        last_error: 'No internet connection. Stored locally on this device — NOT delivered to server.',
      });
      setOfflineDrafts(next);
      setSubmitting(false);
      setShowConfirm(false);
      return;
    }

    try {
      const created = await api.createSOS(payload);
      setActiveSOS(created);
      setShowConfirm(false);
      setMessage('');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to reach SOS server';
      // Save locally as Waiting for Internet if network/server unreachable
      const next = saveOfflineSOSDraft({
        client_message_id: clientId,
        payload,
        local_status: 'Waiting for Internet',
        created_at: createdAt,
        last_attempt_at: new Date().toISOString(),
        last_error: `${errMsg} (Stored locally — NOT delivered)`,
      });
      setOfflineDrafts(next);
      setSubmitError(
        `Could not deliver to server: ${errMsg}. Saved locally as "Waiting for Internet" (NOT delivered).`
      );
      setShowConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryDraft = async (draft: SOSOfflineDraft) => {
    setRetryingDraftId(draft.client_message_id);
    setSubmitError(null);
    try {
      const created = await api.createSOS(draft.payload);
      setOfflineDrafts(removeOfflineSOSDraft(draft.client_message_id));
      setActiveSOS(created);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Retry failed';
      setOfflineDrafts(
        saveOfflineSOSDraft({
          ...draft,
          local_status: 'Waiting for Internet',
          last_attempt_at: new Date().toISOString(),
          last_error: errMsg,
        })
      );
      setSubmitError(`Retry failed for draft ${draft.client_message_id}: ${errMsg}`);
    } finally {
      setRetryingDraftId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SOS Emergency Assistance"
        subtitle="Send an emergency alert with GPS coordinates to HazardAI Monitoring & Coordinators"
        icon={<AlertOctagon size={22} className="text-red-400" />}
        actions={
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 ${
              isOnline
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}
          >
            {isOnline ? <CheckCircle2 size={13} /> : <WifiOff size={13} />}
            {isOnline ? 'Online Ready' : 'Offline Mode (Local Drafts Only)'}
          </span>
        }
      />

      {/* Critical Disclaimer Banner */}
      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-3">
        <ShieldAlert size={20} className="text-red-400 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-red-200 space-y-1">
          <p className="font-semibold text-red-300">
            Important Emergency Warning — Web Platform Limitation
          </p>
          <p>
            Sending an SOS through this website notifies HazardAI platform administrators, but{' '}
            <strong>does not guarantee that official rescue services have received it</strong>. In a
            life-threatening emergency, call India&apos;s National Emergency Helpline{' '}
            <strong className="text-white">112</strong>, Ambulance{' '}
            <strong className="text-white">108</strong>, or Fire{' '}
            <strong className="text-white">101</strong> immediately.
          </p>
        </div>
      </div>

      {/* Active SOS Status Banner */}
      {activeSOS && (
        <div className="card p-5 border-emerald-500/40 bg-emerald-950/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={20} className="text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold text-white">
                  SOS Submitted — {activeSOS.sos_id}
                </h3>
                <p className="text-xs text-slate-300">
                  {activeSOS.emergency_type} · {activeSOS.affected_people} person(s) ·{' '}
                  {activeSOS.location_description}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                {formatDisplayStatus(activeSOS)}
              </span>
              {activeSOS.assigned_responder && (
                <span className="px-2.5 py-1 rounded-full text-xs bg-slate-800 text-slate-300 border border-slate-700">
                  Responder: {activeSOS.assigned_responder}
                </span>
              )}
            </div>
          </div>
          {activeSOS.admin_notes && (
            <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5">
              <strong>Admin Note:</strong> {activeSOS.admin_notes}
            </p>
          )}
        </div>
      )}

      {/* Offline Draft Queue */}
      {offlineDrafts.length > 0 && (
        <div className="card p-4 border-amber-500/40 bg-amber-950/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-300 text-sm font-semibold">
              <WifiOff size={16} />
              Local Offline SOS Queue ({offlineDrafts.length}) — NOT Delivered to Server
            </div>
          </div>
          <p className="text-xs text-amber-200/80">
            These requests are stored only on your browser. Offline messages cannot reach rescue
            teams without an active network connection. Click Retry when internet connectivity is
            restored.
          </p>
          <div className="space-y-2">
            {offlineDrafts.map((d) => (
              <div
                key={d.client_message_id}
                className="p-3 rounded-lg bg-slate-900/80 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="text-xs space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                      {d.local_status}
                    </span>
                    <span className="text-slate-200 font-semibold">{d.payload.emergency_type}</span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      {d.payload.latitude.toFixed(4)}°N, {d.payload.longitude.toFixed(4)}°E
                    </span>
                  </div>
                  <p className="text-slate-300">{d.payload.message}</p>
                  <p className="text-[11px] text-slate-500">
                    Created: {new Date(d.created_at).toLocaleString('en-IN')} · ID:{' '}
                    {d.client_message_id}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRetryDraft(d)}
                    disabled={!isOnline || retryingDraftId === d.client_message_id}
                    className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {retryingDraftId === d.client_message_id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <RefreshCw size={13} />
                    )}
                    Retry Send
                  </button>
                  <button
                    onClick={() =>
                      setOfflineDrafts(removeOfflineSOSDraft(d.client_message_id))
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                    title="Discard local draft"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Prominent SOS Trigger + Form */}
        <div className="xl:col-span-5 space-y-5">
          {/* Large Red SOS Button Card */}
          <div className="card p-6 text-center bg-gradient-to-b from-red-950/40 to-slate-900 border-red-500/30">
            <button
              type="button"
              onClick={handleOpenConfirm}
              disabled={submitting}
              className="mx-auto w-36 h-36 rounded-full bg-gradient-to-br from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 active:scale-95 transition-all shadow-[0_0_35px_rgba(239,68,68,0.45)] border-4 border-red-300/40 flex flex-col items-center justify-center gap-1 text-white disabled:opacity-60 cursor-pointer"
            >
              <AlertOctagon size={36} />
              <span className="text-xl font-black tracking-wider">SOS</span>
              <span className="text-[10px] uppercase tracking-widest text-red-100">
                Tap to Alert
              </span>
            </button>
            <p className="text-xs text-slate-400 mt-4">
              A confirmation prompt will appear before transmitting your SOS.
            </p>
          </div>

          {/* Emergency Details Form */}
          <div className="card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <AlertTriangle size={16} className="text-red-400" />
              Emergency Details
            </h3>

            {/* GPS Detection */}
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-700/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                  <MapPin size={14} className="text-red-400" />
                  Location Coordinates
                </span>
                <button
                  type="button"
                  onClick={handleDetectGPS}
                  disabled={gpsLoading}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {gpsLoading ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Crosshair size={13} />
                  )}
                  {gpsLoading ? 'Detecting GPS…' : 'Detect My GPS Location'}
                </button>
              </div>

              {gpsError && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                  {gpsError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="Click map or use GPS"
                    className="input-field w-full text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="Click map or use GPS"
                    className="input-field w-full text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Location / Address {geoLoading && '(Resolving address…)'}
                </label>
                <input
                  type="text"
                  value={locationDescription}
                  onChange={(e) => setLocationDescription(e.target.value)}
                  placeholder="Auto-detected address or nearby landmark"
                  className="input-field w-full text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Emergency Type</label>
                <select
                  value={emergencyType}
                  onChange={(e) => setEmergencyType(e.target.value as SOSEmergencyType)}
                  className="input-field w-full text-xs"
                >
                  {EMERGENCY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1">
                  <Users size={12} /> People Needing Help
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={affectedPeople}
                  onChange={(e) => setAffectedPeople(Math.max(1, parseInt(e.target.value || '1', 10)))}
                  className="input-field w-full text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Emergency Description / Message
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe the situation, injuries, access blocks, or immediate needs..."
                className="input-field w-full text-xs"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1">
                <Phone size={12} /> Optional Contact Phone / Info
              </label>
              <input
                type="text"
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="Phone number or alternate contact (optional)"
                className="input-field w-full text-xs"
              />
            </div>

            {submitError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {submitError}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleOpenConfirm}
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Send size={14} /> Send SOS
              </button>
              <button
                type="button"
                onClick={handleSaveLocalDraft}
                className="btn-secondary text-xs px-3 py-2.5 flex items-center gap-1.5"
              >
                <Clock size={14} /> Save Draft
              </button>
            </div>
          </div>
        </div>

        {/* Right: Interactive Leaflet Map */}
        <div className="xl:col-span-7 card overflow-hidden flex flex-col" style={{ minHeight: 540 }}>
          <div className="p-3.5 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium flex items-center gap-2">
              <MapPin size={14} className="text-red-400" />
              Click anywhere on the map to set or adjust your SOS location
            </span>
            {latitude && longitude && (
              <span className="font-mono text-red-300">
                {Number(latitude).toFixed(5)}°N, {Number(longitude).toFixed(5)}°E
              </span>
            )}
          </div>
          <div ref={containerRef} className="w-full flex-1" style={{ minHeight: 490 }} />
        </div>
      </div>

      {/* Confirmation Dialog */}
      {showConfirm && (
        <div className="fixed inset-0 z-[2000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6 border-red-500/40 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center text-red-400">
                <AlertOctagon size={22} />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Confirm SOS Transmission</h3>
                <p className="text-xs text-slate-400">
                  Please verify these details before sending your emergency alert.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs space-y-1.5 text-slate-300">
              <p>
                <strong>Type:</strong> {emergencyType}
              </p>
              <p>
                <strong>Coordinates:</strong> {latitude}°N, {longitude}°E
              </p>
              {locationDescription && (
                <p>
                  <strong>Location:</strong> {locationDescription}
                </p>
              )}
              <p>
                <strong>People Affected:</strong> {affectedPeople}
              </p>
              <p>
                <strong>Message:</strong> {message}
              </p>
            </div>

            <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded p-2.5">
              Reminder: Web SOS alerts do not replace calling 112/108/101. Call emergency services
              directly if possible.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={submitting}
                className="btn-secondary text-xs px-4 py-2"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSendSOS}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                {submitting ? 'Sending…' : 'Confirm & Send SOS'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
