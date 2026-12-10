import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, Wifi, WifiOff, RefreshCw, Bell, MapPin, Globe, ChevronDown, Check, Sun, Moon } from 'lucide-react';
import clsx from 'clsx';
import { useHealth } from '../../hooks/useHealth';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { REGIONS, type RegionConfig } from '../../config/regions';
import { api } from '../../services/api';
import type { NotificationItem } from '../../types';

interface TopbarProps {
  onMobileMenuOpen: () => void;
  sidebarCollapsed: boolean;
}

export default function Topbar({ onMobileMenuOpen, sidebarCollapsed }: TopbarProps) {
  const { health, loading, error, refetch } = useHealth();
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [time, setTime] = useState(new Date());
  const [selectedRegion, setSelectedRegion] = useState<RegionConfig>(REGIONS[0]);
  const [regionMenuOpen, setRegionMenuOpen] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unread_count || 0);
    } catch {
      // Ignore transient polling failures
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 15000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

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

          {/* Theme Toggle (Dark / Light) */}
          <div
            role="group"
            aria-label="Theme selection"
            className="flex items-center p-0.5 rounded-lg bg-slate-800 border border-slate-700/60"
          >
            <button
              type="button"
              onClick={() => setTheme('dark')}
              title="Switch to Dark Mode"
              aria-pressed={theme === 'dark'}
              className={clsx(
                'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors',
                theme === 'dark'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <Moon size={12} />
              <span className="hidden lg:inline">Dark</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              title="Switch to Light Mode (Arctic Blue & Slate)"
              aria-pressed={theme === 'light'}
              className={clsx(
                'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors',
                theme === 'light'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <Sun size={12} />
              <span className="hidden lg:inline">Light</span>
            </button>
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
          <div className="relative">
            <button
              onClick={() => setNotifOpen(o => !o)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors relative"
              title="Notifications"
            >
              <Bell size={16} />
              {(unreadCount > 0 || error || isDegraded) && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 0 ? (unreadCount > 9 ? '9+' : unreadCount) : '!'}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-10 w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Notifications ({unreadCount} unread)
                  </span>
                  {unreadCount > 0 && (
                    <button
                      onClick={async () => {
                        await api.markAllNotificationsRead();
                        fetchNotifications();
                      }}
                      className="text-[11px] text-blue-400 hover:text-blue-300 flex items-center gap-1"
                    >
                      <Check size={12} /> Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={async () => {
                          if (!n.is_read) {
                            await api.markNotificationRead(n.id);
                            fetchNotifications();
                          }
                          setNotifOpen(false);
                          navigate(user?.role === 'ADMIN' ? '/admin/sos' : '/my-sos');
                        }}
                        className={clsx(
                          'w-full text-left px-3.5 py-2.5 hover:bg-slate-800/70 transition-colors space-y-0.5',
                          !n.is_read && 'bg-blue-500/5'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-200">{n.title}</span>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-red-400 flex-shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-400 line-clamp-2">{n.message}</p>
                        <p className="text-[10px] text-slate-500 font-mono">
                          {new Date(n.created_at).toLocaleString('en-IN')}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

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
