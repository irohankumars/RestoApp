import { getDatabase } from '../database/database';

export async function imageIsReferenced(name: string) {
  const db = await getDatabase();
  return !!db.getFirstSync(
    'SELECT 1 FROM restaurants WHERE logo=? UNION ALL SELECT 1 FROM menu_items WHERE image=? LIMIT 1', name, name,
  );
}
