import type { PredictionHistoryEntry } from '../types';

const HISTORY_KEY = 'hazard_prediction_history';
const MAX_HISTORY = 50;

export function getPredictionHistory(): PredictionHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addPredictionToHistory(entry: PredictionHistoryEntry): void {
  const history = getPredictionHistory();
  history.unshift(entry);
  if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

export function clearPredictionHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}

