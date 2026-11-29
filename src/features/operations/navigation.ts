import { useCallback, useState } from 'react';
import { useFocusEffect, type Href } from 'expo-router';
import { AppState } from 'react-native';

import { elapsedMinutes } from '../../lib/operations';
import type { Role } from '../../lib/workspace';

export function serviceRoute(role: Role, table: string): Href {
  return { pathname: role === 'owner' ? '/owner-service' : '/server-service', params: { table } };
}

export function orderRoute(role: Role, order: string): Href {
  return { pathname: role === 'owner' ? '/owner-order' : '/server-order', params: { order } };
}

export function useServiceClock() {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 30000);
    const foreground = AppState.addEventListener('change', (state) => { if (state === 'active') setNow(Date.now()); });
    return () => { clearInterval(interval); foreground.remove(); };
  }, []));
  return now;
}

export function elapsed(start: string, end: string | number) {
  const minutes = elapsedMinutes(start, end);
  return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm';
}

export function localTime(value: string, timeZone?: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short', timeZone }).format(new Date(value));
}
