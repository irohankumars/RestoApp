import { useCallback, useState } from 'react';

import { Button, Copy } from '../../components/ui';
import type { ItemAction, OrderItem } from '../../lib/operations';
import { outstanding } from '../../lib/operations';
import { orderItemService, servingService } from '../../services/operations.service';
import { commit, useLocalData } from '../management/data';
import { Chips, Editor, Input, LoadState, Sheet } from '../management/ui';
import { localTime } from './navigation';
import { titleCase } from './OperationStatus';

type ActionChoice = { value: ItemAction; label: string };
const actions: ActionChoice[] = [
  { value: 'prepare', label: 'Mark preparing' }, { value: 'ready', label: 'Mark ready' },
  { value: 'serve', label: 'Serve' }, { value: 'increase', label: 'Increase order' },
  { value: 'cancel', label: 'Cancel quantity' }, { value: 'instructions', label: 'Edit instructions' },
];

function maximum(item: OrderItem, action: ItemAction) {
  switch (action) {
    case 'prepare': return item.pending;
    case 'ready': return item.preparing + item.pending;
    case 'serve': return item.ready;
    case 'increase': return 999 - item.ordered;
    case 'cancel': return outstanding(item);
    case 'instructions': return item.pending + item.preparing ? 1 : 0;
  }
}

export function QuantityEditor({ item, close }: { item: OrderItem; close: () => void }) {
  const choices = actions.filter((action) => maximum(item, action.value));
  const [action, setAction] = useState<ItemAction>(item.ready ? 'serve' : choices[0]?.value ?? 'increase');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [instructions, setInstructions] = useState(item.instructions);
  const max = maximum(item, action);

  async function save() {
    const count = /^\d+$/.test(quantity.trim()) ? Number(quantity) : NaN;
    if (action !== 'instructions' && (!Number.isInteger(count) || count < 1 || count > max)) {
      throw new Error('Enter a quantity from 1 to ' + max + '.');
    }
    await commit(() => action === 'serve' ? servingService.serveReady(item.id, count, item.version)
      : orderItemService.change(item.id, { action, quantity: count, version: item.version, reason, instructions }), close);
  }

  return <Editor title={item.name} close={close} save={save} submitLabel={action === 'cancel' ? 'Confirm cancellation' : 'Apply update'}>
    <Chips label="Action" choices={choices} value={action} onChange={(value) => {
      const next = choices.find((choice) => choice.value === value);
      if (next) { setAction(next.value); setQuantity('1'); }
    }} />
    {action === 'instructions' ? <Input label="Special instructions" value={instructions} onChangeText={setInstructions} maxLength={300} />
      : <>
        <Input label={'Quantity (up to ' + max + ')'} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" maxLength={3} />
        {max > 1 && action !== 'increase' && <Button title={action === 'serve' ? 'Select all ready' : 'Select all eligible'}
          variant="quiet" onPress={() => setQuantity(String(max))} />}
      </>}
    {action === 'cancel' && <>
      <Copy kind="attention">Cancelled portions remain in the order history.</Copy>
      <Input label="Cancellation reason" value={reason} onChangeText={setReason} maxLength={300} />
    </>}
  </Editor>;
}

export function ItemHistory({ item, close }: { item: OrderItem; close: () => void }) {
  const load = useCallback(() => orderItemService.events(item.id), [item.id]);
  const { data, error, reload } = useLocalData(load);
  return <Sheet title={item.name + ' history'} close={close}>
    {!data && <LoadState error={error} retry={reload} />}
    {data?.map((event) => <Copy key={event.id}>
      {titleCase(event.action.replaceAll('_', ' ')) + (event.quantity ? ' ? ' + event.quantity : '')
        + ' ? ' + event.actor_name + ' ? ' + localTime(event.created_at) + (event.reason ? '\n' + event.reason : '')}
    </Copy>)}
  </Sheet>;
}

