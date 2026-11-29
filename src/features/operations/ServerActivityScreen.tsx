import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { restaurantDay } from '../../lib/operations';
import { waiterDailyActivity } from '../../services/operations.service';
import { useLocalData } from '../management/data';
import { LoadState } from '../management/ui';
import { elapsed, localTime, useServiceClock } from './navigation';

export function ServerActivityScreen() {
  const { data, error, reload } = useLocalData(waiterDailyActivity);
  const now = useServiceClock();
  const router = useRouter();
  useEffect(() => {
    const refresh = setInterval(reload, 30_000);
    return () => clearInterval(refresh);
  }, [reload]);
  const zone = data?.timezone ?? 'UTC';
  const day = data?.day;
  const today = restaurantDay(now, zone);
  useEffect(() => { if (day && day !== today) reload(); }, [day, reload, today]);
  if (!data) return <Screen tabbed><LoadState error={error} retry={reload} /></Screen>;
  const counters = data.day === today ? data.quantities : { ordered: 0, served: 0 };
  const sessions = data.sessions.filter((session) => session.status === 'active'
    || (!!session.ended_at && restaurantDay(session.ended_at, data.timezone) === today));
  const completed = sessions.filter((session) => session.status === 'completed');
  const active = sessions.filter((session) => session.status === 'active');
  return <Screen tabbed>
    <Heading title="Daily activity" description={data.timezone} />
    {!!error && <Copy kind="error">{error}</Copy>}
    <Panel>
      <Copy>{new Set(completed.map((session) => session.table_id)).size + ' tables completed today'}</Copy>
      <Copy>{active.length + ' active · ' + completed.length + ' completed · ' + (data.day === today ? data.orderCount : 0) + ' orders today'}</Copy>
      <Copy kind="muted">{counters.ordered + ' portions ordered · ' + counters.served + ' served'}</Copy>
    </Panel>
    {!sessions.length && <Copy kind="muted">No visits to show.</Copy>}
    {sessions.map((session) => <Panel key={session.id}>
      <Copy kind="heading">{session.table_name}</Copy>
      <Copy>{session.status + ' · ' + elapsed(session.started_at, session.ended_at ?? now)}</Copy>
      <Copy kind="muted">{localTime(session.started_at, data.timezone) + (session.ended_at ? ' to ' + localTime(session.ended_at, data.timezone) : '')}</Copy>
      <Button title={session.status === 'active' ? 'Open active visit' : 'Review order summary'} variant="secondary"
        onPress={() => router.navigate({ pathname: '/server-service', params: { table: session.table_id, visit: session.id, summary: session.status === 'active' ? 'no' : 'yes' } })} />
    </Panel>)}
  </Screen>;
}
