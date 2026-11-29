import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

const draftSchema = z.object({
  requestId: z.uuid(),
  lines: z.array(z.object({ menuItemId: z.string(), quantity: z.number().int().min(1).max(999), instructions: z.string() })),
  notes: z.string(),
});

export type OrderDraft = z.infer<typeof draftSchema>;
const pending = new Map<string, Promise<void>>();

export function orderDraftKey(actor: string, session: string, order?: string) {
  return 'restoapp.order-draft.' + actor + '.' + session + '.' + (order ?? 'new');
}

function enqueue(key: string, write: () => Promise<void>) {
  const next = (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(write);
  pending.set(key, next);
  const finish = () => { if (pending.get(key) === next) pending.delete(key); };
  void next.then(finish, finish);
  return next;
}

export async function loadOrderDraft(key: string) {
  await pending.get(key);
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return undefined;
  const parsed = draftSchema.safeParse(JSON.parse(raw));
  return parsed.success ? parsed.data : undefined;
}

export function saveOrderDraft(key: string, draft: OrderDraft) {
  return enqueue(key, () => AsyncStorage.setItem(key, JSON.stringify(draft)));
}

export function removeOrderDraft(key: string) {
  return enqueue(key, () => AsyncStorage.removeItem(key));
}

export async function clearOrderDrafts() {
  const prefix = 'restoapp.order-draft.';
  await Promise.allSettled([...pending.values()]);
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
