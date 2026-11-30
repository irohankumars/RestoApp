import { getDatabase } from '../database/database';
import { authStage } from '../lib/auth-trace';
import type { Workspace } from '../lib/workspace';
import { readWorkspace } from './restaurant.repository';

export type Account = {
  id: string;
  full_name: string;
  email: string;
  salt: string;
  password_hash: string;
};

export const authRepository = {
  async accountByEmail(email: string) {
    const db = await getDatabase();
    return db.getFirstSync<Account>('SELECT * FROM accounts WHERE email = ?', email);
  },

  async createAccount(account: Account) {
    const db = await getDatabase();
    db.withTransactionSync(() => {
      const result = db.runSync(
        'INSERT INTO accounts VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
        account.id, account.full_name, account.email, account.salt, account.password_hash,
      );
      if (!result.changes) throw new Error('An account with this email already exists on this device.');
      db.runSync('INSERT INTO device_session(slot,user_id) VALUES (1,?) ON CONFLICT(slot) DO UPDATE SET user_id=excluded.user_id', account.id);
    });
  },

  async currentSession() {
    const db = await getDatabase();
    return db.getFirstSync<{ userId: string }>('SELECT user_id AS userId FROM device_session WHERE slot = 1');
  },

  async openSession(userId: string) {
    const db = await getDatabase();
    let workspace!: Workspace;
    db.withTransactionSync(() => {
      const started = Date.now();
      workspace = readWorkspace(db, userId);
      authStage('workspace lookup', 'ok', started);
      if (workspace.hasMembership && !workspace.membership) throw new Error('This employee account is inactive.');
      db.runSync(
        'INSERT INTO device_session(slot,user_id) VALUES (1,?) ON CONFLICT(slot) DO UPDATE SET user_id=excluded.user_id',
        userId,
      );
    });
    authStage('device_session commit', 'ok');
    return workspace;
  },

  async clearSession() {
    const db = await getDatabase();
    db.runSync('DELETE FROM device_session WHERE slot = 1');
  },

  async reset() {
    const db = await getDatabase();
    db.withTransactionSync(() => {
      db.execSync('DELETE FROM device_session; DELETE FROM activity_logs; DELETE FROM legacy_customer_requests; DELETE FROM restaurant_qr; DELETE FROM initial_order_drafts; DELETE FROM session_responsibility; DELETE FROM floor_plan_elements; DELETE FROM floor_plan_versions; DELETE FROM floor_plans; DELETE FROM order_item_events; DELETE FROM order_items; DELETE FROM orders; DELETE FROM table_sessions; DELETE FROM menu_items; DELETE FROM menu_categories; DELETE FROM dining_tables; DELETE FROM sections; DELETE FROM restaurant_members; DELETE FROM restaurants; DELETE FROM accounts;');
    });
  },
};
