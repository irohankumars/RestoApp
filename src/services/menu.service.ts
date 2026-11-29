import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import type { Category, CategoryInput, Food, FoodInput } from '../lib/management';
import { menuRepository } from '../repositories/menu.repository';
import { menuWrites } from '../repositories/menu-writes.repository';
import { find, nextOrder, ownerTransaction, readScope, reorder } from '../repositories/scope.repository';
import { recordActivity } from './activity.service';
import { description, imageReference, name, validate } from './validation';

export type FoodStatus = 'available' | 'unavailable' | 'inactive';
type FoodFilters = { search?: string; category?: string; status?: FoodStatus };

export interface MenuService {
  list(): Promise<{ categories: Category[]; foods: Food[] }>;
  saveCategory(id: string | null, input: CategoryInput): Promise<void>;
  removeCategory(id: string): Promise<void>;
  moveCategory(id: string, direction: -1 | 1): Promise<void>;
  saveFood(id: string | null, input: FoodInput): Promise<string | null>;
  moveFood(id: string, direction: -1 | 1): Promise<void>;
  setAvailability(id: string, available: boolean): Promise<void>;
}

const categoryInput = z.object({ name, description, active: z.boolean() });
const foodInput = categoryInput.extend({
  categoryId: z.string().min(1, 'Choose a category.'),
  pricePaise: z.number().int().min(0).max(999999999),
  image: imageReference,
});

export function foodStatus(food: Food): FoodStatus {
  if (!food.is_active || !food.category_active) return 'inactive';
  return food.available ? 'available' : 'unavailable';
}

export function filterFoods(foods: Food[], { search, category, status }: FoodFilters) {
  const query = search?.trim().toLowerCase() ?? '';
  return foods.filter((food) => (!query || food.name.toLowerCase().includes(query) || food.description.toLowerCase().includes(query))
    && (!category || food.category_id === category) && (!status || foodStatus(food) === status));
}

export function parsePrice(value: string) {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error('Enter a price in INR with up to two decimal places.');
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function formatPrice(paise: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
}

export const menuService: MenuService = {
  list: () => readScope((context) => ({ categories: menuRepository.categories(context), foods: menuRepository.foods(context) })),
  saveCategory: (id, values) => ownerTransaction((context) => {
    if (id) find(context, 'menu_categories', id);
    const input = validate(categoryInput, values);
    const key = id ?? randomUUID();
    menuWrites.category(context, key, input, new Date().toISOString(), id ? 0 : nextOrder(context, 'menu_categories'), !!id);
    recordActivity(context, id ? 'updated' : 'created', 'category', key, { name: input.name, active: input.active });
  }),
  removeCategory: (id) => ownerTransaction((context) => {
    find(context, 'menu_categories', id);
    menuWrites.deleteCategory(context, id);
    recordActivity(context, 'deleted', 'category', id);
  }),
  moveCategory: (id, direction) => ownerTransaction((context) => {
    if (reorder(context, 'menu_categories', id, direction)) recordActivity(context, 'reordered', 'category', id, { direction });
  }),
  saveFood: (id, values) => ownerTransaction((context) => {
    const input = validate(foodInput, values);
    find(context, 'menu_categories', input.categoryId);
    const previous = id ? find<Food>(context, 'menu_items', id) : null;
    const order = previous?.category_id === input.categoryId ? previous.display_order
      : nextOrder(context, 'menu_items', { field: 'category_id', id: input.categoryId });
    const key = id ?? randomUUID();
    menuWrites.food(context, key, input, new Date().toISOString(), order, !!id);
    recordActivity(context, id ? 'updated' : 'created', 'food', key, { name: input.name, category: input.categoryId, active: input.active });
    if (previous && previous.price_paise !== input.pricePaise) {
      recordActivity(context, 'price_updated', 'food', key, { from: previous.price_paise, to: input.pricePaise });
    }
    return previous && previous.image !== input.image ? previous.image : null;
  }),
  moveFood: (id, direction) => ownerTransaction((context) => {
    if (reorder(context, 'menu_items', id, direction, 'category_id')) recordActivity(context, 'reordered', 'food', id, { direction });
  }),
  setAvailability: (id, available) => ownerTransaction((context) => {
    const item = find<Food>(context, 'menu_items', id);
    const category = find<Category>(context, 'menu_categories', item.category_id);
    if (!item.is_active || !category.is_active) throw new Error('Reactivate the item and its category before changing availability.');
    if (!!item.available === available) return;
    menuWrites.availability(context, id, available, new Date().toISOString());
    recordActivity(context, 'availability_changed', 'food', id, { from: !!item.available, to: available });
  }),
};

