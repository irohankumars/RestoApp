import type { CategoryInput, FoodInput } from '../lib/management';
import type { Scope } from './scope.repository';

export const menuWrites = {
  category({ db, restaurant }: Scope, id: string, input: CategoryInput, now: string, order: number, existing: boolean) {
    if (existing) db.runSync('UPDATE menu_categories SET name=?,description=?,is_active=?,updated_at=? WHERE restaurant_id=? AND id=?',
      input.name, input.description, +input.active, now, restaurant, id);
    else db.runSync('INSERT INTO menu_categories VALUES (?,?,?,?,?,?,?,?)',
      id, restaurant, input.name, input.description, order, +input.active, now, now);
  },
  deleteCategory({ db, restaurant }: Scope, id: string) {
    if (db.getFirstSync('SELECT 1 FROM menu_items WHERE restaurant_id=? AND category_id=?', restaurant, id)) {
      throw new Error('Move the food items in this category before deleting it.');
    }
    db.runSync('DELETE FROM menu_categories WHERE restaurant_id=? AND id=?', restaurant, id);
  },
  food({ db, restaurant, actor }: Scope, id: string, input: FoodInput, now: string, order: number, existing: boolean) {
    if (existing) db.runSync(
      'UPDATE menu_items SET category_id=?,name=?,description=?,price_paise=?,image=?,is_active=?,display_order=?,updated_at=? WHERE restaurant_id=? AND id=?',
      input.categoryId, input.name, input.description, input.pricePaise, input.image, +input.active, order, now, restaurant, id);
    else db.runSync('INSERT INTO menu_items VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, restaurant, input.categoryId, input.name, input.description, input.pricePaise, input.image, +input.active, order,
      1, now, actor, now, now);
  },
  availability({ db, restaurant, actor }: Scope, id: string, available: boolean, now: string) {
    db.runSync('UPDATE menu_items SET available=?,availability_at=?,availability_by=?,updated_at=? WHERE restaurant_id=? AND id=?',
      +available, now, actor, now, restaurant, id);
  },
};
