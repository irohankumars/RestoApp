import { ownerTransaction, readScope } from '../repositories/scope.repository';

type OperatingHours = { opens_at: string; closes_at: string };

export const operatingHoursService = {
  read: () => readScope(({ db, restaurant }) => db.getFirstSync<OperatingHours>(
    'SELECT opens_at, closes_at FROM restaurant_operating_hours WHERE restaurant_id = ?', restaurant,
  )),
  save: (opensAt: string, closesAt: string) => ownerTransaction(({ db, restaurant }) => {
    const opens = opensAt.trim();
    const closes = closesAt.trim();
    if (!opens && !closes) {
      db.runSync('DELETE FROM restaurant_operating_hours WHERE restaurant_id = ?', restaurant);
      return;
    }
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!time.test(opens) || !time.test(closes)) throw new Error('Enter both times in 24-hour HH:MM format.');
    if (opens === closes) throw new Error('Opening and closing times must differ.');
    db.runSync(`INSERT INTO restaurant_operating_hours (restaurant_id, opens_at, closes_at) VALUES (?, ?, ?)
      ON CONFLICT (restaurant_id) DO UPDATE SET opens_at = excluded.opens_at, closes_at = excluded.closes_at`,
    restaurant, opens, closes);
  }),
};
