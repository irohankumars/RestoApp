import { useRouter } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import { useState } from 'react';

import { EmptyState } from '../../components/EmptyState';
import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { outstanding, restaurantDay, totals } from '../../lib/operations';
import { orderService, orderStatus } from '../../services/operations.service';
import { useLocalData } from '../management/data';
import { Chips, Input, LoadState } from '../management/ui';
import { elapsed, localTime, orderRoute, useServiceClock } from './navigation';
import { Progress, Status, titleCase } from './OperationStatus';

const filters = [
  { value: 'active', label: 'All active orders' }, { value: 'pending', label: 'Pending' },
  { value: 'preparing', label: 'Preparing' }, { value: 'ready', label: 'Ready' },
  { value: 'partially served', label: 'Partially served' }, { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' }, { value: 'all', label: 'All orders' },
];

export function OrdersScreen() {
  const { data, error, reload } = useLocalData(orderService.list);
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(50);
  const router = useRouter();
  const membership = useAuth().workspace?.data?.membership;
  const role = membership?.role ?? 'owner';
  const now = useServiceClock();
  if (!data) return <Screen tabbed><LoadState error={error} retry={reload} /></Screen>;

  const query = search.trim().toLowerCase();
  const zone = membership?.restaurant.timezone ?? 'UTC';
  const today = restaurantDay(now, zone);
  const list = data.filter((order) => {
    if (role === 'server' && order.session.ended_at && restaurantDay(order.session.ended_at, zone) !== today) return false;
    const q = totals(order.items);
    const status = orderStatus(order);
    const matches = filter === 'all' || (filter === 'active' && order.session.status === 'active' && outstanding(q) > 0)
      || filter === status || (filter === 'pending' && q.pending > 0)
      || (filter === 'preparing' && q.preparing > 0) || (filter === 'ready' && q.ready > 0);
    return matches && [order.session.table_name, order.actor_name, order.session.server_name, '#' + order.reference,
      ...order.items.map((item) => item.name)].some((value) => value?.toLowerCase().includes(query));
  });

  return <Screen tabbed>
    <Heading title="Service orders" description="Track preparation and serving by table and order." />
    {!!error && <Copy kind="error">{error}</Copy>}
    <Input label="Search orders" value={search} onChangeText={setSearch} placeholder="Table, order number, server or item" />
    <Chips label="Order status" choices={filters} value={filter} onChange={setFilter} />
    {!list.length && <EmptyState icon={ClipboardList} title="No matching orders" description="Start a table session or change your filters." />}
    {list.slice(0, limit).map((entry) => {
      const q = totals(entry.items);
      return <Panel key={entry.id}>
        <Copy kind="heading">{entry.session.table_name + ' · #' + entry.reference}</Copy>
        <Status label={titleCase(orderStatus(entry))} />
        <Copy kind="muted">{(entry.session.server_name ?? 'Unassigned') + ' · ' + localTime(entry.created_at)
          + ' · ' + elapsed(entry.created_at, entry.cancelled_at ?? entry.session.ended_at ?? now)}</Copy>
        <Copy>{entry.items.length + ' items · ' + q.ordered + ' portions · ' + q.pending + ' pending · ' + q.preparing + ' preparing · ' + q.ready + ' ready'}</Copy>
        <Progress quantities={q} />
        <Button title="View order" variant="secondary" onPress={() => router.navigate(orderRoute(role, entry.id))} />
      </Panel>;
    })}
    {list.length > limit && <Button title="Show more orders" variant="secondary" onPress={() => setLimit((current) => current + 50)} />}
  </Screen>;
}
