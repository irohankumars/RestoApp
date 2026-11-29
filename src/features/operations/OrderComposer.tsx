import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Copy, Panel } from '../../components/ui';
import { foodStatus, formatPrice } from '../../services/menu.service';
import { initialOrderService, orderService } from '../../services/operations.service';
import { spacing } from '../../theme/theme';
import { useAction } from '../forms';
import { commit, refreshManagement, useLocalData } from '../management/data';
import { Chips, confirmAction, Editor, Input, LoadState, Toggle } from '../management/ui';

import { loadOrderDraft, orderDraftKey, removeOrderDraft, saveOrderDraft, type OrderDraft } from './drafts';

type Initial = { table: string; seats?: number; draft?: OrderDraft };
function useDraft(key: string, initial?: Initial) {
  const isInitial = !!initial;
  const [draft, setDraft] = useState<OrderDraft | undefined>(() => initial
    ? initial.draft ?? { requestId: randomUUID(), lines: [], notes: '' } : undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    if (isInitial) return;
    let active = true;
    const empty = (): OrderDraft => ({ requestId: randomUUID(), lines: [], notes: '' });
    const load = async () => {
      let stored: OrderDraft | undefined;
      try {
        stored = await loadOrderDraft(key);
      } catch {
        if (active) setError('Could not restore the saved draft.');
      }
      if (active) setDraft(stored ?? empty());
    };
    void load();
    return () => { active = false; };
  }, [isInitial, key]);

  function update(next: OrderDraft) {
    setDraft(next);
    if (!isInitial) void saveOrderDraft(key, next).catch(() => setError('This draft could not be saved to the device.'));
  }

  return { draft, error, update, clear: () => removeOrderDraft(key) };
}

