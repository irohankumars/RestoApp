import { useLocalSearchParams, usePathname, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { consolidateOrders, outstanding, restaurantDay, totals, type Quantities, type Session } from '../../lib/operations';
import { availableTable } from '../../services/floor.service';
import { orderStatus, tableSessionService } from '../../services/operations.service';
import { commit, useLocalData } from '../management/data';
import { Chips, Editor, Input, LoadState, Sheet, Toggle } from '../management/ui';
import { elapsed, localTime, orderRoute, useServiceClock } from './navigation';
import { OrderComposer } from './OrderComposer';
import { Progress, Status, titleCase } from './OperationStatus';

function VisitEditor({ seats, session, close }: { seats: number; session: Session; close: () => void }) {
  const [guests, setGuests] = useState(String(session?.guests ?? 1));
  const [notes, setNotes] = useState(session?.notes ?? '');
  const [confirmed, setConfirmed] = useState(false);
  const count = /^\d+$/.test(guests.trim()) ? Number(guests) : NaN;
  return <Editor title="Edit visit" submitLabel="Save visit" close={close}
    save={() => commit(() => {
      const input = { guests: count, notes, confirmOverCapacity: confirmed };
      if (!Number.isInteger(count) || count < 1 || count > 1000 || (count > seats && !confirmed)) throw new Error('Enter a valid guest count and confirm if it exceeds capacity.');
      return tableSessionService.update(session.id, input);
    }, close)}>
    <Input label="Guest count" value={guests} onChangeText={(value) => { setGuests(value); setConfirmed(false); }} keyboardType="number-pad" maxLength={4} />
    {count > seats && <>
      <Copy kind="attention">{'This table seats ' + seats + ' guests.'}</Copy>
      <Toggle label="Confirm guest count over capacity" value={confirmed} onChange={setConfirmed} />
    </>}
    <Input label="Visit notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={500} />
  </Editor>;
}

function CloseEditor({ session, orders, q, close, cancel, now }: {
  session: Session; orders: number; q: Quantities; close: () => void; cancel: boolean; now: number;
}) {
  const [reason, setReason] = useState('');
  return <Editor title={cancel ? 'Cancel service?' : 'Close service?'} close={close}
    submitLabel={cancel ? 'Confirm cancellation' : 'Confirm closure'}
    save={() => commit(() => tableSessionService.close(session.id, cancel ? reason : undefined), close)}>
    <Copy>{session.guests + ' guests · ' + elapsed(session.started_at, now) + ' · ' + orders + ' orders'}</Copy>
    <Copy>{q.ordered + ' ordered · ' + q.served + ' served · ' + q.cancelled + ' cancelled · ' + outstanding(q) + ' outstanding'}</Copy>
    {outstanding(q) > 0 && <Copy kind="attention">Settle the outstanding items before closing this session.</Copy>}
    {cancel ? <Input label="Cancellation reason" value={reason} onChangeText={setReason} maxLength={300} />
      : <Copy kind="muted">Closing ends the visit and releases the table.</Copy>}
  </Editor>;
}

export function TableServiceScreen() {
  const { table, visit, summary } = useLocalSearchParams<{ table?: string; visit?: string; summary?: string }>();
  return <TableService key={(table ?? '') + ':' + (visit ?? '')} table={table ?? ''} chosenVisit={visit} showSummary={summary === 'yes'} />;
}

function TableService({ table, chosenVisit, showSummary }: { table: string; chosenVisit?: string; showSummary: boolean }) {
  const router = useRouter();
  const auth = useAuth();
  const role = auth.workspace?.data?.membership?.role ?? 'owner';
  const [historyLimit, setHistoryLimit] = useState(30);
  const [history, setHistory] = useState<string | undefined>(chosenVisit);
  const [dialog, setDialog] = useState<'start' | 'edit' | 'order' | 'close' | 'cancel' | 'summary' | 'transfer' | undefined>(showSummary ? 'summary' : undefined);
  const load = useCallback(() => tableSessionService.details(table, history), [table, history]);
  const { data, error, reload } = useLocalData(load);
  const now = useServiceClock();
  const isFloorModal = usePathname() === '/floor-table-details';
  const back = () => isFloorModal && router.canGoBack() ? router.back() : router.navigate(role === 'owner' ? '/floor-plan' : '/server');
  if (!data) return <Screen tabbed>
    <LoadState error={error} retry={reload} />
    <Button title="Back to tables" variant="quiet" onPress={back} />
  </Screen>;

  const visit = history ? data.sessions.find((entry) => entry.id === history) : data.sessions.find((entry) => entry.status === 'active');

  const zone = auth.workspace?.data?.membership?.restaurant.timezone ?? 'UTC';
  if (role === 'server' && visit?.ended_at && restaurantDay(visit.ended_at, zone) !== restaurantDay(now, zone)) {
    return <Screen tabbed><Heading title="Visit outside today’s activity" /><Button title="Back to tables" onPress={back} /></Screen>;
  }
  const orders = data.orders.filter((order) => order.session_id === visit?.id);
  const q = totals(orders.flatMap((order) => order.items));
  const available = availableTable(data.table);
  const live = visit?.status === 'active';
  const closeDialog = () => setDialog(undefined);

  return <Screen tabbed>
    <Heading title={data.table.name} description={data.table.section_name + ' · ' + data.table.seats + ' seats · ' + (visit?.server_name ?? (data.occupied ? 'Occupied' : 'Available for service'))} />
    {data.table.id !== table ? <LoadState error={error} retry={reload} /> : <>
      {!!error && <Copy kind="error">{error}</Copy>}
      {visit ? <Panel>
        <Status label={live ? q.ready || !available || !visit.server_id ? 'Attention required' : 'Occupied' : titleCase(visit.status)} />
        <Copy>{visit.guests + ' guests · ' + elapsed(visit.started_at, visit.ended_at ?? now) + ' · ' + orders.length + ' orders'}</Copy>
        <Copy kind="muted">{'Started ' + localTime(visit.started_at, zone)}</Copy>
        {!!visit.notes && <Copy>{visit.notes}</Copy>}
        <Copy kind="muted">{q.pending + ' pending · ' + q.preparing + ' preparing · ' + q.ready + ' ready'}</Copy>
        <Progress quantities={q} />
      </Panel> : <Status label={data.occupied ? 'Occupied' : available ? 'Available' : 'Inactive'} />}
      {!visit && !data.occupied && !history && available && role === 'server' && <Button title="Take order" onPress={() => setDialog('start')} />}
      {live && <>
        <Button title={data.draft ? "Resume initial draft" : "Add order"} disabled={!available} onPress={() => setDialog('order')} />
        <Button title="Edit guest count and notes" variant="secondary" onPress={() => setDialog('edit')} />
      </>}
      {visit && <Button title="Consolidated order summary" variant="secondary" onPress={() => setDialog('summary')} />}
      {live && role === 'owner' && <Button title="Transfer responsibility" variant="secondary" onPress={() => setDialog('transfer')} />}
      {!!orders.length && <Copy kind="heading">Visit orders</Copy>}
      {orders.map((order) => <Panel key={order.id}>
        <Copy kind="label">{'Order #' + order.reference + ' · ' + order.actor_name}</Copy>
        <Status label={titleCase(orderStatus(order))} />
        <Copy kind="muted">{order.items.map((item) => item.ordered + ' × ' + item.name).join(', ')}</Copy>
        <Progress quantities={totals(order.items)} />
        <Button title="View order" variant="secondary" onPress={() => router.navigate(orderRoute(role, order.id))} />
      </Panel>)}
      {live && !data.draft && <>
        <Button title="Close service" variant="secondary" onPress={() => setDialog('close')} />
        {!q.served && <Button title="Cancel service" variant="danger" onPress={() => setDialog('cancel')} />}
      </>}
      {history && <Button title="Return to current service" variant="secondary" onPress={() => setHistory(undefined)} />}
      <Copy kind="heading">Session history</Copy>
      {!data.sessions.some((entry) => entry.status !== 'active') && <Copy kind="muted">No previous visits.</Copy>}
      {data.sessions.filter((entry) => entry.status !== 'active').slice(0, historyLimit).map((entry) => <Button
        key={entry.id} title={titleCase(entry.status) + ' · ' + localTime(entry.started_at)} variant="secondary" onPress={() => setHistory(entry.id)} />)}
      {data.sessions.filter((entry) => entry.status !== 'active').length > historyLimit &&
        <Button title="Show earlier visits" variant="secondary" onPress={() => setHistoryLimit((current) => current + 30)} />}
      {role === 'owner' && <Button title="Edit table configuration" variant="secondary"
        onPress={() => router.navigate({ pathname: '/floor-plan', params: { edit: data.table.id } })} />}
      {dialog === 'start' && auth.session && <OrderComposer session='' initial={{ table, seats: data.table.seats }} actor={auth.session.userId} close={closeDialog} />}
      {dialog === 'edit' && visit && <VisitEditor seats={data.table.seats} session={visit} close={closeDialog} />}
      {dialog === 'order' && visit && auth.session && <OrderComposer session={visit.id} initial={data.draft ? { table, draft: data.draft } : undefined} actor={auth.session.userId} close={closeDialog} />}
      {dialog === 'transfer' && visit && <TransferVisit session={visit} close={closeDialog} />}
      {dialog === 'summary' && visit && <Sheet title="Consolidated order summary" close={closeDialog}>
        <Copy>{visit.table_name + ' · ' + (visit.server_name ?? 'No responsible waiter') + ' · ' + visit.guests + ' guests'}</Copy>
        <Copy kind="muted">{'Started ' + localTime(visit.started_at)}</Copy>
        {!orders.length && <Copy kind="muted">No submitted items.</Copy>}
        {consolidateOrders(orders).map((row) => <Panel key={row.id}>
          <Copy kind="heading">{row.name}</Copy>
          <Copy>{row.valid + ' valid · ' + row.served + ' served · ' + row.remaining + ' remaining'}</Copy>
          {!!row.cancelled && <Copy kind="muted">{row.cancelled + ' cancelled'}</Copy>}
        </Panel>)}
      </Sheet>}
      {(dialog === 'close' || dialog === 'cancel') && visit && <CloseEditor
        session={visit} orders={orders.length} q={q} cancel={dialog === 'cancel'} now={now} close={closeDialog} />}
    </>}
    <Button title="Back to tables" variant="quiet" onPress={back} />
  </Screen>;
}

function TransferVisit({ session, close }: { session: Session; close: () => void }) {
  const { data, error } = useLocalData(tableSessionService.responsibleWaiters);
  const [waiter, setWaiter] = useState('');
  return <Editor title="Transfer responsibility" close={close} submitLabel="Transfer visit" save={() => {
    if (!waiter) throw new Error('Select an active waiter.');
    return commit(() => tableSessionService.transfer(session.id, waiter), close);
  }}>
    <Copy kind="muted">The visit, timer, and order history stay with the table.</Copy>
    {!!error && <Copy kind="error">{error}</Copy>}
    <Chips label="New responsible waiter" value={waiter} onChange={setWaiter}
      choices={(data ?? []).filter((person) => person.user_id !== session.server_id)
        .map((person) => ({ value: person.user_id, label: person.full_name }))} />
  </Editor>;
}
