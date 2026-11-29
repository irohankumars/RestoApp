import type { SQLiteDatabase } from 'expo-sqlite';

import { getDatabase } from '../database/database';
import type { Role } from '../lib/workspace';

export type Scope = { db: SQLiteDatabase; restaurant: string; actor: string; role: Role };
type Entity = 'sections' | 'dining_tables' | 'menu_categories' | 'menu_items';
type Group = 'section_id' | 'category_id';

function scope(db: SQLiteDatabase, role?: Role): Scope {
  const row = db.getFirstSync<{ restaurant: string; actor: string; role: Role }>(
    `SELECT m.restaurant_id restaurant, m.user_id actor, m.role
     FROM device_session s JOIN restaurant_members m ON m.user_id=s.user_id
     WHERE s.slot=1 AND m.is_active=1 ORDER BY m.role,m.restaurant_id LIMIT 1`,
  );
  if (!row || (role && row.role !== role)) throw new Error('This account does not have access to this operation.');
  return { db, ...row };
}

export async function readScope<T>(work: (scope: Scope) => T, role: Role | 'staff' = 'owner') {
  const db = await getDatabase();
  return work(scope(db, role === 'staff' ? undefined : role));
}

export function ownerTransaction<T>(work: (scope: Scope) => T) {
  return scopedTransaction(work, 'owner');
}

export async function scopedTransaction<T>(work: (scope: Scope) => T, role?: Role): Promise<T> {
  const db = await getDatabase();
  let result!: T;
  try {
    db.withTransactionSync(() => { result = work(scope(db, role)); });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('UNIQUE constraint failed')) throw new Error('That name or email is already in use.');
    if (message.includes('FOREIGN KEY constraint failed')) throw new Error('This record is still in use or no longer belongs to this restaurant.');
    throw error;
  }
  return result;
}

export function find<T>({ db, restaurant }: Scope, entity: Entity, id: string) {
  const row = db.getFirstSync<T>(`SELECT * FROM ${entity} WHERE restaurant_id=? AND id=?`, restaurant, id);
  if (!row) throw new Error('This record no longer exists in your restaurant.');
  return row;
}

export function nextOrder({ db, restaurant }: Scope, entity: Entity, group?: { field: Group; id: string }) {
  const within = group ? ` AND ${group.field}=?` : '';
  return db.getFirstSync<{ next: number }>(
    `SELECT coalesce(max(display_order)+1,0) next FROM ${entity} WHERE restaurant_id=?${within}`,
    restaurant, ...(group ? [group.id] : []),
  )?.next ?? 0;
}

export function reorder(context: Scope, entity: Entity, id: string, direction: -1 | 1, group?: Group) {
  const { db, restaurant } = context;
  const row = find<Record<string, string>>(context, entity, id);
  const within = group ? ` AND ${group}=?` : '';
  const ordered = db.getAllSync<{ id: string }>(
    `SELECT id FROM ${entity} WHERE restaurant_id=?${within} ORDER BY display_order,id`,
    restaurant, ...(group ? [row[group]] : []),
  );
  const origin = ordered.findIndex((entry) => entry.id === id);
  const target = origin + direction;
  if (!ordered[target]) return false;
  [ordered[origin], ordered[target]] = [ordered[target], ordered[origin]];
  const now = new Date().toISOString();
  ordered.forEach((entry, index) => db.runSync(
    `UPDATE ${entity} SET display_order=?,updated_at=? WHERE restaurant_id=? AND id=? AND display_order<>?`,
    index, now, restaurant, entry.id, index,
  ));
  return true;
}

