import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { HistoryView } from './HistoryView';
import { readDrafts } from '../../services/remote-history.service';
import { callWorkspace } from '../../services/remote-floor.service';
import { useAuth } from '../../lib/auth';
import { remoteAuth, requireRemoteSession } from '../../lib/remote-session';
import { offerRequest, type Offer } from '../offers/service';
import { useAction } from '../forms';
import { commit, useLocalData } from '../management/data';
import { Chips, confirmAction, Input, LoadState } from '../management/ui';

type Session = { id: string; waiter: string; guests: number; started: string; editable: boolean; can_close?: boolean };
type Table = { id: string; name: string; seats: number; session: Session | null };
type Line = { id: string; quantity: number; notes: string };
type State = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';
type Item = Record<State, number> & { id: string; order_id: string; menu_item_id: string; session: string; name: string; price_paise: number; notes: string };
type Snapshot = {
  tables: Table[];
  menu: { id: string; name: string; category: string; price: number }[];
  items: Item[];
};

const transitions = [['pending','preparing'], ['preparing','ready'], ['ready','served']] as const;
const money = (paise: number) => new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR' }).format(paise / 100);

export function RemoteServiceScreen() {
  const membership = useAuth().workspace?.data?.membership;
  const restaurant = membership?.restaurant.id;
  const params = useLocalSearchParams<{ table?: string; tableId?: string; order?: string; visit?: string; summary?: string }>();
  const [selected, select] = useState('');
  const [guests, setGuests] = useState('1');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const action = useAction();
  const [submission, setSubmission] = useState<{ t: string; request: string; guests: number | null; lines: Line[] }>();
  const call = useCallback(async (name: Parameters<ReturnType<typeof remoteAuth>['serviceRpc']>[1], values: object = {}) => {
    if (!restaurant) throw new Error('No active restaurant.');
    return remoteAuth().serviceRpc(await requireRemoteSession(), name, { r: restaurant, ...values });
  }, [restaurant]);
  const load = useCallback(async () => {
    if (!restaurant) throw new Error('No active restaurant.');
    const floor = await remoteAuth().workspaceRpc(await requireRemoteSession(), 'floor_workspace', { r: restaurant }) as {
      published: { document: { tables: Record<string, string> } } | null;
      live: Snapshot;
    };
    const published = new Set(Object.values(floor.published?.document.tables ?? {}));
    return { ...floor.live, tables: floor.live.tables.filter((table) => table.session || published.has(table.id)) };
  }, [restaurant]);
  const { data, error, reload } = useLocalData(load);
  const drafts = useLocalData(readDrafts);
  const loadOffers = useCallback(async () => restaurant ? offerRequest(restaurant, 'active') : [], [restaurant]);
  const offers = useLocalData(loadOffers, 30_000);
  const [showOffers, setShowOffers] = useState(false);
  if (params.visit && params.summary === 'yes') return <HistoryView visit={params.visit} />;
  if (!data) return <Screen><LoadState error={error} retry={reload} /></Screen>;
  const orderSession = params.order ? data.items.find((item) => item.order_id === params.order)?.session : undefined;
  const table = data.tables.find((entry) => entry.id === (selected || params.tableId || params.table)
    || (!!orderSession && !selected && entry.session?.id === orderSession));
  if (params.order && !orderSession && !selected) return <HistoryView order={params.order} />;
  const items = data.items.filter((item) => item.session === table?.session?.id);
  const outstanding = items.reduce((total, item) => total + item.pending + item.preparing + item.ready, 0);
  const bill = new Map<string, { name: string; price: number; count: number }>();
  for (const item of items) {
    const key = JSON.stringify([item.menu_item_id, item.name, item.price_paise]);
    const entry = bill.get(key) ?? { name: item.name, price: item.price_paise, count: 0 };
    entry.count += item.pending + item.preparing + item.ready + item.served;
    bill.set(key, entry);
  }
  const categories = [...new Set(data.menu.map((item) => item.category))];
  const canOrder = table && (table.session ? table.session.editable : membership?.role === 'server');
  const change = (item: Item, source: State, destination: State) => void action.run(async () => {
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > item[source]) throw new Error('Enter a valid quantity for this status.');
    await commit(() => call('change_service_quantity', { item: item.id, request: randomUUID(), source, destination, qty, reason: reason.trim() || null }));
    setReason('');
  });
  return <Screen tabbed>
    <Heading title="Table service" />
    {!!drafts.error && <Copy kind="error">{drafts.error}</Copy>}
    {drafts.data?.map((draft) => <Panel key={draft.id}>
      <Copy kind="heading">{draft.table} · Unsubmitted draft</Copy>
      {draft.items.map((item, index) => <Copy key={index}>{item.name} × {item.quantity}</Copy>)}
      <Button title="Submit draft" disabled={action.busy} onPress={() => void action.run(() =>
        commit(() => callWorkspace('resolve_service_draft', { draft: draft.id, submit: true })))} />
      <Button title="Cancel draft" variant="danger" disabled={action.busy} onPress={() =>
        confirmAction('Cancel draft?', 'The draft will remain in service history.', 'Cancel draft', () =>
          void action.run(() => commit(() => callWorkspace('resolve_service_draft', { draft: draft.id, submit: false }))))} />
    </Panel>)}
    <Button title="Refresh tables" variant="quiet" onPress={reload} />
    {!!(error || action.error) && <Copy kind="error">{action.error || error}</Copy>}
    {!data.tables.length && <Copy kind="muted">No operational tables are available.</Copy>}
    <Chips label="Tables" value={table?.id ?? ''} choices={data.tables.map((entry) => ({
      value: entry.id, label: entry.name + (entry.session ? ' · Occupied' : ' · Available'),
    }))} onChange={(id) => {
      if (action.busy || submission) return;
      select(id); setLines([]); setGuests('1');
    }} />
    {table && <Panel>
      <Copy kind="heading">{table.name}</Copy>
      <Copy>{table.session ? table.session.waiter + ' · ' + table.session.guests + ' guests · Started ' + new Date(table.session.started).toLocaleTimeString() : table.seats + ' seats'}</Copy>
      {table.session && <Copy>{outstanding} outstanding</Copy>}
    </Panel>}
    {params.order && !table && <Copy kind="muted">This order is outside your active service view.</Copy>}
    {canOrder && (!!offers.data?.length || !!offers.error) && <Panel>
      <Button title={showOffers ? 'Hide special offers' : 'Special offers'} variant="secondary" onPress={() => setShowOffers(!showOffers)} />
      {showOffers && !!offers.error && <LoadState error={offers.error} retry={offers.reload} />}
      {showOffers && offers.data?.map((offer) => <ViewOffer key={offer.id} offer={offer} />)}
    </Panel>}
    {((canOrder && table) || submission) && <Panel>
      {table && !table.session && <Input label="Guest count" value={guests} onChangeText={setGuests} keyboardType="number-pad" editable={!submission && !action.busy} />}
      <Input label="Search menu" value={search} onChangeText={setSearch} />
      <Chips label="Category" value={category} onChange={setCategory} choices={[
        { value:'', label:'All' }, ...categories.map((name) => ({ value:name, label:name })),
      ]} />
      {data.menu.filter((item) => (!category || item.category === category) &&
        item.name.toLowerCase().includes(search.trim().toLowerCase())).map((item) =>
        <Button key={item.id} title={item.name + ' · ' + money(item.price)} variant="secondary"
          disabled={action.busy || !!submission} onPress={() => setLines((current) => current.some((line) => line.id === item.id)
            ? current.map((line) => line.id === item.id ? { ...line, quantity: Math.min(999, line.quantity + 1) } : line)
            : [...current, { id:item.id, quantity:1, notes:'' }])} />)}
      {lines.map((line) => <Panel key={line.id}>
        <Copy>{data.menu.find((item) => item.id === line.id)?.name ?? 'Unavailable item'}</Copy>
        <Input label="Quantity" keyboardType="number-pad" value={String(line.quantity)} editable={!action.busy && !submission}
          onChangeText={(value) => setLines((current) => current.map((entry) => entry.id === line.id ? { ...entry, quantity:Number(value) } : entry))} />
        <Input label="Preparation notes" value={line.notes} maxLength={500} editable={!action.busy && !submission}
          onChangeText={(notes) => setLines((current) => current.map((entry) => entry.id === line.id ? { ...entry, notes } : entry))} />
        <Button title="Remove from order" variant="quiet" disabled={action.busy || !!submission}
          onPress={() => setLines((current) => current.filter((entry) => entry.id !== line.id))} />
      </Panel>)}
      <Button title={submission ? 'Check order submission' : 'Submit order'} loading={action.busy} disabled={!submission && !lines.length} onPress={() => void action.run(async () => {
        let payload = submission;
        if (!payload) {
          if (!table || !canOrder) throw new Error('Select an available table.');
          if (lines.some((line) => !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 999)) throw new Error('Enter a quantity between 1 and 999.');
          const count = Number(guests);
          if (!table.session && (!Number.isInteger(count) || count < 1 || count > table.seats)) throw new Error('Enter a guest count within table capacity.');
          payload = { t: table.id, request: randomUUID(), guests: table.session ? null : count, lines };
          setSubmission(payload);
        }
        try {
          await commit(() => call('submit_service_order', payload));
          setLines([]);
          setSubmission(undefined);
        } catch (cause) {
          if (cause instanceof Error && 'status' in cause && Number(cause.status) >= 400
            && Number(cause.status) < 500 && Number(cause.status) !== 408) setSubmission(undefined);
          throw cause;
        }
      }, 'mutation')} />
    </Panel>}
    {!!items.length && <Panel>
      <Copy kind="heading">Order quantities</Copy>
      <Input label="Quantity to move" keyboardType="number-pad" value={quantity} onChangeText={setQuantity} />
      <Input label="Cancellation reason (optional)" value={reason} onChangeText={setReason} maxLength={500} />
      {items.map((item) => <Panel key={item.id}>
        <Copy kind="label">{item.name}</Copy>
        {!!item.notes && <Copy>{item.notes}</Copy>}
        <Copy>{item.pending} pending · {item.preparing} preparing · {item.ready} ready · {item.served} served · {item.cancelled} cancelled</Copy>
        {table?.session?.editable && transitions.map(([from,to]) => item[from] > 0 && <Panel key={from}>
          <Button title={'Move ' + from + ' to ' + to} variant="secondary" disabled={action.busy} onPress={() => change(item,from,to)} />
          <Button title={'Cancel ' + from} variant="quiet" disabled={action.busy} onPress={() => change(item,from,'cancelled')} />
        </Panel>)}
      </Panel>)}
      <Copy kind="heading">Billing reference</Copy>
      {[...bill.entries()].filter(([, entry]) => entry.count > 0).map(([key, entry]) =>
        <Copy key={key}>{entry.name} × {entry.count} · {money(entry.price)} each · {money(entry.count * entry.price)}</Copy>)}
      <Copy>{'Reference total ' + money([...bill.values()].reduce((total, entry) => total + entry.count * entry.price, 0))}</Copy>
    </Panel>}
    {table?.session && (table.session.can_close ?? table.session.editable) && <Button title="Close session" disabled={action.busy} variant="danger" onPress={() => {
      confirmAction(outstanding ? 'Outstanding items' : 'Close this table session?',
        outstanding ? 'Resolve all outstanding items before closing.' : 'The table will become available for the next guests.',
        outstanding ? 'Review items' : 'Close session', () => {
          if (!outstanding) void action.run(() => commit(() => call('close_service_session', { session_id:table.session?.id })));
        });
    }} />}
  </Screen>;
}

function ViewOffer({ offer }: { offer: Offer }) {
  return <Panel>
    <Copy kind="heading">{offer.data.title}</Copy>
    <Copy>{offer.data.description}</Copy>
    {!!offer.data.percentage && <Copy>{offer.data.percentage}% off</Copy>}
    {!!offer.data.amount && <Copy>{offer.data.type === 'combo' ? 'Combo price' : 'Discount'} · {money(Number(offer.data.amount) * 100)}</Copy>}
    {!!offer.data.minimum && <Copy>Minimum order · {money(Number(offer.data.minimum) * 100)}</Copy>}
    {offer.items.map((item) => <Copy key={item.id + item.role}>
      {{ purchase: 'Buy', reward: 'Complimentary', component: 'Includes', eligible: 'Eligible' }[item.role]} · {item.quantity} × {item.name}
    </Copy>)}
    {!!offer.data.conditions && <Copy>{offer.data.conditions}</Copy>}
  </Panel>;
}
