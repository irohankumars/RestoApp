import type { Role } from './workspace';

export type Active = 0 | 1;
export type Section = { id: string; name: string; is_active: Active; display_order: number };
export type Position = { x: number; y: number };
export type DiningTable = Section & Position & { section_id: string; seats: number; section_active: Active };
export type Employee = { id: string; user_id: string; full_name: string; email: string; role: Role; is_active: Active };
export type Category = Section & { description: string };
export type Food = Section & {
  category_id: string; description: string; price_paise: number; image: string | null;
  available: Active; category_active: Active; availability_at: string; availability_by: string;
};
export type Activity = { id: string; actor_id: string; action: string; entity: string; entity_id: string; changes: string; created_at: string };
export type TableInput = { sectionId: string; name: string; seats: number; active: boolean };
export type CategoryInput = { name: string; description: string; active: boolean };
export type FoodInput = { categoryId: string; name: string; description: string; pricePaise: number; image: string | null; active: boolean };
export type EmployeeInput = { name: string; email: string; role: Role; password?: string };
