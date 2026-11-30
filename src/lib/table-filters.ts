import type { DiningTable } from './management';

type TableFilters = { search?: string; section?: string; active?: 'active' | 'inactive' };

export function filterTables(tables: DiningTable[], { search, section, active }: TableFilters) {
  const query = search?.trim().toLowerCase() ?? '';
  return tables.filter((table) => (!query || table.name.toLowerCase().includes(query))
    && (!section || table.section_id === section)
    && (!active || (active === 'active' ? !!table.is_active : !table.is_active)));
}
