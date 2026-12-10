import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { api } from '../services/api';
import type { EnvironmentalDataResponse } from '../types';

export type FieldOrigin = 'auto' | 'manual' | 'missing';

interface UseEnvironmentalDataOptions {
  hazardType: 'landslide' | 'wildfire';
  onDataFetched: (data: EnvironmentalDataResponse) => void;
  onFetchStart?: () => void;
}

export function useEnvironmentalData({
  hazardType,
  onDataFetched,
  onFetchStart,
}: UseEnvironmentalDataOptions) {
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [envMeta, setEnvMeta] = useState<EnvironmentalDataResponse | null>(null);

  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const onDataFetchedRef = useRef(onDataFetched);
  const onFetchStartRef = useRef(onFetchStart);
  onDataFetchedRef.current = onDataFetched;
  onFetchStartRef.current = onFetchStart;

  const cancelPending = useCallback(() => {
    requestSeqRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const fetchForCoordinates = useCallback(
    async (lat: number, lon: number) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        setFetchError('Invalid numeric coordinates.');
        return;
      }
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        setFetchError('Latitude must be -90° to 90° and Longitude -180° to 180°.');
        return;
      }
      if (lat < 6.0 || lat > 38.0 || lon < 68.0 || lon > 98.0) {
        setFetchError('Coordinates must fall within the Indian geographical region (6.0°–38.0°N, 68.0°–98.0°E).');
        return;
      }

      // Cancel any older in-flight request to eliminate race conditions
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqId = ++requestSeqRef.current;

      setFetching(true);
      setFetchError(null);
      setEnvMeta(null);
      onFetchStartRef.current?.();

      try {
        const res = await api.fetchEnvironmentalData(
          { latitude: lat, longitude: lon, hazard_type: hazardType },
          controller.signal,
        );

        // Ignore stale response if a newer request was issued
        if (reqId !== requestSeqRef.current) return;

        setEnvMeta(res);
        if (res.data_status === 'error') {
          setFetchError(res.message || 'Environmental data providers failed for these coordinates.');
        } else if (res.data_status === 'partial') {
          setFetchError(
            res.message || `Some fields could not be fetched (${res.missing_fields.join(', ')}). Enter missing values manually or retry.`
          );
        }
        onDataFetchedRef.current(res);
      } catch (err) {
        if (axios.isCancel(err) || (err instanceof Error && err.name === 'CanceledError')) {
          return;
        }
        if (reqId !== requestSeqRef.current) return;
        setFetchError(err instanceof Error ? err.message : 'Failed to fetch environmental data.');
      } finally {
        if (reqId === requestSeqRef.current) {
          setFetching(false);
        }
      }
    },
    [hazardType],
  );

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  return {
    fetching,
    fetchError,
    envMeta,
    fetchForCoordinates,
    cancelPending,
    setFetchError,
  };
}
