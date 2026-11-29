import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import { demoFoodId, demoOwnerId, demoRestaurantId, demoScenarioId, demoServerId, demoTableId } from '../lib/demo';
import type { SharedTable } from '../lib/floor-plan';
import { type Food } from '../lib/management';
import {
  itemStatus, outstanding, restaurantDay, totals, type ItemAction, type LiveTable, type Order, type OrderItem, type OrderLine, type Session,
} from '../lib/operations';
import { profileRepository } from '../repositories/profile.repository';
import { floorRepository } from '../repositories/floor.repository';
import { menuRepository } from '../repositories/menu.repository';
import { operationsRepository as repo, type EventRow } from '../repositories/operations.repository';
import { readScope, scopedTransaction, type Scope } from '../repositories/scope.repository';
import { recordActivity } from './activity.service';
import { availableTable } from './floor.service';
import { foodStatus } from './menu.service';
import { validate } from './validation';

export type VisitInput = { guests: number; notes: string; confirmOverCapacity?: boolean };
export type Submission = { requestId: string; lines: OrderLine[]; notes: string };
type Change = { action: ItemAction; quantity: number; version: number; reason?: string; instructions?: string };
type TableDetails = { occupied: boolean; draft: Submission | null; table: ReturnType<typeof repo.table>; sessions: Session[]; orders: Order[] };
export interface TableSessionService {
  tables(): Promise<LiveTable[]>;
  details(tableId: string, sessionId?: string): Promise<TableDetails>;
  transfer(sessionId: string, waiterId: string): Promise<void>;
  responsibleWaiters(): Promise<{ user_id: string; full_name: string }[]>;
  update(sessionId: string, input: VisitInput): Promise<void>;
  close(sessionId: string, cancellationReason?: string): Promise<void>;
}
export interface OrderService {
  list(): Promise<Order[]>;
  details(orderId: string): Promise<Order>;
  menu(sessionId: string): Promise<Awaited<ReturnType<typeof readMenu>>>;
  submit(sessionId: string, input: Submission): Promise<string>;
  addItems(orderId: string, input: Submission): Promise<void>;
  cancel(orderId: string, reason: string): Promise<void>;
}
export interface OrderItemService {
  change(itemId: string, input: Change): Promise<void>;
  events(itemId: string): Promise<EventRow[]>;
}
export interface ServingService {
  serveReady(itemId: string, quantity: number, version: number): Promise<void>;
}

const visit = z.object({ guests: z.number().int().min(1, 'Enter at least one guest.').max(1000), notes: z.string().trim().max(500),
  confirmOverCapacity: z.boolean().optional() });
const line = z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(1).max(999),
  instructions: z.string().trim().max(300) });
const submission = z.object({ requestId: z.uuid(), lines: z.array(line).min(1, 'Select at least one item.').max(80), notes: z.string().trim().max(500) });
const reasonInput = z.string().trim().min(1, 'Enter a cancellation reason.').max(300);
const amount = z.number().int().min(1, 'Enter a positive whole quantity.').max(999);

function inDailyHistory(session: Session, timezone: string, today: string) {
  return session.status === 'active' || (!!session.ended_at && restaurantDay(session.ended_at, timezone) === today);
}

function visibleSessions(context: Scope, table?: string) {
  const sessions = repo.sessions(context, table);
  if (context.role === 'owner') return sessions;
  const timezone = profileRepository.get(context).timezone;
  const today = restaurantDay(Date.now(), timezone);
  return sessions.filter((session) => inDailyHistory(session, timezone, today));
}

function visibleSession(context: Scope, id: string) {
  const session = repo.session(context, id);
  if (context.role === 'server' && session.status !== 'active') {
    const timezone = profileRepository.get(context).timezone;
    if (!inDailyHistory(session, timezone, restaurantDay(Date.now(), timezone))) throw new Error('This visit is outside today’s activity.');
  }
  return session;
}

function active(context: Scope, id: string) {
  const session = repo.session(context, id);
  if (session.status !== 'active') throw new Error('This table session has ended.');
  return session;
}

function tableForOrdering(context: Scope, session: Session) {
  if (!availableTable(repo.table(context, session.table_id))) throw new Error('This table is inactive. Existing orders can still be settled.');
}

