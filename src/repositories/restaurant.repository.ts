import type { SQLiteDatabase } from 'expo-sqlite';

import { getDatabase } from '../database/database';
import type { Profile, Restaurant, RestaurantInput, Role, Workspace } from '../lib/workspace';

export function readWorkspace(db: SQLiteDatabase, userId: string): Workspace {
  const profile = db.getFirstSync<Profile>('SELECT full_name, email FROM accounts WHERE id = ?', userId);
  if (!profile) throw new Error('This local account could not be found.');
  const membership = db.getFirstSync<Restaurant & { role: Role }>(
    `SELECT r.id,r.name,r.restaurant_type,r.phone,r.address,r.timezone,r.logo,m.role FROM restaurant_members m JOIN restaurants r ON r.id = m.restaurant_id
     WHERE m.user_id = ? AND m.is_active = 1 ORDER BY m.role, r.id LIMIT 1`, userId,
  );
  const any = membership ?? db.getFirstSync('SELECT 1 FROM restaurant_members WHERE user_id = ? LIMIT 1', userId);
  if (!membership) return { profile, membership: null, hasMembership: !!any };
  const { role, ...restaurant } = membership;
  return { profile, membership: { role, restaurant }, hasMembership: true };
}

export const restaurantRepository = {
  async workspace(userId: string): Promise<Workspace> {
    return readWorkspace(await getDatabase(), userId);
  },

  async create(userId: string, id: string, input: RestaurantInput) {
    const db = await getDatabase();
    db.withTransactionSync(() => {
      const existing = db.getFirstSync<{ role: Role; is_active: number }>(
        "SELECT role, is_active FROM restaurant_members WHERE user_id = ? ORDER BY role LIMIT 1", userId,
      );
      if (existing) {
        if (existing.role === 'owner' && existing.is_active) return;
        throw new Error('This account already has a restaurant membership.');
      }
      db.runSync('INSERT INTO restaurants(id,name,restaurant_type,phone,address) VALUES (?, ?, ?, ?, ?)', id, input.name, input.type,
        input.phone || null, input.address || null);
      db.runSync("INSERT INTO restaurant_members(restaurant_id, user_id, role) VALUES (?, ?, 'owner')", id, userId);
    });
  },
};




