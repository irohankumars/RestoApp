import type { Category, Food } from '../lib/management';
import type { Scope } from './scope.repository';

export const menuRepository = {
  categories({ db, restaurant }: Scope) {
    return db.getAllSync<Category>('SELECT * FROM menu_categories WHERE restaurant_id=? ORDER BY display_order,id', restaurant);
  },
  foods({ db, restaurant }: Scope) {
    return db.getAllSync<Food>(
      `SELECT i.*,c.is_active category_active FROM menu_items i JOIN menu_categories c ON c.id=i.category_id AND c.restaurant_id=i.restaurant_id
       WHERE i.restaurant_id=? ORDER BY c.display_order,i.display_order,i.id`, restaurant,
    );
  },
};
