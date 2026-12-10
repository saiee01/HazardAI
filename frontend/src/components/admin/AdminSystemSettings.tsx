import { useEffect, useState, type FormEvent } from 'react';
import { Save, Sliders, CheckCircle2 } from 'lucide-react';
import Settings from '../settings/Settings';
import { api } from '../../services/api';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import type { SystemSettingsData } from '../../types';

export default function AdminSystemSettings() {
  const [form, setForm] = useState<SystemSettingsData>({
    default_max_risk_threshold: 0.7,
    default_route_gamma: 2.0,
    allow_user_registration: true,
    maintenance_notice: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getAdminSettings()
      .then(res => setForm(res.settings))
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load admin settings'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await api.updateAdminSettings(form);
      setForm(res.settings);
      setSavedMsg('Administrative configuration updated and audited.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Reuse existing System Diagnostics & Settings component */}
      <Settings />

      {/* Administrative Operational Controls */}
      <div className="card p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <Sliders size={15} className="text-purple-400" />
          Administrative Operational Settings
        </h3>

        {error && <ErrorMessage message={error} />}
        {savedMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 size={14} /> {savedMsg}
          </div>
        )}

        {loading ? (
          <div className="py-4 flex justify-center">
            <LoadingSpinner size="sm" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">Default Max Risk Threshold (0–1)</label>
              <input
                type="number"
                step="0.05"
                min={0}
                max={1}
                value={form.default_max_risk_threshold}
                onChange={e =>
                  setForm(f => ({ ...f, default_max_risk_threshold: parseFloat(e.target.value) || 0 }))
                }
                className="input-field text-xs"
              />
            </div>
            <div>
              <label className="label">Default Route Risk Gamma</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={20}
                value={form.default_route_gamma}
                onChange={e => setForm(f => ({ ...f, default_route_gamma: parseFloat(e.target.value) || 0 }))}
                className="input-field text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="label">System Maintenance / Advisory Notice (Optional)</label>
              <input
                type="text"
                value={form.maintenance_notice}
                onChange={e => setForm(f => ({ ...f, maintenance_notice: e.target.value }))}
                placeholder="Optional operational banner notice"
                className="input-field text-xs"
              />
            </div>
            <div className="md:col-span-2 flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={form.allow_user_registration}
                  onChange={e => setForm(f => ({ ...f, allow_user_registration: e.target.checked }))}
                  className="rounded"
                />
                Allow new public USER registrations
              </label>
              <button type="submit" disabled={saving} className="btn-primary text-xs flex items-center gap-2">
                {saving ? <LoadingSpinner size="sm" /> : <Save size={14} />}
                Save Administrative Settings
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
