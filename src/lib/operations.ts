import type { DiningTable } from './management';

export type Quantities = { ordered: number; pending: number; preparing: number; ready: number; served: number; cancelled: number };
export type ItemStatus = 'pending' | 'preparing' | 'ready' | 'partially served' | 'served' | 'cancelled';
export type ItemAction = 'prepare' | 'ready' | 'serve' | 'increase' | 'cancel' | 'instructions';
export type Session = {
  id: string; table_id: string; table_name: string; server_id: string | null; server_name: string | null;
  guests: number; notes: string; status: 'active' | 'completed' | 'cancelled'; started_at: string; ended_at: string | null;
};
export type OrderItem = Quantities & {
  id: string; order_id: string; menu_item_id: string; name: string; price_paise: number;
  instructions: string; version: number;
};
export type Order = {
  id: string; session_id: string; reference: number; actor_id: string; actor_name: string; notes: string;
  created_at: string; cancelled_at: string | null; cancellation_reason: string | null; items: OrderItem[]; session: Session;
};
export type OrderLine = { menuItemId: string; quantity: number; instructions: string };
export type TableState = 'Available' | 'Occupied' | 'Attention required' | 'Inactive';
export type LiveTable = { table: DiningTable; session: Session | null; orders: number; quantities: Quantities; state: TableState };

export function outstanding(q: Quantities) {
  return q.pending + q.preparing + q.ready;
}
export function totals(items: Quantities[]): Quantities {
  return items.reduce((sum, q) => ({
    ordered: sum.ordered + q.ordered, pending: sum.pending + q.pending, preparing: sum.preparing + q.preparing,
    ready: sum.ready + q.ready, served: sum.served + q.served, cancelled: sum.cancelled + q.cancelled,
  }), { ordered: 0, pending: 0, preparing: 0, ready: 0, served: 0, cancelled: 0 });
}
export function itemStatus(q: Quantities): ItemStatus {
  if (q.cancelled === q.ordered) return 'cancelled';
  if (q.served) return outstanding(q) ? 'partially served' : 'served';
  if (q.ready) return 'ready';
  if (q.preparing) return 'preparing';
  return 'pending';
}

export function elapsedMinutes(start: string, end: string | number) {
  const endTime = typeof end === 'number' ? end : Date.parse(end);
  return Math.max(0, Math.floor((endTime - Date.parse(start)) / 60_000));
}

export function restaurantDay(value: string | number, timezone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(value));
}

export function consolidateOrders(orders: Order[]) {
  const rows = new Map<string, { id: string; name: string; valid: number; served: number; remaining: number; cancelled: number }>();
  for (const order of orders) for (const item of order.items) {
    const row = rows.get(item.menu_item_id) ?? { id: item.menu_item_id, name: item.name, valid: 0, served: 0, remaining: 0, cancelled: 0 };
    row.valid += item.ordered - item.cancelled;
    row.served += item.served;
    row.remaining += outstanding(item);
    row.cancelled += item.cancelled;
    rows.set(row.id, row);
  }
  return [...rows.values()];
}