function checkCapacity(context: Scope, tableId: string, input: VisitInput) {
  const table = repo.table(context, tableId);
  if (input.guests > table.seats && !input.confirmOverCapacity) throw new Error('Guest count exceeds seating capacity. Confirm to continue.');
  return table;
}

function liveTables(context: Scope): LiveTable[] {
  const activeSessions = repo.activeSessions(context);
  const sessions = new Map(activeSessions.map((session) => [session.table_id, session]));
  const grouped = new Map<string, Order[]>();
  for (const order of repo.ordersForSessions(context, activeSessions)) {
    const orders = grouped.get(order.session_id);
    if (orders) orders.push(order);
    else grouped.set(order.session_id, [order]);
  }
  return floorRepository.tables(context).map((table) => {
    const session = sessions.get(table.id) ?? null;
    const orders = session ? grouped.get(session.id) ?? [] : [];
    const quantities = totals(orders.flatMap((order) => order.items));
    const state = session ? (quantities.ready || !availableTable(table) || !session.server_id ? 'Attention required' : 'Occupied')
      : availableTable(table) ? 'Available' : 'Inactive';
    return { table, session, orders: orders.filter((order) => outstanding(totals(order.items)) > 0).length, quantities, state };
  });
}

export const tableSessionService: TableSessionService = {
  tables: () => readScope((context) => liveTables({ ...context, role: 'owner' }), 'staff'),
  details: (tableId, sessionId) => readScope((context) => {
    const table = repo.table(context, tableId);
    const sessions = visibleSessions(context, tableId);
    const selected = sessionId ? visibleSession(context, sessionId) : sessions.find((session) => session.status === 'active');
    if (selected && selected.table_id !== tableId) throw new Error('This session belongs to another table.');
    return { table, sessions, occupied: !!repo.activeForTable(context, tableId), draft: selected?.status === 'active' ? repo.draft<Submission>(context, selected.id) : null, orders: selected ? repo.orders(context, selected) : [] };
  }, 'staff'),
  responsibleWaiters: () => readScope((context) => floorRepository.employees(context)
    .filter((person) => person.role === 'server' && person.is_active)),
  transfer: (id, waiter) => scopedTransaction((context) => {
    const session = active(context, id);
    const person = floorRepository.employee(context, waiter);
    if (person.role !== 'server' || !person.is_active) throw new Error('Choose an active waiter.');
    if (session.server_id === waiter) return;
    repo.transfer(context, id, waiter, person.full_name);
    recordActivity(context, 'session_reassigned', 'session', id, { table: session.table_name, from: session.server_id, to: waiter });
  }, 'owner'),
  update: (id, values) => scopedTransaction((context) => {
    const input = validate(visit, values);
    const session = active(context, id);
    checkCapacity(context, session.table_id, input);
    repo.updateSession(context, id, input.guests, input.notes);
    recordActivity(context, 'session_updated', 'session', id, { table: session.table_name, from: session.guests, to: input.guests });
  }),
  close: (id, cancellationReason) => scopedTransaction((context) => {
    const session = active(context, id);
    const quantities = totals(repo.orders(context, session).flatMap((order) => order.items));
    if (outstanding(quantities)) throw new Error('Serve or cancel all outstanding items before closing service.');
    const reason = cancellationReason === undefined ? undefined : validate(reasonInput, cancellationReason);
    if (reason && quantities.served) throw new Error('A session with served items can only be completed.');
    if (repo.draft(context, id)) throw new Error('Submit or discard the initial draft before closing this visit.');
    repo.close(context, id, reason ? 'cancelled' : 'completed', new Date().toISOString());
    recordActivity(context, reason ? 'session_cancelled' : 'session_completed', 'session', id, { table: session.table_name, reason });
  }),
};

function orderFor(context: Scope, id: string) {
  const row = repo.orderRow(context, id);
  if (!row) throw new Error('This order is unavailable to your account.');
  const session = visibleSession(context, row.session_id);
  const order = repo.orders(context, session).find((entry) => entry.id === id);
  if (!order) throw new Error('This order is unavailable to your account.');
  return order;
}

function editableOrder(context: Scope, id: string) {
  const order = orderFor(context, id);
  if (order.session.status !== 'active' || order.cancelled_at) throw new Error('This order is closed.');
  return order;
}

function readMenu(context: Scope, sessionId: string) {
  active(context, sessionId);
  return { categories: menuRepository.categories(context).filter((category) => !!category.is_active), foods: menuRepository.foods(context) };
}

