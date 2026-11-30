import { remoteAuth, requireRemoteSession } from '../lib/remote-session';
import type { Category, CategoryInput, Food, FoodInput } from '../lib/management';

export const dietaryLabels = { veg: 'Vegetarian', 'non-veg': 'Non-Vegetarian', egg: 'Egg', vegan: 'Vegan', jain: 'Jain' };
export type Dietary = keyof typeof dietaryLabels;
export type MenuFood = Food & { dietary: Dietary | null };

async function run(action: string, id: string | null = null, values: object = {}) {
  const session = await requireRemoteSession();
  const client = remoteAuth();
  const membership = (await client.workspace(session)).membership;
  if (membership?.role !== 'owner') throw new Error('Active owner membership required.');
  return client.manageMenu(session, membership.restaurant.id, action, id, values);
}

export const remoteMenuService = {
  async list() { return await run('list') as { categories: Category[]; foods: MenuFood[] }; },
  saveCategory: (id: string | null, input: CategoryInput) => run('category', id, input),
  removeCategory: (id: string) => run('remove-category', id),
  moveCategory: (id: string, direction: -1 | 1) => run('move-category', id, { direction }),
  saveFood: (id: string | null, input: FoodInput & { dietary: Dietary }) => run('food', id, input),
  removeFood: (id: string) => run('remove-food', id),
  moveFood: (id: string, direction: -1 | 1) => run('move-food', id, { direction }),
  setAvailability: (id: string, available: boolean) => run('availability', id, { available }),
};
