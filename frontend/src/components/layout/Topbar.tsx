import { useState, useEffect } from 'react';
import { Menu, Wifi, WifiOff, RefreshCw, Bell, MapPin, Globe, ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import { useHealth } from '../../hooks/useHealth';
import { useAuth } from '../../context/AuthContext';
import { REGIONS, type RegionConfig } from '../../config/regions';

interface TopbarProps {
  onMobileMenuOpen: () => void;
  sidebarCollapsed: boolean;
}

export default function Topbar({ onMobileMenuOpen, sidebarCollapsed }: TopbarProps) {
  const { health, loading, error, refetch } = useHealth();
  const { user } = useAuth();
  const [time, setTime] = useState(new Date());
  const [selectedRegion, setSelectedRegion] = useState<RegionConfig>(REGIONS[0]);
  const [regionMenuOpen, setRegionMenuOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isOnline = health?.status === 'ok';
  const isDegraded = health?.status === 'degraded';

  return (
    <header>
      <div
        className={clsx(
          'fixed top-0 right-0 h-16 flex items-center gap-3 px-4',
          'bg-slate-900/95 backdrop-blur-sm border-b border-slate-700/50',
          'transition-all duration-300 z-30',
        )}
        style={{ left: sidebarCollapsed ? '4rem' : '16rem' }}
      >
        {/* Mobile menu button */}
        <button
          onClick={onMobileMenuOpen}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
        >
          <Menu size={20} />
        </button>

        {/* Region Selector (Future expansion ready) */}
        <div className="relative">
          <button
            onClick={() => setRegionMenuOpen(!regionMenuOpen)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/70 hover:border-slate-600 transition-colors text-xs font-medium text-slate-200"
          >
            <Globe size={13} className="text-blue-400" />
            <span>{selectedRegion.name}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <ChevronDown size={12} className="text-slate-400" />
          </button>

          {regionMenuOpen && (
            <div className="absolute top-full left-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 z-50">
              <p className="text-[10px] uppercase font-semibold text-slate-400 px-2 py-1 tracking-wider">
                Geographic Scope
              </p>
              {REGIONS.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    if (r.status === 'active') {
                      setSelectedRegion(r);
                    }
                    setRegionMenuOpen(false);
                  }}
                  className={clsx(
                    'w-full text-left p-2 rounded-lg text-xs flex flex-col gap-0.5 transition-colors',
                    r.id === selectedRegion.id ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30' : 'hover:bg-slate-800 text-slate-300'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{r.name}</span>
                    <span
                      className={clsx(
                        'text-[9px] px-1.5 py-0.5 rounded font-mono',
                        r.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-700 text-slate-400'
                      )}
                    >
                      {r.status === 'active' ? 'Active' : 'Pipeline'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 truncate">{r.notes}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="hidden md:flex items-center gap-2 text-slate-400 text-xs">
          <MapPin size={13} className="text-slate-500" />
          <span className="text-slate-400">India-Wide Disaster Intelligence & Evacuation System</span>
        </div>

        <div className="ml-auto flex items-center gap-3">
          {/* Backend status */}
          <div
            className={clsx(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
              error ? 'text-red-400 bg-red-500/10 border-red-500/20' :
              isDegraded ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' :
              isOnline ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' :
              'text-slate-400 bg-slate-700/40 border-slate-600/40'
            )}
          >
            {loading ? (
              <RefreshCw size={11} className="animate-spin" />
            ) : error ? (
              <WifiOff size={11} />
            ) : (
              <Wifi size={11} />
            )}
            <span className="hidden sm:inline">
              {loading ? 'Checking...' : error ? 'Offline' : isDegraded ? 'Degraded' : 'API Online'}
            </span>
          </div>

          {/* Refresh button */}
          <button
            onClick={refetch}
            disabled={loading}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors disabled:opacity-50"
            title="Refresh status"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          {/* Notifications */}
          <button className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors relative">
            <Bell size={16} />
            {(error || isDegraded) && (
              <span className="absolute top-0.5 right-0.5 w-2 h-2 bg-red-500 rounded-full" />
            )}
          </button>

          {/* Time */}
          <div className="hidden md:flex flex-col items-end">
            <span className="text-xs font-mono text-slate-300 leading-none">
              {time.toLocaleTimeString('en-IN', { hour12: false })}
            </span>
            <span className="text-[10px] text-slate-500 leading-none mt-0.5">
              {time.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>

          {user && (
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-700/60">
              <span
                className={clsx(
                  'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                  user.role === 'ADMIN'
                    ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                    : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                )}
              >
                {user.role}
              </span>
              <span className="text-xs text-slate-300 font-medium max-w-[120px] truncate">
                {user.full_name}
              </span>
            </div>
          )}

          <div
            className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
            title={user ? `${user.full_name} (${user.email})` : 'India'}
          >
            {user?.full_name
              ? user.full_name
                  .split(' ')
                  .map(p => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()
              : 'IN'}
          </div>
        </div>
      </div>
    </header>
  );
}
