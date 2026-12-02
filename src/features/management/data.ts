import { safeErrorMessage } from '../../lib/errors';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

const listeners = new Set<() => void>();

export function subscribeManagement(refresh: () => void) {
  listeners.add(refresh);
  return () => { listeners.delete(refresh); };
}

export function refreshManagement() {
  listeners.forEach((listener) => listener());
}

export function useLocalData<T>(load: () => Promise<T>, interval?: number) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const retry = useRef<(() => void) | null>(null);
  const reload = useCallback(() => retry.current?.(), []);

  useFocusEffect(useCallback(() => {
    let active = true;
    let request = 0;
    const refresh = () => {
      const current = ++request;
      void load().then((value) => {
        if (active && current === request) {
          setData(value);
          setError('');
        }
      }).catch((cause: unknown) => {
        if (active && current === request) setError(safeErrorMessage(cause, 'load'));
      });
    };
    retry.current = refresh;
    refresh();
    const unsubscribe = subscribeManagement(refresh);
    const timer = interval ? setInterval(refresh, interval) : undefined;
    return () => { active = false; retry.current = null; clearInterval(timer); unsubscribe(); };
  }, [load, interval]));

  return { data, error, reload };
}

export async function commit(save: () => Promise<unknown>, close?: () => void) {
  await save();
  refreshManagement();
  close?.();
}

