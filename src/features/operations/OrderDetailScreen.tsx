import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { itemStatus, outstanding, restaurantDay, totals, type OrderItem } from '../../lib/operations';
import { orderService, orderStatus } from '../../services/operations.service';
import { commit, useLocalData } from '../management/data';
import { Editor, Input, LoadState } from '../management/ui';
import { elapsed, localTime, serviceRoute, useServiceClock } from './navigation';
import { OrderComposer } from './OrderComposer';
import { Progress, Status, titleCase } from './OperationStatus';
import { ItemHistory, QuantityEditor } from './QuantityEditor';

function OrderCancel({ id, close }: { id: string; close: () => void }) {
  const [reason, setReason] = useState('');
  return <Editor title="Cancel order?" save={() => commit(() => orderService.cancel(id, reason), close)}
    close={close} submitLabel="Confirm cancellation">
    <Copy kind="attention">All outstanding portions will be cancelled. The order and its history are kept.</Copy>
    <Input label="Cancellation reason" value={reason} onChangeText={setReason} maxLength={300} />
  </Editor>;
}

export function OrderDetailScreen() {
  const { order } = useLocalSearchParams<{ order?: string }>();
  return <OrderDetail key={order} order={order ?? ''} />;
}

function OrderDetail({ order }: { order: string }) {
  const { workspace, session } = useAuth();
  const role = workspace?.data?.membership?.role ?? 'owner';
  const router = useRouter();
  const load = useCallback(() => orderService.details(order), [order]);
  const { data, error, reload } = useLocalData(load);
  const [dialog, setDialog] = useState<'add' | 'cancel'>();
  const [itemDialog, setItemDialog] = useState<{ item: OrderItem; history: boolean }>();
  const now = useServiceClock();
  const back = () => router.navigate(role === 'owner' ? '/orders' : '/server-orders');
  if (!data) return <Screen tabbed>
    <LoadState error={error} retry={reload} />
    <Button title="Back to orders" variant="quiet" onPress={back} />
  </Screen>;

  const timezone = workspace?.data?.membership?.restaurant.timezone ?? 'UTC';
  if (role === 'server' && data.session.ended_at && restaurantDay(data.session.ended_at, timezone) !== restaurantDay(now, timezone)) {
    return <Screen tabbed><Heading title="Order outside today’s activity" /><Button title="Back to orders" onPress={back} /></Screen>;
  }
  const editable = data.session.status === 'active' && !data.cancelled_at;
  return <Screen tabbed>
    <Heading title={'Order #' + data.reference} description={data.session.table_name + ' · ' + data.actor_name + ' · ' + localTime(data.created_at)} />
    <Status label={titleCase(orderStatus(data))} />
    <Copy kind="muted">{elapsed(data.created_at, data.cancelled_at ?? data.session.ended_at ?? now)}</Copy>
    <Progress quantities={totals(data.items)} />
    {!!error && <Copy kind="error">{error}</Copy>}
    {!!data.notes && <Copy>{data.notes}</Copy>}
    {!!data.cancellation_reason && <Copy kind="muted">{'Cancellation reason: ' + data.cancellation_reason}</Copy>}
    {editable && <Button title="Add food items" onPress={() => setDialog('add')} />}
    {data.items.map((item) => <Panel key={item.id}>
      <Copy kind="heading">{item.ordered + ' × ' + item.name}</Copy>
      <Status label={titleCase(itemStatus(item))} />
      {!!item.instructions && <Copy>{item.instructions}</Copy>}
      <Copy kind="muted">{item.pending + ' pending · ' + item.preparing + ' preparing · ' + item.ready + ' ready'}</Copy>
      <Progress quantities={item} />
      {editable && (outstanding(item) > 0 || item.ordered < 999) &&
        <Button title={item.ready ? 'Serve or update quantity' : 'Update quantity'} variant="secondary"
          onPress={() => setItemDialog({ item, history: false })} />}
      <Button title="Item history" variant="quiet" onPress={() => setItemDialog({ item, history: true })} />
    </Panel>)}
    {editable && !data.items.some((item) => item.served) && <Button title="Cancel order" variant="danger" onPress={() => setDialog('cancel')} />}
    <Button title="View table" variant="secondary" onPress={() => router.navigate(serviceRoute(role, data.session.table_id))} />
    <Button title="Back to orders" variant="quiet" onPress={back} />
    {dialog === 'add' && session && <OrderComposer session={data.session_id} order={data.id} actor={session.userId} close={() => setDialog(undefined)} />}
    {dialog === 'cancel' && <OrderCancel id={data.id} close={() => setDialog(undefined)} />}
    {itemDialog && (itemDialog.history
      ? <ItemHistory item={itemDialog.item} close={() => setItemDialog(undefined)} />
      : <QuantityEditor item={itemDialog.item} close={() => setItemDialog(undefined)} />)}
  </Screen>;
}
