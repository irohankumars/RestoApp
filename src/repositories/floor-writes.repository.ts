import type { Position, TableInput } from '../lib/management';
import { nextOrder, type Scope } from './scope.repository';

export const floorWrites = {
  section({ db, restaurant }: Scope, id: string, name: string, active: boolean, order: number, now: string, existing: boolean) {
    if (existing) db.runSync('UPDATE sections SET name=?,is_active=?,updated_at=? WHERE restaurant_id=? AND id=?', name, +active, now, restaurant, id);
    else db.runSync('INSERT INTO sections VALUES (?,?,?,?,?,?,?)', id, restaurant, name, order, +active, now, now);
  },
  deleteSection({ db, restaurant }: Scope, id: string) {
    if (db.getFirstSync('SELECT 1 FROM dining_tables WHERE restaurant_id=? AND section_id=?', restaurant, id)) {
      throw new Error('Move or remove the tables in this section before deleting it.');
    }
    db.runSync('DELETE FROM sections WHERE restaurant_id=? AND id=?', restaurant, id);
  },
  table(context: Scope, id: string, input: TableInput, now: string, position: Position, existing: boolean, order: number) {
    const { db, restaurant } = context;
    const { sectionId, name, seats, active } = input;
    if (existing) db.runSync(
      'UPDATE dining_tables SET section_id=?,name=?,seats=?,is_active=?,display_order=?,x=?,y=?,updated_at=? WHERE restaurant_id=? AND id=?',
      sectionId, name, seats, +active, order, position.x, position.y, now, restaurant, id);
    else db.runSync('INSERT INTO dining_tables(id,restaurant_id,section_id,name,seats,is_active,display_order,x,y,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, restaurant, sectionId, name, seats, +active, order, position.x, position.y, now, now);
  },
  deleteTable({ db, restaurant }: Scope, id: string) {
    db.runSync('DELETE FROM dining_tables WHERE restaurant_id=? AND id=?', restaurant, id);
  },
  position({ db, restaurant }: Scope, section: string, id: string, position: Position, now: string) {
    const result = db.runSync('UPDATE dining_tables SET x=?,y=?,updated_at=? WHERE restaurant_id=? AND section_id=? AND id=?',
      position.x, position.y, now, restaurant, section, id);
    if (!result.changes) throw new Error('A table moved to another section. Reopen the layout and try again.');
  },
  positions({ db, restaurant }: Scope, section: string) {
    return db.getAllSync<Position>('SELECT x,y FROM dining_tables WHERE restaurant_id=? AND section_id=?', restaurant, section);
  },
  tableOrder(context: Scope, section: string) {
    return nextOrder(context, 'dining_tables', { field: 'section_id', id: section });
  },
};