function checkFood(context: Scope, id: string): Food {
  const food = repo.pickFood(context, id);
  if (foodStatus(food) !== 'available') throw new Error(food.name + ' is no longer available.');
  return food;
}

function auditItem(context: Scope, session: Session, previous: OrderItem | null, next: OrderItem,
  action: string, quantity: number, reason: string | null, now: string) {
  repo.event(context, { id: randomUUID(), item: next.id, action, quantity, before: previous ? JSON.stringify(previous) : null,
    after: JSON.stringify(next), reason, now });
  recordActivity(context, action, 'order_item', next.id, { table: session.table_name, name: next.name, quantity, reason });
}

function insertLines(context: Scope, order: string, session: Session, lines: OrderLine[], now: string, firstId?: string) {
  for (const [index, input] of lines.entries()) {
    const food = checkFood(context, input.menuItemId);
    const id = index === 0 && firstId ? firstId : randomUUID();
    repo.insertItem(context, id, order, food, input, now);
    auditItem(context, session, null, repo.item(context, id), 'item_added', input.quantity, null, now);
  }
}

function cancelQuantities(item: OrderItem, count: number) {
  if (count > outstanding(item)) throw new Error('Only outstanding quantities can be cancelled.');
  const pending = Math.min(item.pending, count);
  const preparing = Math.min(item.preparing, count - pending);
  const ready = count - pending - preparing;
  return { ...item, pending: item.pending - pending, preparing: item.preparing - preparing, ready: item.ready - ready, cancelled: item.cancelled + count };
}

export function submitOrderInTransaction(context: Scope, id: string, value: Submission) {
  const input = validate(submission, value);
  const session = repo.session(context, id);
  const previous = repo.orderRow(context, input.requestId);
  if (previous) {
    if (previous.session_id !== id || previous.actor_id !== context.actor) throw new Error('This submission has already been used.');
    return previous.id;
  }
  active(context, id);
  const draft = repo.draft<Submission>(context, id);
  if (draft && draft.requestId !== input.requestId) throw new Error('Finish the initial draft before adding another order.');
  tableForOrdering(context, session);
  const now = new Date().toISOString();
  repo.createOrder(context, input.requestId, id, input.notes, now);
  insertLines(context, input.requestId, session, input.lines, now);
  repo.clearDraft(context, id);
  recordActivity(context, 'order_submitted', 'order', input.requestId, { table: session.table_name, lines: input.lines.length });
  return input.requestId;
}

export const orderService: OrderService = {
  list: () => readScope((context) => repo.ordersForSessions(context, visibleSessions(context)), 'staff'),
  details: (id) => readScope((context) => orderFor(context, id), 'staff'),
  menu: (id) => readScope((context) => readMenu(context, id), 'staff'),
  submit: (id, value) => scopedTransaction((context) => submitOrderInTransaction(context, id, value)),
  addItems: (id, value) => scopedTransaction((context) => {
    const input = validate(submission, value);
    const order = editableOrder(context, id);
    const alreadyAdded = order.items.some((item) => item.id === input.requestId);
    if (alreadyAdded) return;
    tableForOrdering(context, order.session);
    const now = new Date().toISOString();
    insertLines(context, id, order.session, input.lines, now, input.requestId);
    repo.touch(context, id, now);
  }),
  cancel: (id, value) => scopedTransaction((context) => {
    const reason = validate(reasonInput, value);
    const order = editableOrder(context, id);
    if (order.items.some((item) => !!item.served)) throw new Error('An order with served food cannot be cancelled. Cancel individual outstanding quantities.');
    const now = new Date().toISOString();
    for (const item of order.items) {
      const quantity = outstanding(item);
      if (!quantity) continue;
      const next = cancelQuantities(item, quantity);
      repo.saveItem(context, next, item.version, now);
      auditItem(context, order.session, item, { ...next, version: item.version + 1 }, 'item_cancelled', quantity, reason, now);
    }
    repo.cancelOrder(context, id, reason, now);
    recordActivity(context, 'order_cancelled', 'order', id, { table: order.session.table_name, reason });
  }),
};

