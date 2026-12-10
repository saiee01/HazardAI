import { useState, type FormEvent } from 'react';
import { UserCog, Lock, LogOut, CheckCircle2, AlertTriangle, Save } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../common/PageHeader';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { formatDateTime } from '../../utils';
import { INDIA_STATES_EMERGENCY } from '../../data/indiaEmergency';
import { LoadingSpinner } from '../common/Feedback';

export default function ProfileSettings() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [state, setState] = useState(user?.state || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await api.updateProfile({
        full_name: fullName,
        phone: phone || undefined,
        state: state || undefined,
      });
      await refreshUser();
      setProfileMsg({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setProfileMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update profile' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    setSavingPwd(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setPwdMsg({ type: 'err', text: err instanceof Error ? err.message : 'Password change failed' });
    } finally {
      setSavingPwd(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile / Account Settings"
        subtitle="Manage your personal information, password, and active session"
        icon={<UserCog size={22} className="text-blue-400" />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile details */}
        <div className="card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <UserCog size={15} className="text-blue-400" /> Personal Details
          </h3>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label className="label">Email Address</label>
              <input type="text" disabled value={user?.email || ''} className="input-field text-xs opacity-70" />
            </div>

            <div>
              <label className="label">Role &amp; Account Created</label>
              <div className="text-xs text-slate-400 bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-2 flex justify-between">
                <span>Role: <strong className="text-blue-300">{user?.role}</strong></span>
                <span>Joined: {user?.created_at ? formatDateTime(user.created_at) : '—'}</span>
              </div>
            </div>

            <div>
              <label className="label">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                className="input-field text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="+91..."
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="label">State / UT</label>
                <select value={state} onChange={e => setState(e.target.value)} className="input-field text-xs">
                  <option value="">Select state…</option>
                  {INDIA_STATES_EMERGENCY.filter(s => s.id !== 'all_india').map(s => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {profileMsg && (
              <div
                className={`p-2.5 rounded-lg text-xs flex items-center gap-2 border ${
                  profileMsg.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                {profileMsg.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                <span>{profileMsg.text}</span>
              </div>
            )}

            <button type="submit" disabled={savingProfile} className="btn-primary text-xs flex items-center gap-2">
              {savingProfile ? <LoadingSpinner size="sm" /> : <Save size={14} />}
              Save Profile
            </button>
          </form>
        </div>

        {/* Password & Logout */}
        <div className="space-y-6">
          <div className="card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Lock size={15} className="text-amber-400" /> Change Password
            </h3>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="label">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="label">New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="label">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="input-field text-sm"
                />
              </div>

              {pwdMsg && (
                <div
                  className={`p-2.5 rounded-lg text-xs flex items-center gap-2 border ${
                    pwdMsg.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-red-500/10 border-red-500/30 text-red-300'
                  }`}
                >
                  {pwdMsg.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  <span>{pwdMsg.text}</span>
                </div>
              )}

              <button type="submit" disabled={savingPwd} className="btn-secondary text-xs flex items-center gap-2">
                {savingPwd ? <LoadingSpinner size="sm" /> : <Lock size={14} />}
                Update Password
              </button>
            </form>
          </div>

          <div className="card p-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-200">Session Management</p>
              <p className="text-xs text-slate-400">Sign out of your authenticated HazardAI session</p>
            </div>
            <button onClick={handleLogout} className="btn-danger text-xs flex items-center gap-2">
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
