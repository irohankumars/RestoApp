import type { Food } from './management';

type FoodStatus = 'available' | 'unavailable' | 'inactive';
type FoodFilters = { search?: string; category?: string; status?: FoodStatus };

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
