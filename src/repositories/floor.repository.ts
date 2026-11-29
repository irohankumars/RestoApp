import type { DiningTable, Employee, Section } from '../lib/management';
import type { Scope } from './scope.repository';

export const floorRepository = {
  sections({ db, restaurant }: Scope) {
    return db.getAllSync<Section>('SELECT id,name,is_active,display_order FROM sections WHERE restaurant_id=? ORDER BY display_order,id', restaurant);
  },
  tables({ db, restaurant }: Scope) {
    return db.getAllSync<DiningTable>(
      `SELECT t.id,t.section_id,t.name,t.seats,t.is_active,t.display_order,t.x,t.y,s.is_active section_active FROM dining_tables t JOIN sections s ON s.id=t.section_id AND s.restaurant_id=t.restaurant_id
       WHERE t.restaurant_id=? ORDER BY s.display_order,t.display_order,t.id`, restaurant,
    );
  },
  employee({ db, restaurant }: Scope, userId: string) {
    const row = db.getFirstSync<Employee>(
      `SELECT m.id,m.user_id,m.role,m.is_active,a.full_name,a.email FROM restaurant_members m
       JOIN accounts a ON a.id=m.user_id WHERE m.restaurant_id=? AND m.user_id=?`, restaurant, userId,
    );
    if (!row) throw new Error('This employee does not belong to your restaurant.');
    return row;
  },
  employees({ db, restaurant }: Scope) {
    return db.getAllSync<Employee>(
      `SELECT m.id,m.user_id,m.role,m.is_active,a.full_name,a.email FROM restaurant_members m
       JOIN accounts a ON a.id=m.user_id WHERE m.restaurant_id=? ORDER BY a.full_name COLLATE NOCASE,m.user_id`, restaurant,
    );
  },
};
