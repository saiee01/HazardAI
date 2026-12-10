import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Mountain,
  Flame,
  Map,
  Route,
  BarChart3,
  AlertTriangle,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  Shield,
  History,
  Navigation,
  UserCog,
  LogOut,
  Users,
  Cpu,
  Activity,
  ShieldCheck,
  FileText,
  AlertOctagon,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../context/AuthContext';

const userNavItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/sos', icon: AlertOctagon, label: 'SOS Emergency' },
  { to: '/landslide', icon: Mountain, label: 'Landslide Prediction' },
  { to: '/wildfire', icon: Flame, label: 'Wildfire Prediction' },
  { to: '/map', icon: Map, label: 'Hazard Map' },
  { to: '/evacuation', icon: Route, label: 'Evacuation Planner' },
  { to: '/analytics', icon: BarChart3, label: 'Risk Analytics' },
  { to: '/emergency', icon: AlertTriangle, label: 'Emergency Information' },
  { to: '/my-sos', icon: AlertOctagon, label: 'My SOS History' },
  { to: '/my-predictions', icon: History, label: 'My Prediction History' },
  { to: '/my-routes', icon: Navigation, label: 'My Route History' },
  { to: '/profile', icon: UserCog, label: 'My Profile / Account Settings' },
];

const adminNavItems = [
  { to: '/admin', icon: LayoutDashboard, label: 'Admin Dashboard', end: true },
  { to: '/admin/sos', icon: AlertOctagon, label: 'SOS Monitoring' },
  { to: '/admin/users', icon: Users, label: 'User Management' },
  { to: '/admin/predictions', icon: History, label: 'Prediction History' },
  { to: '/admin/routes', icon: Navigation, label: 'Evacuation Route History' },
  { to: '/admin/monitoring', icon: Activity, label: 'Hazard Monitoring' },
  { to: '/admin/models', icon: Cpu, label: 'AI Model Management' },
  { to: '/admin/analytics', icon: BarChart3, label: 'System Analytics' },
  { to: '/admin/safe-zones', icon: ShieldCheck, label: 'Emergency & Safe Zone Management' },
  { to: '/admin/settings', icon: Settings, label: 'System Settings' },
  { to: '/admin/audit-logs', icon: FileText, label: 'Audit Logs' },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

export default function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const isAdmin = user?.role === 'ADMIN';
  const navItems = isAdmin ? adminNavItems : userNavItems;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={onMobileClose}
        />
      )}

      <aside
        className={clsx(
          'fixed top-0 left-0 h-full z-50 flex flex-col',
          'bg-slate-900 border-r border-slate-700/50',
          'transition-all duration-300 ease-in-out',
          collapsed ? 'w-16' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo */}
        <div
          className={clsx(
            'flex items-center border-b border-slate-700/50 h-16 px-4 flex-shrink-0',
            collapsed ? 'justify-center' : 'justify-between'
          )}
        >
          <div className="flex items-center gap-3 overflow-hidden">
            <div
              className={clsx(
                'flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center shadow-lg',
                isAdmin
                  ? 'bg-gradient-to-br from-purple-500 to-indigo-700'
                  : 'bg-gradient-to-br from-blue-500 to-blue-700'
              )}
            >
              <Shield className="w-4.5 h-4.5 text-white" size={18} />
            </div>
            {!collapsed && (
              <div className="overflow-hidden">
                <p className="text-sm font-bold text-white leading-tight whitespace-nowrap">HazardAI</p>
                <p className="text-[10px] text-slate-400 leading-tight whitespace-nowrap">
                  {isAdmin ? 'Admin Console · India' : 'India'}
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={onMobileClose}
              className="lg:hidden p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
            >
              <X size={16} />
            </button>
            <button
              onClick={onToggle}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/80 transition-colors"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-0.5">
          {!collapsed && (
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest px-3 pb-2">
              {isAdmin ? 'Admin Panel' : 'User Panel'}
            </p>
          )}
          {navItems.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onMobileClose}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 group relative',
                  isActive
                    ? isAdmin
                      ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                      : 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/60',
                  collapsed && 'justify-center px-2'
                )
              }
              title={collapsed ? label : undefined}
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={18}
                    className={clsx(
                      'flex-shrink-0',
                      isActive ? (isAdmin ? 'text-purple-400' : 'text-blue-400') : ''
                    )}
                  />
                  {!collapsed && <span className="truncate">{label}</span>}
                  {isActive && !collapsed && (
                    <span
                      className={clsx(
                        'ml-auto w-1.5 h-1.5 rounded-full flex-shrink-0',
                        isAdmin ? 'bg-purple-400' : 'bg-blue-400'
                      )}
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}

          {/* Logout item */}
          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? 'Logout' : undefined}
            className={clsx(
              'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
              'text-red-400/90 hover:text-red-300 hover:bg-red-500/10 mt-2',
              collapsed && 'justify-center px-2'
            )}
          >
            <LogOut size={18} className="flex-shrink-0" />
            {!collapsed && <span className="truncate">Logout</span>}
          </button>
        </nav>

        {/* Footer */}
        {!collapsed && (
          <div className="border-t border-slate-700/50 p-4">
            <div className="text-[10px] text-slate-500 space-y-0.5">
              <p className="font-medium text-slate-400">Coverage</p>
              <p>India-Wide Routing</p>
              <p>All-India National Models</p>
              <p className="text-blue-400/70">v3.0 · RandomForest · OSRM</p>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