export const orderItemService: OrderItemService = {
  events: (id) => readScope((context) => {
    const item = repo.item(context, id);
    orderFor(context, item.order_id);
    return repo.events(context, id);
  }, 'staff'),
  change: (id, input) => scopedTransaction((context) => {
    const item = repo.item(context, id);
    const order = editableOrder(context, item.order_id);
    if (item.version !== input.version) throw new Error('This item changed. Refresh and try again.');
    const quantity = input.action === 'instructions' ? 0 : validate(amount, input.quantity);
    let next = { ...item };
    let reason: string | null = null;
    switch (input.action) {
      case 'prepare':
        if (quantity > item.pending) throw new Error('Only pending quantities can be marked preparing.');
        next.pending -= quantity;
        next.preparing += quantity;
        break;
      case 'ready': {
        if (quantity > item.preparing + item.pending) throw new Error('Only pending or preparing quantities can be marked ready.');
        const fromPreparing = Math.min(item.preparing, quantity);
        next.preparing -= fromPreparing;
        next.pending -= quantity - fromPreparing;
        next.ready += quantity;
        break;
      }
      case 'serve':
        if (quantity > item.ready) throw new Error('Only ready quantities can be served.');
        next.ready -= quantity;
        next.served += quantity;
        break;
      case 'increase':
        tableForOrdering(context, order.session);
        checkFood(context, item.menu_item_id);
        if (item.ordered + quantity > 999) throw new Error('An item can contain at most 999 ordered portions.');
        next.ordered += quantity;
        next.pending += quantity;
        break;
      case 'cancel':
        reason = validate(reasonInput, input.reason);
        next = cancelQuantities(item, quantity);
        break;
      case 'instructions':
        if (!item.pending && !item.preparing) throw new Error('Only items awaiting preparation can have their instructions changed.');
        next.instructions = validate(z.string().trim().max(300), input.instructions);
        if (next.instructions === item.instructions) return;
        break;
      default:
        throw new Error('Unknown quantity operation.');
    }
    const now = new Date().toISOString();
    const actions = { prepare: 'item_preparing', ready: 'item_ready', serve: 'item_served', increase: 'item_increased',
      cancel: 'item_cancelled', instructions: 'instructions_updated' };
    repo.saveItem(context, next, item.version, now);
    repo.touch(context, order.id, now);
    auditItem(context, order.session, item, { ...next, version: item.version + 1 }, actions[input.action], quantity, reason, now);
  }),
};

export const servingService: ServingService = {
  serveReady: (id, quantity, version) => orderItemService.change(id, { action: 'serve', quantity, version }),
};

export async function operationalOverview() {
  return readScope((context) => {
    const tables = liveTables(context);
    const recent = repo.sessions(context).filter((session) => session.status === 'completed')
      .sort((a, b) => (b.ended_at ?? '').localeCompare(a.ended_at ?? '')).slice(0, 5);
    return { tables, current: totals(tables.map((table) => table.quantities)), recent };
  });
}

export function orderStatus(order: Order) {
  if (order.cancelled_at) return 'cancelled';
  const quantities = totals(order.items);
  const status = itemStatus(quantities);
  return status === 'served' ? 'completed' : status;
}

export function waiterDailyActivity() {
  return readScope((context) => {
    const sessions = visibleSessions(context);
    const timezone = profileRepository.get(context).timezone;
    const today = restaurantDay(Date.now(), timezone);
    const orders = repo.ordersForSessions(context, sessions);
    const todaysOrders = orders.filter((order) => order.actor_id === context.actor && restaurantDay(order.created_at, timezone) === today);
    const served = repo.servedEvents(context, new Date(Date.now() - 36 * 3600_000).toISOString())
      .filter((event) => restaurantDay(event.created_at, timezone) === today)
      .reduce((sum, event) => sum + event.quantity, 0);
    return { sessions, day: today, orderCount: todaysOrders.length, quantities: { ...totals(todaysOrders.flatMap((order) => order.items)), served }, timezone };
  }, 'server');
}

