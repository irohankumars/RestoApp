import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import type { DiningTable, Employee, Position, Section, TableInput } from '../lib/management';
import { operationsRepository } from '../repositories/operations.repository';
import { floorRepository } from '../repositories/floor.repository';
import { floorWrites } from '../repositories/floor-writes.repository';
import { find, nextOrder, ownerTransaction, readScope, reorder } from '../repositories/scope.repository';
import { recordActivity } from './activity.service';
import { coordinate, name, validate } from './validation';

type Floor = { sections: Section[]; tables: DiningTable[]; employees: Employee[] };
type TableFilters = { search?: string; section?: string; active?: 'active' | 'inactive' };
export interface SectionService {
  save(id: string | null, name: string, active: boolean): Promise<void>;
  remove(id: string): Promise<void>;
  move(id: string, direction: -1 | 1): Promise<void>;
}
export interface TableService {
  floor(): Promise<Floor>;
  save(id: string | null, input: TableInput): Promise<void>;
  remove(id: string): Promise<void>;
  saveLayout(section: string, positions: Record<string, Position>): Promise<void>;
}

const tableInput = z.object({
  sectionId: z.string().min(1, 'Choose a section.'),
  name: z.string().trim().min(1, 'Enter a table name or number.').max(100),
  seats: z.number().int('Enter a whole number of seats.').min(1, 'Seat count is too small.').max(100, 'Use 100 seats or fewer.'),
  active: z.boolean(),
});

export function availableTable(table: DiningTable) {
  return !!(table.is_active && table.section_active);
}

export function filterTables(tables: DiningTable[], { search, section, active }: TableFilters) {
  const query = search?.trim().toLowerCase() ?? '';
  return tables.filter((table) => (!query || table.name.toLowerCase().includes(query))
    && (!section || table.section_id === section)
    && (!active || (active === 'active' ? !!table.is_active : !table.is_active)));
}

export const sectionService: SectionService = {
  save: (id, value, active) => ownerTransaction((context) => {
    const label = validate(name, value);
    if (id) find(context, 'sections', id);
    const key = id ?? randomUUID();
    floorWrites.section(context, key, label, active, id ? 0 : nextOrder(context, 'sections'), new Date().toISOString(), !!id);
    recordActivity(context, id ? 'updated' : 'created', 'section', key, { name: label, active });
  }),
  remove: (id) => ownerTransaction((context) => {
    find(context, 'sections', id);
    floorWrites.deleteSection(context, id);
    recordActivity(context, 'deleted', 'section', id);
  }),
  move: (id, direction) => ownerTransaction((context) => {
    if (reorder(context, 'sections', id, direction)) recordActivity(context, 'reordered', 'section', id, { direction });
  }),
};

function initialPosition(occupied: Position[]) {
  const rows = Math.max(4, Math.ceil((occupied.length + 1) / 3));
  let best = { x: 0, y: 0 };
  let largestGap = -1;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < 3; column++) {
      const position = { x: column / 2, y: row / (rows - 1) };
      const gap = occupied.reduce((nearest, other) => Math.min(nearest,
        Math.hypot((position.x - other.x) * 2, (position.y - other.y) * (rows - 1))), Infinity);
      if (gap > largestGap) {
        best = position;
        largestGap = gap;
      }
    }
  }
  return best;
}

export const tableService: TableService = {
  floor: () => readScope((context) => ({
    sections: floorRepository.sections(context), tables: floorRepository.tables(context), employees: floorRepository.employees(context),
  })),
  save: (id, values) => ownerTransaction((context) => {
    const input = validate(tableInput, values);
    find(context, 'sections', input.sectionId);
    const previous = id ? find<DiningTable>(context, 'dining_tables', id) : null;
    if (previous && operationsRepository.activeForTable(context, previous.id)
      && (previous.section_id !== input.sectionId || previous.name !== input.name || previous.seats !== input.seats
        || !!previous.is_active !== input.active)) {
      throw new Error('Close service before changing this table’s name, capacity, section, or active status.');
    }
    const same = previous?.section_id === input.sectionId;
    const order = same ? previous.display_order : floorWrites.tableOrder(context, input.sectionId);
    const position = same ? previous : initialPosition(floorWrites.positions(context, input.sectionId));
    const key = id ?? randomUUID();
    floorWrites.table(context, key, input, new Date().toISOString(), position, !!id, order);
    recordActivity(context, id ? 'updated' : 'created', 'table', key, input);
  }),
  remove: (id) => ownerTransaction((context) => {
    find(context, 'dining_tables', id);
    floorWrites.deleteTable(context, id);
    recordActivity(context, 'deleted', 'table', id);
  }),
  saveLayout: (section, input) => ownerTransaction((context) => {
    find(context, 'sections', section);
    const positions = validate(z.record(z.string(), z.object({ x: coordinate, y: coordinate })), input);
    const now = new Date().toISOString();
    Object.entries(positions).forEach(([id, position]) => floorWrites.position(context, section, id, position, now));
    recordActivity(context, 'layout_saved', 'section', section, { tables: Object.keys(positions).length });
  }),
};
