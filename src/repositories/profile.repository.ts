import type { Restaurant, RestaurantInput } from '../lib/workspace';
import type { Scope } from './scope.repository';

export const profileRepository = {
  get({ db, restaurant }: Scope) {
    const result = db.getFirstSync<Restaurant>('SELECT id,name,restaurant_type,phone,address,timezone,logo FROM restaurants WHERE id=?', restaurant);
    if (!result) throw new Error('Restaurant could not be found.');
    return result;
  },
  update({ db, restaurant }: Scope, input: RestaurantInput & { timezone: string; logo: string | null }) {
    db.runSync('UPDATE restaurants SET name=?,restaurant_type=?,phone=?,address=?,timezone=?,logo=? WHERE id=?',
      input.name, input.type, input.phone || null, input.address || null, input.timezone, input.logo, restaurant);
  },
};

