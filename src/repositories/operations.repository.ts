import type { DiningTable, Food } from '../lib/management';
import type { Order, OrderItem, OrderLine, Session } from '../lib/operations';
import type { Scope } from './scope.repository';

type OrderRow = Omit<Order, 'items' | 'session'>;
type StaffTable = DiningTable & { section_name: string };
export type EventRow = {
  id: string; actor_name: string; action: string; quantity: number; previous_state: string | null;
  next_state: string; reason: string | null; created_at: string;
};

function required<T>(value: T | null, message: string): T {
  if (value === null) throw new Error(message);
  return value;
}

export const operationsRepository = {
  table({ db, restaurant }: Scope, id: string) {
    return required(db.getFirstSync<StaffTable>(
      `SELECT t.id,t.section_id,t.name,t.seats,t.is_active,t.display_order,t.x,t.y,s.is_active section_active,s.name section_name FROM dining_tables t
       JOIN sections s ON s.restaurant_id=t.restaurant_id AND s.id=t.section_id
       WHERE t.restaurant_id=? AND t.id=?`, restaurant, id,
    ), 'This table is unavailable in your restaurant.');
  },
  session({ db, restaurant, role, actor }: Scope, id: string) {
    return required(db.getFirstSync<Session>(
      "SELECT * FROM table_sessions WHERE restaurant_id=? AND id=? AND (?='owner' OR server_id=? OR (status<>'active' AND EXISTS (SELECT 1 FROM session_responsibility p WHERE p.restaurant_id=table_sessions.restaurant_id AND p.session_id=table_sessions.id AND p.user_id=?)))",
      restaurant, id, role, actor, actor,
    ), 'This session is unavailable to your account.');
  },
  sessions({ db, restaurant, role, actor }: Scope, tableId: string | null = null) {
    return db.getAllSync<Session>(
      `SELECT * FROM table_sessions WHERE restaurant_id=? AND (? IS NULL OR table_id=?)
       AND (?='owner' OR server_id=? OR (status<>'active' AND EXISTS (SELECT 1 FROM session_responsibility p WHERE p.restaurant_id=table_sessions.restaurant_id AND p.session_id=table_sessions.id AND p.user_id=?))) ORDER BY (status='active') DESC,started_at DESC,id`,
      restaurant, tableId, tableId, role, actor, actor,
    );
  },
  activeSessions({ db, restaurant, role, actor }: Scope) {
    return db.getAllSync<Session>(
      "SELECT * FROM table_sessions WHERE restaurant_id=? AND status='active' AND (?='owner' OR server_id=?)",
      restaurant, role, actor,
    );
  },
  activeForTable({ db, restaurant }: Scope, tableId: string) {
    return db.getFirstSync<Session>(
      "SELECT * FROM table_sessions WHERE restaurant_id=? AND table_id=? AND status='active'", restaurant, tableId,
    );
  },
  start(context: Scope, id: string, table: StaffTable, guests: number, notes: string, now: string, waiter = context.actor) {
    const { db, restaurant } = context;
    db.runSync(`INSERT INTO table_sessions
      (id,restaurant_id,table_id,table_name,server_id,server_name,guests,notes,status,started_at)
      VALUES (?,?,?,?,?,?,?,?,'active',?)`, id, restaurant, table.id, table.name, waiter, this.staffName(context, waiter), guests, notes, now);
    this.participation(context, id, waiter);
  },
  updateSession({ db, restaurant }: Scope, id: string, guests: number, notes: string) {
    db.runSync('UPDATE table_sessions SET guests=?,notes=? WHERE restaurant_id=? AND id=?', guests, notes, restaurant, id);
  },
  close({ db, restaurant }: Scope, id: string, status: 'completed' | 'cancelled', now: string) {
    db.runSync('UPDATE table_sessions SET status=?,ended_at=? WHERE restaurant_id=? AND id=?', status, now, restaurant, id);
  },
  orders(context: Scope, session: Session): Order[] {
    return this.ordersForSessions(context, [session]);
  },
  ordersForSessions({ db, restaurant }: Scope, sessions: Session[]): Order[] {
    if (!sessions.length) return [];
    const indexed = new Map(sessions.map((session) => [session.id, session]));
    const ids = JSON.stringify([...indexed.keys()]);
    const rows = db.getAllSync<OrderRow>(
      'SELECT * FROM orders WHERE restaurant_id=? AND session_id IN (SELECT value FROM json_each(?)) ORDER BY reference DESC',
      restaurant, ids);
    const items = db.getAllSync<OrderItem>(
      `SELECT i.* FROM order_items i JOIN orders o ON o.restaurant_id=i.restaurant_id AND o.id=i.order_id
       WHERE i.restaurant_id=? AND o.session_id IN (SELECT value FROM json_each(?)) ORDER BY i.created_at,i.id`, restaurant, ids);
    const grouped = new Map<string, OrderItem[]>();
    for (const item of items) {
      const group = grouped.get(item.order_id);
      if (group) group.push(item);
      else grouped.set(item.order_id, [item]);
    }
    return rows.map((row) => ({ ...row, items: grouped.get(row.id) ?? [], session: indexed.get(row.session_id)! }));
  },
  orderRow({ db, restaurant }: Scope, id: string) {
    return db.getFirstSync<OrderRow>('SELECT * FROM orders WHERE restaurant_id=? AND id=?', restaurant, id);
  },
  item({ db, restaurant }: Scope, id: string) {
    return required(db.getFirstSync<OrderItem>('SELECT * FROM order_items WHERE restaurant_id=? AND id=?', restaurant, id),
      'This order item is unavailable.');
  },
  pickFood({ db, restaurant }: Scope, id: string) {
    return required(db.getFirstSync<Food>(
      `SELECT i.*,c.is_active category_active FROM menu_items i JOIN menu_categories c
       ON c.restaurant_id=i.restaurant_id AND c.id=i.category_id WHERE i.restaurant_id=? AND i.id=?`, restaurant, id,
    ), 'A selected item is no longer on this menu.');
  },
  actorName(context: Scope) { return this.staffName(context, context.actor); },
  staffName({ db }: Scope, actor: string) {
    return required(db.getFirstSync<{ full_name: string }>('SELECT full_name FROM accounts WHERE id=?', actor),
      'Your local account is unavailable.').full_name;
  },
  createOrder(context: Scope, id: string, session: string, notes: string, now: string) {
    const { db, restaurant, actor } = context;
    const reference = db.getFirstSync<{ value: number }>('SELECT coalesce(max(reference),0)+1 value FROM orders WHERE restaurant_id=?', restaurant)?.value ?? 1;
    db.runSync(`INSERT INTO orders(id,restaurant_id,session_id,actor_id,actor_name,reference,notes,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)`, id, restaurant, session, actor, this.actorName(context), reference, notes, now, now);
  },
  insertItem({ db, restaurant }: Scope, id: string, order: string, food: Food, line: OrderLine, now: string) {
    db.runSync(`INSERT INTO order_items
      (id,restaurant_id,order_id,menu_item_id,name,price_paise,ordered,pending,preparing,ready,served,cancelled,instructions,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,0,0,0,0,?,?,?)`, id, restaurant, order, food.id, food.name, food.price_paise,
    line.quantity, line.quantity, line.instructions, now, now);
  },
  touch({ db, restaurant }: Scope, id: string, now: string) {
    db.runSync('UPDATE orders SET updated_at=? WHERE restaurant_id=? AND id=?', now, restaurant, id);
  },
  cancelOrder({ db, restaurant }: Scope, id: string, reason: string, now: string) {
    db.runSync('UPDATE orders SET updated_at=?,cancelled_at=?,cancellation_reason=? WHERE restaurant_id=? AND id=?',
      now, now, reason, restaurant, id);
  },
  saveItem({ db, restaurant }: Scope, next: OrderItem, version: number, now: string) {
    const result = db.runSync(`UPDATE order_items SET ordered=?,pending=?,preparing=?,ready=?,served=?,cancelled=?,
       instructions=?,version=version+1,updated_at=? WHERE restaurant_id=? AND id=? AND version=?`,
    next.ordered,next.pending,next.preparing,next.ready,next.served,next.cancelled,next.instructions,now,restaurant,next.id,version);
    if (!result.changes) throw new Error('This item changed. Refresh and try again.');
  },
  event(context: Scope, event: { id: string; item: string; action: string; quantity: number; before: string | null;
    after: string; reason: string | null; now: string }) {
    const { db, restaurant, actor } = context;
    db.runSync('INSERT INTO order_item_events VALUES (?,?,?,?,?,?,?,?,?,?,?)', event.id, restaurant, event.item, actor,
      this.actorName(context), event.action, event.quantity, event.before, event.after, event.reason, event.now);
  },
  events({ db, restaurant }: Scope, item: string) {
    return db.getAllSync<EventRow>(`SELECT id,actor_name,action,quantity,previous_state,next_state,reason,created_at
      FROM order_item_events WHERE restaurant_id=? AND item_id=? ORDER BY created_at,id`, restaurant, item);
  },
  participation({ db, restaurant }: Scope, session: string, waiter: string) {
    db.runSync('INSERT OR IGNORE INTO session_responsibility VALUES (?,?,?)', restaurant, session, waiter);
  },
  transfer(context: Scope, session: string, waiter: string, name: string) {
    context.db.runSync('UPDATE table_sessions SET server_id=?,server_name=? WHERE restaurant_id=? AND id=? AND status=\'active\'',
      waiter, name, context.restaurant, session);
    this.participation(context, session, waiter);
  },
  hasActiveResponsibility({ db, restaurant }: Scope, waiter: string) {
    return !!db.getFirstSync("SELECT 1 FROM table_sessions WHERE restaurant_id=? AND status='active' AND server_id=?", restaurant, waiter);
  },
  draft<T>({ db, restaurant }: Scope, session: string) {
    const row = db.getFirstSync<{ record: string }>('SELECT record FROM initial_order_drafts WHERE restaurant_id=? AND session_id=?', restaurant, session);
    return row ? JSON.parse(row.record) as T : null;
  },
  writeDraft({ db, restaurant }: Scope, session: string, value: object) {
    db.runSync('INSERT INTO initial_order_drafts VALUES (?,?,?) ON CONFLICT(restaurant_id,session_id) DO UPDATE SET record=excluded.record',
      restaurant, session, JSON.stringify(value));
  },
  clearDraft({ db, restaurant }: Scope, session: string) {
    db.runSync('DELETE FROM initial_order_drafts WHERE restaurant_id=? AND session_id=?', restaurant, session);
  },
  servedEvents({ db, restaurant, actor }: Scope, since: string) {
    return db.getAllSync<{ created_at: string; quantity: number }>(
      "SELECT created_at,quantity FROM order_item_events WHERE restaurant_id=? AND actor_id=? AND action='item_served' AND created_at>=?",
      restaurant, actor, since);
  },
};
