import type { SOSOfflineDraft } from '../types';

const DRAFT_QUEUE_KEY = 'hazardai_sos_offline_queue';

export function generateClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sos-msg-${crypto.randomUUID()}`;
  }
  return `sos-msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOfflineSOSDrafts(): SOSOfflineDraft[] {
  try {
    const raw = localStorage.getItem(DRAFT_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineSOSDraft(draft: SOSOfflineDraft): SOSOfflineDraft[] {
  const existing = getOfflineSOSDrafts().filter(
    d => d.client_message_id !== draft.client_message_id
  );
  const next = [draft, ...existing];
  localStorage.setItem(DRAFT_QUEUE_KEY, JSON.stringify(next));
  return next;
}

export function removeOfflineSOSDraft(clientMessageId: string): SOSOfflineDraft[] {
  const next = getOfflineSOSDrafts().filter(
    d => d.client_message_id !== clientMessageId
  );
  localStorage.setItem(DRAFT_QUEUE_KEY, JSON.stringify(next));
  return next;
}
