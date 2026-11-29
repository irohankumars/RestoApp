import type { Restaurant } from '../lib/workspace';
import type { Scope } from './scope.repository';

export type RestaurantQr = { id: string; token: string; updated_at: string };

export const qrRepository = {
  code({ db, restaurant }: Scope): RestaurantQr | null {
    return db.getFirstSync<RestaurantQr>('SELECT id,token,updated_at FROM restaurant_qr WHERE restaurant_id=?', restaurant);
  },
  insert({ db, restaurant }: Scope, code: RestaurantQr) {
    db.runSync('INSERT INTO restaurant_qr (restaurant_id,id,token,updated_at) VALUES (?,?,?,?)',
      restaurant, code.id, code.token, code.updated_at);
  },
  branding({ db, restaurant }: Scope) {
    const row = db.getFirstSync<Pick<Restaurant, 'name' | 'logo'>>('SELECT name,logo FROM restaurants WHERE id=?', restaurant);
    if (!row) throw new Error('This menu is unavailable.');
    return row;
  },
};
