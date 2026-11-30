import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { initialSchema } from './migrations/initial';
import { managementSchema } from './migrations/management';
import { operationsSchema } from './migrations/operations';
import { floorQrSchema } from './migrations/floor-qr';
import { serviceResponsibilitySchema } from './migrations/service-responsibility';
import { requestConsistencySchema } from './migrations/request-consistency';
import { restaurantPlanSchema } from './migrations/restaurant-plan';
import { operatingHoursSchema } from './migrations/operating-hours';

let connection: Promise<SQLiteDatabase> | undefined;
let runtimeAccessDisabled = false;

export function disableLegacyRuntimeAccess() {
  runtimeAccessDisabled = true;
}

export function getDatabase() {
  if (runtimeAccessDisabled) return Promise.reject(new Error('This operation has not moved to Supabase yet.'));
  connection ??= openDatabaseAsync('restoapp.db').then(async (db) => {
    try {
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      const seeds = typeof __DEV__ !== 'undefined' && __DEV__
        ? await Promise.all([import('./migrations/demo-owner'), import('./migrations/demo-operations')])
        : null;
      db.withTransactionSync(() => {
        const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
        if (version === 0) db.execSync(initialSchema);
        if (version <= 1) db.execSync(managementSchema);
        if (version <= 2) {
          if (seeds) db.execSync(seeds[0].demoOwnerSeed);
          db.execSync('PRAGMA user_version = 3;');
        }
        if (version <= 3) db.execSync(operationsSchema);
        if (version <= 4) {
          if (seeds) db.execSync(seeds[1].demoOperationsSeed);
          db.execSync('PRAGMA user_version = 5;');
        }
        if (version <= 5) db.execSync(floorQrSchema);
        if (version <= 6) db.execSync(requestConsistencySchema);
        if (version <= 7) db.execSync(serviceResponsibilitySchema);
        if (version <= 8) db.execSync(restaurantPlanSchema);
        if (version <= 9) db.execSync(operatingHoursSchema);
      });
      return db;
    } catch (error) {
      await db.closeAsync();
      throw error;
    }
  }).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}
