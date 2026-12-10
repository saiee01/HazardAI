import { useEffect, useState, useCallback } from 'react';
import { Users, Search, RefreshCw, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../utils';
import type { AuthUser } from '../../types';

export default function UserManagement() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminUsers({
        q: search || undefined,
        role: roleFilter || undefined,
        is_active: statusFilter === '' ? undefined : statusFilter === 'active',
      });
      setUsers(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const toggleStatus = async (target: AuthUser) => {
    setBusyId(target.id);
    setError(null);
    try {
      await api.updateAdminUserStatus(target.id, !target.is_active);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusyId(null);
    }
  };

  const toggleRole = async (target: AuthUser) => {
    const nextRole = target.role === 'ADMIN' ? 'USER' : 'ADMIN';
    setBusyId(target.id);
    setError(null);
    try {
      await api.updateAdminUserRole(target.id, nextRole);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        subtitle="View registered users, manage roles, and activate or deactivate accounts"
        icon={<Users size={22} className="text-purple-400" />}
        actions={
          <button onClick={loadUsers} disabled={loading} className="btn-secondary flex items-center gap-2 text-xs">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {/* Search & Filters */}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, email, or state…"
            className="input-field text-xs pl-8 w-full"
          />
        </div>
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="input-field text-xs w-36">
          <option value="">All Roles</option>
          <option value="USER">USER</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input-field text-xs w-40">
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Deactivated</option>
        </select>
      </div>

      {error && <ErrorMessage message={error} onRetry={loadUsers} />}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">State / Phone</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map(u => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-900/50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-200">{u.full_name}</div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <div>{u.state || '—'}</div>
                        <div className="text-[10px] text-slate-500">{u.phone || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            u.role === 'ADMIN'
                              ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                              : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            u.is_active
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-red-500/15 text-red-300 border-red-500/30'
                          }`}
                        >
                          {u.is_active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                        {u.last_login_at ? formatDateTime(u.last_login_at) : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          disabled={isSelf || busyId === u.id}
                          onClick={() => toggleRole(u)}
                          title={isSelf ? 'Cannot change your own role' : 'Toggle role'}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <ShieldCheck size={12} />
                          {u.role === 'ADMIN' ? 'Make USER' : 'Make ADMIN'}
                        </button>
                        <button
                          disabled={isSelf || busyId === u.id}
                          onClick={() => toggleStatus(u)}
                          title={isSelf ? 'Cannot deactivate your own account' : 'Toggle status'}
                          className={`px-2.5 py-1 rounded-lg border disabled:opacity-40 inline-flex items-center gap-1 ${
                            u.is_active
                              ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500/30 text-red-300'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                          }`}
                        >
                          {u.is_active ? <UserX size={12} /> : <UserCheck size={12} />}
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
