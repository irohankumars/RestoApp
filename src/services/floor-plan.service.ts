import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import {
  constrainElement, emptyLayout, referenceKinds, tableShapes, type FloorElement, type Layout, type LayoutVersion, type SharedTable,
} from '../lib/floor-plan';
import type { DiningTable, Section } from '../lib/management';
import { floorPlanRepository as repo } from '../repositories/floor-plan.repository';
import { floorRepository } from '../repositories/floor.repository';
import { floorWrites } from '../repositories/floor-writes.repository';
import { operationsRepository } from '../repositories/operations.repository';
import { find, ownerTransaction, readScope, type Scope } from '../repositories/scope.repository';
import { recordActivity } from './activity.service';
import { sharedLiveTables } from './operations.service';
import { coordinate, validate } from './validation';

type LivePlan = { sections: Section[]; layouts: Record<string, LayoutVersion | null>; tables: SharedTable[] };
type EditorState = { draft: LayoutVersion | null; published: LayoutVersion | null; tables: DiningTable[] };
export interface FloorPlanService {
  live(): Promise<LivePlan>;
  sections(): Promise<Section[]>;
  editor(section: string): Promise<EditorState>;
  saveDraft(section: string, layout: Layout, expected: string | null): Promise<string>;
  publish(section: string, layout: Layout, expected: string | null): Promise<string>;
}

const layoutSchema = z.object({
  width: z.number().int().min(480).max(4800), height: z.number().int().min(400).max(4800),
  elements: z.array(z.object({
    id: z.string().min(1).max(100), kind: z.enum(['table', ...referenceKinds]), tableKey: z.string().nullable(),
    label: z.string().trim().min(1, 'Every component needs a label.').max(100),
    seats: z.number().int().min(0).max(100), shape: z.enum(tableShapes),
    x: coordinate, y: coordinate, width: z.number().int().min(48).max(540), height: z.number().int().min(48).max(540),
    rotation: z.number().int().min(0).max(359),
  })).max(400),
});

function checkedLayout(context: Scope, input: Layout) {
  const layout = validate(layoutSchema, input);
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const element of layout.elements) {
    if (ids.has(element.id)) throw new Error('A component occurs more than once.');
    ids.add(element.id);
    if (element.kind === 'table') {
      if (!element.tableKey || keys.has(element.tableKey) || !element.seats) throw new Error('Each table needs a unique identity and at least one seat.');
      keys.add(element.tableKey);
    } else if (element.tableKey || element.seats) {
      throw new Error('Reference components cannot be linked to restaurant tables.');
    }
  }
  return { ...layout, elements: layout.elements.map((element) => constrainElement(element, layout)) };
}

function synchronizeTables(context: Scope, section: string, layout: Layout, previous: LayoutVersion | null, now: string) {
  const configured = new Map(floorRepository.tables(context).map((table) => [table.id, table]));
  const placements = new Set(layout.elements.map((element) => element.tableKey));
  for (const element of previous?.elements ?? []) {
    if (element.tableKey && !placements.has(element.tableKey) && operationsRepository.activeForTable(context, element.tableKey)) {
      throw new Error('Close service at ' + element.label + ' before removing it from the published layout.');
    }
  }

  const previousElements = new Map(previous?.elements.map((element) => [element.tableKey, element]));
  const moved = new Map<string, Set<string>>();
  for (const element of layout.elements) {
    if (element.kind !== 'table' || !element.tableKey) continue;
    const existing = configured.get(element.tableKey);
    const former = previousElements.get(element.tableKey);
    if (former && !existing) throw new Error('Remove the placement for the deleted table ' + element.label + ' before publishing.');
    if (former && existing) {
      if (element.label === former.label) element.label = existing.name;
      if (element.seats === former.seats) element.seats = existing.seats;
    }
    if (existing && operationsRepository.activeForTable(context, existing.id)
      && (existing.section_id !== section || existing.name !== element.label || existing.seats !== element.seats)) {
      throw new Error('Close service at ' + existing.name + ' before changing its name, capacity, or section.');
    }
    if (existing && existing.section_id !== section) {
      const group = moved.get(existing.section_id) ?? new Set<string>();
      group.add(existing.id);
      moved.set(existing.section_id, group);
    }
    floorWrites.table(context, element.tableKey, { sectionId: section, name: element.label, seats: element.seats,
      active: existing ? !!existing.is_active : true }, now, { x: element.x, y: element.y }, !!existing,
    existing?.section_id === section ? existing.display_order : floorWrites.tableOrder(context, section));
  }
  for (const [source, keys] of moved) {
    const published = repo.version(context, source, 'published');
    if (!published) continue;
    repo.write(context, source, randomUUID(), 'published', {
      ...published, elements: published.elements.filter((element) => !element.tableKey || !keys.has(element.tableKey)),
    }, now);
    recordActivity(context, 'layout_published', 'section', source, { movedTables: keys.size });
  }
}

function assertDraft(context: Scope, section: string, expected: string | null) {
  find(context, 'sections', section);
  if ((repo.version(context, section, 'draft')?.id ?? null) !== expected) {
    throw new Error('The saved draft changed. Reopen this section before saving.');
  }
}

export const floorPlanService: FloorPlanService = {
  live: () => readScope((context) => {
    const sections = floorRepository.sections(context);
    return { sections, layouts: Object.fromEntries(sections.map((section) => [section.id, repo.version(context, section.id, 'published')])),
      tables: sharedLiveTables(context) };
  }, 'staff'),
  sections: () => readScope(floorRepository.sections),
  editor: (section) => readScope((context) => {
    find(context, 'sections', section);
    return { draft: repo.version(context, section, 'draft'), published: repo.version(context, section, 'published'),
      tables: floorRepository.tables(context) };
  }),
  saveDraft: (section, input, expected) => ownerTransaction((context) => {
    assertDraft(context, section, expected);
    const layout = checkedLayout(context, input);
    const id = randomUUID();
    const created = repo.write(context, section, id, 'draft', layout, new Date().toISOString());
    recordActivity(context, created ? 'layout_created' : 'layout_modified', 'section', section, { elements: layout.elements.length });
    return id;
  }),
  publish: (section, input, expected) => ownerTransaction((context) => {
    assertDraft(context, section, expected);
    const layout = checkedLayout(context, input);
    const now = new Date().toISOString();
    synchronizeTables(context, section, layout, repo.version(context, section, 'published'), now);
    const id = randomUUID();
    repo.write(context, section, id, 'published', layout, now);
    repo.clearDraft(context, section);
    recordActivity(context, 'layout_published', 'section', section, { elements: layout.elements.length });
    return id;
  }),
};

export function createFloorElement(kind: FloorElement['kind'], label: string, seats: number = 4): FloorElement {
  return { id: randomUUID(), kind, tableKey: kind === 'table' ? randomUUID() : null, label, seats: kind === 'table' ? seats : 0,
    shape: 'rectangle', x: 0.5, y: 0.5, width: kind === 'table' ? 144 : 174,
    height: kind === 'table' ? 112 : 94, rotation: 0 };
}

export function duplicateFloorElement(element: FloorElement, layout: Layout = emptyLayout) {
  return constrainElement({ ...element, id: randomUUID(), tableKey: element.kind === 'table' ? randomUUID() : null,
    label: (element.label.slice(0, 89) + ' copy'), x: Math.min(1, element.x + 0.06), y: Math.min(1, element.y + 0.06) }, layout);
}
