import { useEffect, useState, useCallback } from 'react';
import { AlertOctagon, Clock, Loader2, RefreshCw, WifiOff, XCircle } from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { ErrorMessage, LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import {
  getOfflineSOSDrafts,
  removeOfflineSOSDraft,
  saveOfflineSOSDraft,
} from '../../services/sosOfflineQueue';
import type { SOSOfflineDraft, SOSRecord } from '../../types';

const STATUS_BADGE: Record<string, string> = {
  Pending: 'bg-red-500/15 text-red-300 border-red-500/30',
  Acknowledged: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Responding: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Cancelled: 'bg-slate-600/20 text-slate-400 border-slate-600/30',
};

function getDisplayStatus(r: SOSRecord): string {
  if (r.response_status === 'Pending') return 'Submitted to Server';
  if (r.response_status === 'Acknowledged') return 'Acknowledged by Admin';
  return r.response_status;
}

export default function MySOSHistory() {
  const [requests, setRequests] = useState<SOSRecord[]>([]);
  const [offlineDrafts, setOfflineDrafts] = useState<SOSOfflineDraft[]>(() =>
    getOfflineSOSDrafts()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    setOfflineDrafts(getOfflineSOSDrafts());
    try {
      const res = await api.getMySOSRequests();
      setRequests(res.requests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SOS history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleCancel = async (sosId: string) => {
    setCancellingId(sosId);
    setError(null);
    try {
      const updated = await api.cancelMySOS(sosId);
      setRequests((prev) => prev.map((r) => (r.sos_id === sosId ? updated : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel SOS request');
    } finally {
      setCancellingId(null);
    }
  };

  const handleRetryDraft = async (draft: SOSOfflineDraft) => {
    setRetryingId(draft.client_message_id);
    setError(null);
    try {
      await api.createSOS(draft.payload);
      setOfflineDrafts(removeOfflineSOSDraft(draft.client_message_id));
      await loadHistory();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Retry failed';
      setOfflineDrafts(
        saveOfflineSOSDraft({
          ...draft,
          local_status: 'Waiting for Internet',
          last_attempt_at: new Date().toISOString(),
          last_error: msg,
        })
      );
      setError(`Could not submit offline draft: ${msg}`);
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My SOS History"
        subtitle="Track your submitted SOS emergency requests, admin response notes, and local offline drafts"
        icon={<AlertOctagon size={22} className="text-red-400" />}
        actions={
          <button
            onClick={loadHistory}
            disabled={loading}
            className="btn-secondary flex items-center gap-2 text-xs"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error && <ErrorMessage message={error} onRetry={loadHistory} />}

      {offlineDrafts.length > 0 && (
        <div className="card p-4 border-amber-500/40 bg-amber-950/20 space-y-2.5">
          <p className="text-xs font-semibold text-amber-300 flex items-center gap-2">
            <WifiOff size={14} /> Unsent Local Drafts ({offlineDrafts.length}) — NOT Delivered to Server
          </p>
          {offlineDrafts.map((d) => (
            <div
              key={d.client_message_id}
              className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold mr-2">
                  {d.local_status}
                </span>
                <strong className="text-slate-200">{d.payload.emergency_type}</strong>
                <span className="text-slate-400 ml-2">
                  ({d.payload.latitude.toFixed(4)}°N, {d.payload.longitude.toFixed(4)}°E)
                </span>
                <p className="text-slate-300 mt-1">{d.payload.message}</p>
              </div>
              <button
                onClick={() => handleRetryDraft(d)}
                disabled={retryingId === d.client_message_id}
                className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5"
              >
                {retryingId === d.client_message_id ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCw size={13} />
                )}
                Retry Send
              </button>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="card p-10 flex justify-center">
          <LoadingSpinner size="md" />
        </div>
      ) : requests.length === 0 ? (
        <div className="card p-10 text-center text-sm text-slate-400">
          You have not submitted any SOS requests yet.
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((r) => {
            const canCancel = r.response_status === 'Pending' || r.response_status === 'Acknowledged';
            return (
              <div key={r.sos_id} className="card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-200">{r.sos_id}</span>
                      <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-300 text-xs font-semibold">
                        {r.emergency_type}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_BADGE[r.response_status] || STATUS_BADGE.Pending
                        }`}
                      >
                        {getDisplayStatus(r)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                      <Clock size={12} />
                      {new Date(r.created_at).toLocaleString('en-IN')} ·{' '}
                      {r.location_description || `${r.latitude.toFixed(4)}°N, ${r.longitude.toFixed(4)}°E`} ·{' '}
                      {r.affected_people} person(s)
                    </p>
                  </div>

                  {canCancel && (
                    <button
                      onClick={() => handleCancel(r.sos_id)}
                      disabled={cancellingId === r.sos_id}
                      className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-red-300 hover:border-red-500/40 flex items-center gap-1.5"
                    >
                      <XCircle size={13} />
                      {cancellingId === r.sos_id ? 'Cancelling…' : 'Cancel SOS'}
                    </button>
                  )}
                </div>

                <p className="text-xs text-slate-200 bg-slate-900/70 p-3 rounded-lg border border-slate-800">
                  {r.message}
                </p>

                {(r.assigned_responder || r.admin_notes) && (
                  <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-200 space-y-1">
                    {r.assigned_responder && (
                      <p>
                        <strong>Assigned Responder:</strong> {r.assigned_responder}
                      </p>
                    )}
                    {r.admin_notes && (
                      <p>
                        <strong>Admin Response Notes:</strong> {r.admin_notes}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
