import { useState, useCallback } from 'react';
import { getPredictionHistory, addPredictionToHistory, clearPredictionHistory } from '../services/historyService';
import type { PredictionHistoryEntry } from '../types';

export function usePredictionHistory() {
  const [history, setHistory] = useState<PredictionHistoryEntry[]>(() => getPredictionHistory());

  const add = useCallback((entry: PredictionHistoryEntry) => {
    addPredictionToHistory(entry);
    setHistory(getPredictionHistory());
  }, []);

  const clear = useCallback(() => {
    clearPredictionHistory();
    setHistory([]);
  }, []);

  return { history, add, clear };
}

