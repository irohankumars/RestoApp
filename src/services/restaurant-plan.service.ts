import { randomUUID } from 'expo-crypto';

import { planDocument, type PlanDocument } from '../features/openplan3d/document';
import { floorRepository } from '../repositories/floor.repository';
import { floorWrites } from '../repositories/floor-writes.repository';
import { operationsRepository } from '../repositories/operations.repository';
import { ownerTransaction, readScope, type Scope } from '../repositories/scope.repository';

type State = 'draft' | 'published';
const version = (scope: Scope, status: State) => {
  const row = scope.db.getFirstSync<{ id: string; document: string }>(
    'SELECT id,document FROM restaurant_plan_documents WHERE restaurant_id=? AND status=?', scope.restaurant, status,
  );
  return row && { id: row.id, document: planDocument.parse(JSON.parse(row.document)) };
};

function save(scope: Scope, state: State, input: PlanDocument, expected: string | null) {
  const doc = planDocument.parse(input);
  if ((version(scope, 'draft')?.id ?? null) !== expected) throw new Error('The draft has changed. Reopen the editor.');
  const tables = new Set(floorRepository.tables(scope).map((table) => table.id));
  const sections = new Set(floorRepository.sections(scope).map((section) => section.id));
  const linked = new Set(Object.values(doc.tables));
  if ([...linked].some((id) => !tables.has(id))) throw new Error('A linked table is unavailable in this restaurant.');
  if (Object.values(doc.sections).some((id) => !sections.has(id))) throw new Error('A linked section is unavailable in this restaurant.');
  const pending = Object.entries(doc.newTables ?? {});
  if (pending.some(([, table]) => !sections.has(table.sectionId) || tables.has(table.id))) throw new Error('A new table has an invalid section or is already configured.');
  if (state === 'published') {
    const current = version(scope, 'published');
    for (const id of Object.values(current?.document.tables ?? {})) {
      if (!linked.has(id) && operationsRepository.activeForTable(scope, id)) {
        throw new Error('Close service before removing an active table from the published plan.');
      }
    }
    const names = new Set(floorRepository.tables(scope).map((table) => table.name.toLowerCase()));
    for (const [object, table] of pending) {
      const name = table.name.toLowerCase();
      if (names.has(name)) throw new Error('Table name is already in use: ' + table.name);
      names.add(name);
      floorWrites.table(scope, table.id, { sectionId: table.sectionId, name: table.name, seats: table.seats, active: true },
        new Date().toISOString(), { x: 0.5, y: 0.5 }, false, floorWrites.tableOrder(scope, table.sectionId));
      doc.tables[object] = table.id;
    }
    delete doc.newTables;
  }
  const id = randomUUID();
  scope.db.runSync(
    'INSERT INTO restaurant_plan_documents(restaurant_id,status,id,document) VALUES (?,?,?,?) ON CONFLICT(restaurant_id,status) DO UPDATE SET id=excluded.id,document=excluded.document',
    scope.restaurant, state, id, JSON.stringify(doc),
  );
  if (state === 'published') scope.db.runSync(
    "DELETE FROM restaurant_plan_documents WHERE restaurant_id=? AND status='draft'", scope.restaurant,
  );
  return id;
}

export const restaurantPlanService = {
  published: () => readScope((scope) => version(scope, 'published'), 'staff'),
  editor: () => readScope((scope) => ({
    draft: version(scope, 'draft'),
    published: version(scope, 'published'),
    sections: floorRepository.sections(scope),
    tables: floorRepository.tables(scope),
  })),
  saveDraft: (input: PlanDocument, expected: string | null) => ownerTransaction((scope) => save(scope, 'draft', input, expected)),
  publish: (input: PlanDocument, expected: string | null) => ownerTransaction((scope) => save(scope, 'published', input, expected)),
};