export function loadPartialServingDemo() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Sample scenarios are available only in development.');
  return scopedTransaction((context) => {
    if (context.actor !== demoOwnerId || context.restaurant !== demoRestaurantId) throw new Error('Sign in as the demo owner to load the sample visit.');
    if (repo.orderRow(context, demoScenarioId)) return;
    const table = repo.table(context, demoTableId);
    if (!availableTable(table) || repo.activeForTable(context, table.id)) {
      throw new Error('The demo table must be active and available before loading the sample visit.');
    }
    const now = new Date().toISOString();
    const sessionId = randomUUID();
    repo.start(context, sessionId, table, Math.min(4, table.seats), 'Sample partial-serving visit', now, demoServerId);
    recordActivity(context, 'session_started', 'session', sessionId, { table: table.name, demo: true });
    const session = repo.session(context, sessionId);
    const food = checkFood(context, demoFoodId);
    const itemId = randomUUID();
    repo.createOrder(context, demoScenarioId, sessionId, 'Sample order: seven served, three outstanding', now);
    repo.insertItem(context, itemId, demoScenarioId, food, { menuItemId: food.id, quantity: 10, instructions: 'Serve in portions' }, now);
    const item = repo.item(context, itemId);
    auditItem(context, session, null, item, 'item_added', 10, null, now);
    const ready = { ...item, pending: 3, ready: 7, version: 1 };
    repo.saveItem(context, ready, 0, now);
    auditItem(context, session, item, ready, 'item_ready', 7, null, now);
    const served = { ...ready, ready: 0, served: 7, version: 2 };
    repo.saveItem(context, served, 1, now);
    auditItem(context, session, ready, served, 'item_served', 7, null, now);
    recordActivity(context, 'order_submitted', 'order', demoScenarioId, { table: table.name, demo: true });
  }, 'owner');
}


export function sharedLiveTables(context: Scope): SharedTable[] {
  const summaries = liveTables({ ...context, role: 'owner' });
  return summaries.map((entry) => {
    const canManage = context.role === 'owner' || !entry.session || entry.session.server_id === context.actor;
    return { ...entry, canManage, serverName: entry.session?.server_name ?? null,
      session: entry.session && !canManage ? { ...entry.session, notes: '' } : entry.session };
  });
}

const initialSubmission = submission.extend({ lines: z.array(line).max(80) });

export const initialOrderService = {
  menu(tableId: string) {
    return readScope((context) => {
      const table = repo.table(context, tableId);
      if (!availableTable(table)) throw new Error('This table is inactive.');
      const session = repo.activeForTable(context, tableId);
      if (session) active(context, session.id);
      return { categories: menuRepository.categories(context).filter((category) => !!category.is_active),
        foods: menuRepository.foods(context) };
    }, 'staff');
  },
  claim(tableId: string, input: VisitInput, value: Submission) {
    return scopedTransaction((context) => {
      const person = validate(visit, input);
      const draft = validate(submission, value);
      if (draft.lines.length !== 1 || draft.lines[0].quantity !== 1) throw new Error('Start with one portion of one food item.');
      const table = checkCapacity(context, tableId, person);
      if (!availableTable(table)) throw new Error('This table is inactive.');
      const existing = repo.activeForTable(context, tableId);
      if (existing) {
        if (existing.server_id === context.actor && repo.draft<Submission>(context, existing.id)?.requestId === draft.requestId) return existing.id;
        throw new Error('This table already has an active visit.');
      }
      checkFood(context, draft.lines[0].menuItemId);
      const id = randomUUID();
      repo.start(context, id, table, person.guests, person.notes, new Date().toISOString());
      repo.writeDraft(context, id, draft);
      recordActivity(context, 'session_started', 'session', id, { table: table.name, guests: person.guests });
      return id;
    }, 'server');
  },
  save(sessionId: string, value: Submission) {
    return scopedTransaction((context) => {
      active(context, sessionId);
      const draft = validate(initialSubmission, value);
      const previous = repo.draft<Submission>(context, sessionId);
      if (!previous || previous.requestId !== draft.requestId) throw new Error('This initial draft is closed.');
      const quantities = new Map(previous.lines.map((entry) => [entry.menuItemId, entry.quantity]));
      for (const entry of draft.lines) {
        if (entry.quantity > (quantities.get(entry.menuItemId) ?? 0)) checkFood(context, entry.menuItemId);
      }
      repo.writeDraft(context, sessionId, draft);
    });
  },
  discard(sessionId: string) {
    return scopedTransaction((context) => {
      const session = active(context, sessionId);
      if (!repo.draft(context, sessionId) || repo.orders(context, session).length) throw new Error('Only an initial unsubmitted draft can release this table.');
      repo.clearDraft(context, sessionId);
      repo.close(context, sessionId, 'cancelled', new Date().toISOString());
      recordActivity(context, 'session_cancelled', 'session', sessionId, { table: session.table_name, reason: 'Initial draft discarded' });
    });
  },
};
