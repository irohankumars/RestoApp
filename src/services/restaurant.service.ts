import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import type { Restaurant, RestaurantInput, Workspace } from '../lib/workspace';
import { profileRepository } from '../repositories/profile.repository';
import { restaurantRepository } from '../repositories/restaurant.repository';
import { ownerTransaction, readScope } from '../repositories/scope.repository';
import { recordActivity } from './activity.service';
import { authService } from './auth.service';
import { imageReference, name, validate } from './validation';

export type RestaurantProfileInput = RestaurantInput & { timezone: string; logo: string | null };

export interface RestaurantService {
  workspace(userId: string): Promise<Workspace>;
  create(input: RestaurantInput): Promise<void>;
  profile(): Promise<Restaurant>;
  update(input: RestaurantProfileInput): Promise<string | null>;
}

const base = z.object({
  name, type: z.string().trim().min(2).max(60),
  phone: z.string().trim().max(30).refine((value) => !value || (/^[+\d(). -]+$/.test(value) && /\d/.test(value)), 'Enter a valid contact number.'),
  address: z.string().trim().max(250),
});

function validTimezone(zone: string) {
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; }
}
const profileInput = base.extend({
  timezone: z.string().trim().min(1).refine(validTimezone, 'Enter a valid timezone, for example Asia/Kolkata.'),
  logo: imageReference,
});

export const restaurantService: RestaurantService = {
  async workspace(userId) {
    const session = await authService.restore();
    if (session?.userId !== userId) throw new Error('This account does not have access to that workspace.');
    return restaurantRepository.workspace(userId);
  },
  async create(input) {
    const session = await authService.restore();
    if (!session) throw new Error('Sign in to create a workspace.');
    await restaurantRepository.create(session.userId, randomUUID(), validate(base, input));
  },
  profile: () => readScope(profileRepository.get),
  update: (values) => ownerTransaction((context) => {
    const input = validate(profileInput, values);
    const previous = profileRepository.get(context);
    profileRepository.update(context, input);
    recordActivity(context, 'updated', 'restaurant', context.restaurant, { name: input.name, timezone: input.timezone, logoChanged: input.logo !== previous.logo });
    return previous.logo !== input.logo ? previous.logo : null;
  }),
};

