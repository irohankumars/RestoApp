import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

const listeners = new Set<() => void>();

export function refreshManagement() {
  listeners.forEach((listener) => listener());
}

export function useLocalData<T>(load: () => Promise<T>) {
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
        if (active && current === request) setError(cause instanceof Error ? cause.message : 'Could not load local data.');
      });
    };
    retry.current = refresh;
    refresh();
    listeners.add(refresh);
    return () => { active = false; retry.current = null; listeners.delete(refresh); };
  }, [load]));

  return { data, error, reload };
}

export async function commit(save: () => Promise<unknown>, close?: () => void) {
  await save();
  refreshManagement();
  close?.();
}

