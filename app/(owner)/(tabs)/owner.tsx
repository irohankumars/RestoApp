import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../../src/components/ui';
import { useLocalData } from '../../../src/features/management/data';
import { LoadState } from '../../../src/features/management/ui';
import { serviceRoute } from '../../../src/features/operations/navigation';
import { useAuth } from '../../../src/lib/auth';
import { remoteAuth, requireRemoteSession } from '../../../src/lib/remote-session';

export default function OwnerOverview() {
  const workspace = useAuth().workspace?.data;
  const restaurant = workspace?.membership?.restaurant;
  const id = restaurant?.id;
  const router = useRouter();
  const load = useCallback(async () => {
    if (!id) throw new Error('No active restaurant workspace.');
    return remoteAuth().ownerPulse(await requireRemoteSession(), id);
  }, [id]);
  const { data, error, reload } = useLocalData(load);
  const firstName = workspace?.profile.full_name.trim().split(/\s+/)[0];
  return <Screen tabbed>
    <Heading title={firstName ? 'Welcome, ' + firstName : 'Your workspace'} description={restaurant?.name} />
    {!data ? <LoadState error={error} retry={reload} /> : <>
      {!!error && <Panel><Copy kind="error">{error}</Copy><Button title="Retry Overview" onPress={reload} /></Panel>}
      <Pulse data={data} open={(table) => router.navigate(serviceRoute('owner', table))} />
      <Button title="View service orders" variant="secondary" onPress={() => router.navigate('/orders')} />
      <Button title="View reports" variant="secondary" onPress={() => router.navigate('/reports')} />
      <Copy kind="heading">Quick actions</Copy>
      <Button title="Add table" variant="secondary" onPress={() => router.navigate({ pathname: '/floor-plan', params: { add: 'table' } })} />
      <Button title="Add employee" variant="secondary" onPress={() => router.navigate({ pathname: '/employees', params: { add: 'employee' } })} />
      <Button title="Add food item" variant="secondary" onPress={() => router.navigate({ pathname: '/menu', params: { add: 'food', view: '' } })} />
      <Button title="Manage availability" variant="secondary" onPress={() => router.navigate({ pathname: '/menu', params: { add: '', view: 'availability' } })} />
    </>}
  </Screen>;
}

type Snapshot = Awaited<ReturnType<ReturnType<typeof remoteAuth>['ownerPulse']>>;

function Pulse({ data, open }: { data: Snapshot; open: (table: string) => void }) {
  const active = data.tables.filter((table) => table.session);
  const totals = data.items.reduce((sum, item) => ({
    pending: sum.pending + item.pending, preparing: sum.preparing + item.preparing,
    ready: sum.ready + item.ready, served: sum.served + item.served,
  }), { pending: 0, preparing: 0, ready: 0, served: 0 });
  const occupancy = data.tables.length ? Math.round(100 * active.length / data.tables.length) : 0;
  return <>
    <Panel>
      <Copy kind="heading">Restaurant Pulse</Copy>
      <Copy>{occupancy}% occupancy</Copy>
      <Copy>{data.tables.length} operational tables · {data.tables.length - active.length} available · {active.length} occupied</Copy>
      <Copy>{active.length} active sessions · {active.reduce((sum, table) => sum + (table.session?.guests ?? 0), 0)} guests · {data.staff} waiters</Copy>
      <Copy>{totals.pending} pending · {totals.preparing} preparing · {totals.ready} ready · {totals.served} served</Copy>
      {!data.tables.length && <Copy kind="muted">There are no active operational tables yet.</Copy>}
      {active.filter((table) => data.items.some((item) => item.session === table.session?.id && item.ready > 0))
        .map((table) => <Button key={table.id} title={table.name + ' · Ready to serve'} variant="secondary" onPress={() => open(table.id)} />)}
    </Panel>
    <Panel>
      <Copy kind="heading">Today</Copy>
      <Copy>{data.today.completed} completed sessions · {data.today.guests} guests served</Copy>
      {data.today.averageMinutes !== null && <Copy>Average service · {data.today.averageMinutes} min</Copy>}
      {data.popular.map((dish) => <Copy key={dish.name}>{dish.name} × {dish.quantity}</Copy>)}
      {data.hours.map((hour) => <Copy key={hour.hour}>{String(hour.hour).padStart(2, '0')}:00 · {hour.orders} orders</Copy>)}
      {!data.hours.length && <Copy kind="muted">No orders today.</Copy>}
    </Panel>
    <Panel>
      <Copy kind="heading">Restaurant at a glance</Copy>
      <Copy>{data.sections} active sections · {data.employees} active waiters · {data.menu} available menu items</Copy>
    </Panel>
  </>;
}
