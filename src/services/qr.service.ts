import { randomUUID } from 'expo-crypto';

import { menuRepository } from '../repositories/menu.repository';
import { qrRepository } from '../repositories/qr.repository';
import { ownerTransaction, readScope } from '../repositories/scope.repository';
import { recordActivity } from './activity.service';

export const qrCodeService = {
  getOrCreate: () => ownerTransaction((context) => {
    const existing = qrRepository.code(context);
    if (existing) return existing;
    const code = { id: randomUUID(), token: randomUUID(), updated_at: new Date().toISOString() };
    qrRepository.insert(context, code);
    recordActivity(context, 'qr_generated', 'restaurant', context.restaurant);
    return code;
  }),
};

export const customerMenuService = {
  menu: (token: string) => readScope((context) => {
    if (qrRepository.code(context)?.token !== token || !token) throw new Error('This local menu identifier is unavailable.');
    return { restaurant: qrRepository.branding(context),
      categories: menuRepository.categories(context).filter((category) => !!category.is_active),
      foods: menuRepository.foods(context).filter((food) => food.is_active && food.category_active)
        .map(({ id, category_id, name, description, price_paise, image, available }) =>
          ({ id, category_id, name, description, price_paise, image, available })) };
  }),
};
