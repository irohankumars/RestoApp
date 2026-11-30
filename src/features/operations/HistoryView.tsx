import { useCallback, useEffect } from 'react';

import { Copy, Heading, Panel, Screen } from '../../components/ui';
import { readHistory } from '../../services/remote-history.service';
import { useLocalData } from '../management/data';
import { LoadState } from '../management/ui';
import { elapsed, localTime } from './navigation';

const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export function HistoryView({ order, visit }: { order?: string; visit?: string }) {
  const load = useCallback(() => readHistory({ order_key: order, visit_key: visit }), [order, visit]);
  const { data, error, reload } = useLocalData(load);
  useEffect(() => {
    if (order || visit) return;
    const timer = setInterval(reload, 30_000);
    return () => clearInterval(timer);
  }, [order, visit, reload]);
  return <Screen tabbed>
    <Heading title={order || visit ? 'Completed service' : 'Daily activity'} description={data?.timezone} />
    {!data ? <LoadState error={error} retry={reload} /> : <>
      {!!error && <Copy kind="error">{error}</Copy>}
      {!order && !visit && <Copy>{data.sessions.length} completed visits · {data.sessions.reduce((total, entry) => total + entry.guests, 0)} guests</Copy>}
      {!data.sessions.length && <Copy kind="muted">No completed service to show.</Copy>}
      {data.sessions.map((entry) => <Panel key={entry.id}>
        <Copy kind="heading">{entry.table}</Copy>
        <Copy>{entry.guests} guests · {elapsed(entry.started, entry.ended)} · {entry.waiter ?? 'Unassigned'}</Copy>
        <Copy kind="muted">{localTime(entry.started, data.timezone)} to {localTime(entry.ended, data.timezone)}</Copy>
        {entry.orders.flatMap((record) => record.items).map((item) => <Copy key={item.id}>
          {item.name} · {item.served} served · {item.cancelled} cancelled · {price.format(item.price / 100)} each
        </Copy>)}
      </Panel>)}
    </>}
  </Screen>;
}
