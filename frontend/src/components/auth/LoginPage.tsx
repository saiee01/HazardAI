import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Shield, LogIn, UserPlus, Lock, Mail, User, Phone, MapPin, AlertTriangle, Sun, Moon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { LoadingSpinner } from '../common/Feedback';
import { INDIA_STATES_EMERGENCY } from '../../data/indiaEmergency';

export default function LoginPage() {
  const { user, login, register } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [state, setState] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/'} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === 'login') {
        const loggedIn = await login(email, password);
        navigate(loggedIn.role === 'ADMIN' ? '/admin' : '/', { replace: true });
      } else {
        const registered = await register({
          full_name: fullName,
          email,
          password,
          phone: phone || undefined,
          state: state || undefined,
        });
        navigate(registered.role === 'ADMIN' ? '/admin' : '/', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative">
      <div className="absolute top-4 right-4 flex items-center p-0.5 rounded-lg bg-slate-800 border border-slate-700/60">
        <button
          type="button"
          onClick={() => setTheme('dark')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
            theme === 'dark' ? 'bg-blue-600 text-white' : 'text-slate-400'
          }`}
        >
          <Moon size={12} /> Dark
        </button>
        <button
          type="button"
          onClick={() => setTheme('light')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
            theme === 'light' ? 'bg-blue-600 text-white' : 'text-slate-400'
          }`}
        >
          <Sun size={12} /> Light
        </button>
      </div>
      <div className="w-full max-w-md space-y-6">
        {/* Header / Brand */}
        <div className="text-center space-y-2">
          <div className="inline-flex w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 items-center justify-center shadow-xl shadow-blue-900/40">
            <Shield size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">HazardAI · India</h1>
          <p className="text-xs text-slate-400">
            India-Wide Disaster Intelligence &amp; Dynamic Evacuation System
          </p>
        </div>

        {/* Auth Card */}
        <div className="card p-6 space-y-5">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'login' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LogIn size={14} /> Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'register' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserPlus size={14} /> Register User
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'register' && (
              <div>
                <label className="label flex items-center gap-1.5">
                  <User size={12} /> Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="input-field text-sm"
                />
              </div>
            )}

            <div>
              <label className="label flex items-center gap-1.5">
                <Mail size={12} /> Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="input-field text-sm"
              />
            </div>

            <div>
              <label className="label flex items-center gap-1.5">
                <Lock size={12} /> Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={tab === 'register' ? 'Minimum 6 characters' : 'Enter password'}
                className="input-field text-sm"
              />
            </div>

            {tab === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label flex items-center gap-1.5">
                    <Phone size={12} /> Phone (Optional)
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+91..."
                    className="input-field text-xs"
                  />
                </div>
                <div>
                  <label className="label flex items-center gap-1.5">
                    <MapPin size={12} /> State / UT
                  </label>
                  <select
                    value={state}
                    onChange={e => setState(e.target.value)}
                    className="input-field text-xs"
                  >
                    <option value="">Select state…</option>
                    {INDIA_STATES_EMERGENCY.filter(s => s.id !== 'all_india').map(s => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
                <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 text-sm"
            >
              {submitting ? <LoadingSpinner size="sm" /> : tab === 'login' ? <LogIn size={15} /> : <UserPlus size={15} />}
              {submitting
                ? 'Please wait…'
                : tab === 'login'
                ? 'Sign In to HazardAI'
                : 'Create User Account'}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
            <p className="text-slate-300 font-medium">Role-Based Access</p>
            <p>
              • Standard accounts access the <strong>User Panel</strong> (predictions, map, evacuation routing &amp; personal history).
            </p>
            <p>
              • Administrator accounts sign in here to access the <strong>Admin Panel</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