export function OrderComposer({ session, order, actor, close, initial }: { session: string; order?: string; actor: string; close: () => void; initial?: Initial }) {
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [review, setReview] = useState(false);
  const action = useAction();
  const [visitId, setVisitId] = useState(session);
  const [guests, setGuests] = useState('1');
  const [overCapacity, setOverCapacity] = useState(false);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const table = initial?.table;
  const load = useCallback(() => table ? initialOrderService.menu(table) : orderService.menu(session), [table, session]);
  const menu = useLocalData(load);
  const state = useDraft(orderDraftKey(actor, session, order), initial);
  const draft = state.draft;
  const data = menu.data;

  function update(next: OrderDraft) {
    state.update(next);
    if (initial && visitId) {
      writes.current = writes.current.catch(() => {}).then(() => initialOrderService.save(visitId, next));
      void writes.current.catch(() => {});
    }
  }

  function save() {
    if (!draft || !draft.lines.length) throw new Error('Select at least one food item.');
    if (!review) { setReview(true); return Promise.resolve(); }
    return commit(async () => {
      await writes.current;
      if (order) await orderService.addItems(order, draft);
      else await orderService.submit(visitId, draft);
      try { if (!initial) await state.clear(); } catch {
        // The persisted request ID makes a replay safe if removing the draft fails.
      }
    }, close);
  }

  function quantity(id: string, delta: number) {
    if (!draft) return;
    const current = draft.lines.find((line) => line.menuItemId === id);
    const next = Math.max(0, Math.min(999, (current?.quantity ?? 0) + delta));
    const lines = current
      ? draft.lines.map((line) => line.menuItemId === id ? { ...line, quantity: next } : line).filter((line) => line.quantity)
      : [...draft.lines, { menuItemId: id, quantity: next, instructions: '' }];
    const updated = { ...draft, lines };
    if (initial && !visitId) {
      if (delta <= 0) return;
      const count = /^\d+$/.test(guests.trim()) ? Number(guests) : NaN;
      const details = { guests: count, notes: '', confirmOverCapacity: overCapacity };
      void action.run(async () => {
        const claimed = await initialOrderService.claim(initial.table, details, updated);
        setVisitId(claimed);
        state.update(updated);
        refreshManagement();
      });
      return;
    }
    update(updated);
  }

  const visible = data?.foods.filter((food) => (!category || food.category_id === category)
    && food.name.toLowerCase().includes(search.trim().toLowerCase())
    && (!availableOnly || foodStatus(food) === 'available')) ?? [];

  return <Editor title={review ? 'Review order' : order ? 'Add items to order' : 'New order'} close={close} save={save} sticky
    submitLabel={review ? 'Submit order' : 'Review selected items'}>
    {!data && <LoadState error={menu.error} retry={menu.reload} />}
    {!!state.error && <Copy kind="error">{state.error}</Copy>}
    {draft && data && <>
      {initial && !visitId && <>
        <Input label="Guest count" value={guests} keyboardType="number-pad" maxLength={4} onChangeText={(next) => { setGuests(next); setOverCapacity(false); }} />
        {Number(guests) > (initial.seats ?? 1000) && <Toggle label="Confirm guest count over capacity" value={overCapacity} onChange={setOverCapacity} />}
        <Copy kind="muted">Adding the first item starts this visit.</Copy>
      </>}
      {review ? <>
        <Button title="Back to menu" variant="quiet" onPress={() => setReview(false)} />
        {draft.lines.map((entry) => <Panel key={entry.menuItemId}>
          <Copy kind="label">{entry.quantity + ' × ' + (data.foods.find((food) => food.id === entry.menuItemId)?.name ?? 'Removed item')}</Copy>
          {!!entry.instructions && <Copy kind="muted">{entry.instructions}</Copy>}
        </Panel>)}
      </> : <>
        <Copy kind="muted">{draft.lines.reduce((sum, entry) => sum + entry.quantity, 0) + ' portions selected. You can close and resume this draft.'}</Copy>
        <Input label="Find food" value={search} onChangeText={setSearch} placeholder="Search by name" />
        <Chips label="Categories" value={category} onChange={setCategory} choices={[
          { value: '', label: 'All categories' }, ...data.categories.map((item) => ({ value: item.id, label: item.name })),
        ]} />
        <Toggle label="Show available only" value={availableOnly} onChange={setAvailableOnly} />
        {!visible.length && <Copy kind="muted">No food items match these filters.</Copy>}
        {visible.map((food) => {
          const selected = draft.lines.find((entry) => entry.menuItemId === food.id);
          const available = foodStatus(food) === 'available';
          return <Panel key={food.id}>
            <View style={styles.row}>
              <View style={styles.label}><Copy kind="label">{food.name}</Copy>
                <Copy kind="muted">{formatPrice(food.price_paise) + (available ? '' : ' · Unavailable')}</Copy>
              </View>
              <Button title="−" variant="secondary" disabled={!selected || action.busy} onPress={() => quantity(food.id, -1)} accessibilityLabel={'Remove one ' + food.name} />
              <Copy kind="label">{selected?.quantity ?? 0}</Copy>
              <Button title="+" variant="secondary" disabled={!available || action.busy} onPress={() => quantity(food.id, 1)} accessibilityLabel={'Add one ' + food.name} />
            </View>
            {selected && <Input label="Special instructions" value={selected.instructions} maxLength={300}
              placeholder="For example, no onion" onChangeText={(instructions) => update({
                ...draft, lines: draft.lines.map((entry) => entry === selected ? { ...entry, instructions } : entry),
              })} />}
          </Panel>;
        })}
        {draft.lines.some((entry) => !visible.some((food) => food.id === entry.menuItemId)) && <Panel>
          <Copy kind="label">Selected outside the current filter</Copy>
          {draft.lines.filter((entry) => !visible.some((food) => food.id === entry.menuItemId)).map((entry) => <Button
            key={entry.menuItemId} title={'Remove ' + (data.foods.find((food) => food.id === entry.menuItemId)?.name ?? 'removed item')}
            variant="quiet" onPress={() => update({ ...draft, lines: draft.lines.filter((line) => line !== entry) })} />)}
        </Panel>}
      </>}
      {!order && <Input label="Order notes" value={draft.notes} maxLength={500} multiline
        onChangeText={(notes) => update({ ...draft, notes })} />}
      {!review && (!!draft.lines.length || (!!initial && !!visitId)) && <Button title="Discard draft" variant="quiet" loading={action.busy}
        onPress={() => confirmAction('Discard draft?', initial ? 'The visit will end and the table will become available.' : 'The unsubmitted changes will be removed.', 'Discard', () => void action.run(async () => {
          await writes.current.catch(() => {});
          if (initial && visitId) await initialOrderService.discard(visitId);
          else await state.clear();
          refreshManagement();
          close();
        }))} />}
      {!!action.error && <Copy kind="error">{action.error}</Copy>}
    </>}
  </Editor>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { flex: 1 },
});
