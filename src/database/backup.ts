import { backupDatabaseAsync, openDatabaseAsync } from 'expo-sqlite';
import { randomUUID } from 'expo-crypto';

import { getDatabase } from './database';

export async function backupLegacyDatabase() {
  const source = await getDatabase();
  const name = 'restoapp-legacy-' + randomUUID() + '.db';
  const destination = await openDatabaseAsync(name);
  try {
    await backupDatabaseAsync({ sourceDatabase: source, destDatabase: destination });
    const check = await destination.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
    if (check?.integrity_check !== 'ok') throw new Error('SQLite backup integrity check failed.');
    return name;
  } finally {
    await destination.closeAsync();
  }
}
