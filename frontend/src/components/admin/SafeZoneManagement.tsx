import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { ShieldCheck, Plus, Trash2, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { INDIA_STATES_EMERGENCY } from '../../data/indiaEmergency';
import type { SafeZoneItem } from '../../types';

export default function SafeZoneManagement() {
  const [items, setItems] = useState<SafeZoneItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [facilityType, setFacilityType] = useState('Emergency Shelter');
  const [state, setState] = useState('Maharashtra');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [capacity, setCapacity] = useState('');
  const [notes, setNotes] = useState('');

  const loadZones = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminSafeZones();
      setItems(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load safe zones');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadZones();
  }, [loadZones]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.createAdminSafeZone({
        name,
        facility_type: facilityType,
        state,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        contact_phone: contactPhone || null,
        capacity: capacity ? parseInt(capacity, 10) : null,
        notes: notes || null,
        is_active: true,
      });
      setName('');
      setLatitude('');
      setLongitude('');
      setContactPhone('');
      setCapacity('');
      setNotes('');
      await loadZones();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add safe zone');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (zone: SafeZoneItem) => {
    try {
      await api.updateAdminSafeZone(zone.id, { is_active: !Boolean(zone.is_active) });
      await loadZones();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update safe zone');
    }
  };

  const handleDelete = async (zone: SafeZoneItem) => {
    try {
      await api.deleteAdminSafeZone(zone.id);
      await loadZones();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete safe zone');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emergency & Safe Zone Management"
        subtitle="Add, verify, activate, or deactivate authorized safe-zone and shelter records"
        icon={<ShieldCheck size={22} className="text-purple-400" />}
        actions={
          <button onClick={loadZones} disabled={loading} className="btn-secondary flex items-center gap-2 text-xs">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error && <ErrorMessage message={error} onRetry={loadZones} />}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Add verified safe zone form */}
        <div className="card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <Plus size={15} className="text-emerald-400" /> Add Verified Safe Zone
          </h3>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="label">Facility Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. District Relief Camp"
                className="input-field text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Facility Type</label>
                <select value={facilityType} onChange={e => setFacilityType(e.target.value)} className="input-field text-xs">
                  <option value="Emergency Shelter">Emergency Shelter</option>
                  <option value="Relief Camp">Relief Camp</option>
                  <option value="Medical Center">Medical Center</option>
                  <option value="Community Hall">Community Hall</option>
                </select>
              </div>
              <div>
                <label className="label">State / UT</label>
                <select value={state} onChange={e => setState(e.target.value)} className="input-field text-xs">
                  {INDIA_STATES_EMERGENCY.filter(s => s.id !== 'all_india').map(s => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Latitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={latitude}
                  onChange={e => setLatitude(e.target.value)}
                  placeholder="19.07600"
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="label">Longitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={longitude}
                  onChange={e => setLongitude(e.target.value)}
                  placeholder="72.87770"
                  className="input-field text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Contact Phone</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={e => setContactPhone(e.target.value)}
                  placeholder="1077 / +91..."
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="label">Capacity</label>
                <input
                  type="number"
                  min={0}
                  value={capacity}
                  onChange={e => setCapacity(e.target.value)}
                  placeholder="Optional"
                  className="input-field text-xs"
                />
              </div>
            </div>
            <div>
              <label className="label">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Verified source or access notes"
                className="input-field text-xs"
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full text-xs flex items-center justify-center gap-2">
              {submitting ? <LoadingSpinner size="sm" /> : <Plus size={14} />}
              Add Safe Zone Record
            </button>
          </form>
        </div>

        {/* List */}
        <div className="xl:col-span-2 card overflow-hidden">
          <div className="p-4 border-b border-slate-800 text-sm font-semibold text-slate-200">
            Managed Safe Zones ({items.length})
          </div>
          {loading ? (
            <div className="p-10 flex justify-center">
              <LoadingSpinner size="md" />
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No custom safe zones added yet. Add verified records using the form.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {items.map(z => {
                const active = Boolean(z.is_active);
                return (
                  <div key={z.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-200">{z.name}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                          {z.facility_type}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                          }`}
                        >
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {z.state} · <span className="font-mono">{z.latitude.toFixed(5)}°N, {z.longitude.toFixed(5)}°E</span>
                        {z.contact_phone ? ` · Phone: ${z.contact_phone}` : ''}
                        {z.capacity ? ` · Capacity: ${z.capacity}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleActive(z)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 inline-flex items-center gap-1"
                      >
                        {active ? <XCircle size={12} /> : <CheckCircle2 size={12} />}
                        {active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        onClick={() => handleDelete(z)}
                        className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 inline-flex items-center gap-1"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
