import { z } from 'zod';
import type { PlanDocument } from '../openplan3d/document';

export const kinds = ['rectangle', 'wall', 'circle', 'text', 'table', 'chair', 'sofa', 'kitchen', 'washroom', 'handwash', 'counter', 'door', 'window'] as const;
const object = z.object({
  id: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/), kind: z.enum(kinds), x: z.number().finite(), y: z.number().finite(),
  width: z.number().positive(), height: z.number().positive(), rotation: z.number().finite(),
  label: z.string().max(150), seats: z.number().int().min(0).max(100),
  chairScale: z.literal(3).optional(),
});
const draft = z.object({ version: z.literal(1), objects: z.array(object).refine(
  (objects) => new Set(objects.map(({ id }) => id)).size === objects.length, 'Duplicate object IDs',
) });
export type EditorObject = z.infer<typeof object>;
export type Point = { x: number; y: number };
export type Kind = EditorObject['kind'];

export function chairDepth(item: EditorObject, row = Math.ceil(item.seats / 2)) {
  return item.kind === 'table' ? Math.min(.45 * (item.chairScale ?? 1), item.width / (row + 1), item.height / 2) : 0;
}

export function restore(document?: PlanDocument) {
  const layer = document?.project.floors[0].editorDraft;
  return layer === undefined ? [] : draft.parse(layer).objects;
}

export function restorePublished(document?: PlanDocument): EditorObject[] {
  if (!document) return [];
  const level = document.project.floors[0];
  const current = restore(document);
  const currentIds = new Set(current.map((item) => item.id));
  return [
    ...level.walls.map((wall): EditorObject => ({
      id: wall.id, kind: 'wall', x: (wall.start.x + wall.end.x) / 200, y: (wall.start.y + wall.end.y) / 200,
      width: Math.max(.01, Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) / 100),
      height: wall.thickness / 100,
      rotation: Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x) * 180 / Math.PI, label: '', seats: 0,
    })),
    ...level.furniture.flatMap((item): EditorObject[] => {
      if (item.editorOperational === true || currentIds.has(item.id)) return [];
      const kind = item.catalogId.startsWith('dining_table') ? 'table' : kinds.find((value) => value === item.catalogId);
      return kind ? [{ id: item.id, kind, x: item.position.x / 100, y: item.position.y / 100,
        width: (item.width ?? 100) / 100, height: (item.depth ?? 75) / 100, rotation: item.rotation, label: '',
        seats: kind === 'table' ? 4 : 0 }] : [];
    }),
    ...current,
  ];
}

export function serialize(base: PlanDocument | undefined, objects: EditorObject[], id: () => string): PlanDocument {
  const date = new Date().toISOString();
  const level = base?.project.floors[0] ?? { id: id(), walls: [], rooms: [], furniture: [], stairs: [], doors: [], windows: [] };
  const project = base?.project ?? { id: id(), activeFloorId: level.id, name: 'Floor Plan', createdAt: date };
  return { ...base, tables: base?.tables ?? {}, sections: base?.sections ?? {},
    project: { ...project, updatedAt: date, floors: [{ ...level, editorDraft: draft.parse({ version: 1, objects }) }] } };
}

export function preparePublication(document: PlanDocument, sectionId: string | undefined, existingNames: string[]) {
  const level = document.project.floors[0];
  const tables = { ...document.tables };
  const newTables = { ...document.newTables };
  const objects = restore(document);
  const ids = new Set(objects.filter((item) => item.kind === 'table').map((item) => item.id));
  const names = new Set(existingNames.map((name) => name.toLowerCase()));
  for (const item of level.furniture) {
    if (item.editorOperational === true && !ids.has(item.id)) {
      delete tables[item.id];
      delete newTables[item.id];
    }
  }
  const furniture = level.furniture.filter((item) => item.editorOperational !== true);
  for (const item of objects) {
    if (item.kind !== 'table') continue;
    furniture.push({ id: item.id, catalogId: 'dining_table', editorOperational: true,
      position: { x: item.x * 100, y: item.y * 100 }, width: item.width * 100, depth: item.height * 100,
      rotation: item.rotation, scale: { x: 1, y: 1, z: 1 } });
    if (tables[item.id] || newTables[item.id]) continue;
    if (!sectionId) throw new Error('Add an active restaurant section before publishing dining tables.');
    const base = item.label.trim().slice(0, 90) || 'Table';
    let name = base;
    for (let suffix = 2; names.has(name.toLowerCase()); suffix++) name = base + ' ' + suffix;
    names.add(name.toLowerCase());
    newTables[item.id] = { id: item.id, name, seats: item.seats, sectionId };
  }
  return { ...document, tables, newTables, project: { ...document.project, floors: [{ ...level, furniture }] } } satisfies PlanDocument;
}

export function localPoint(item: EditorObject, point: Point) {
  const angle = -item.rotation * Math.PI / 180;
  const x = point.x - item.x, y = point.y - item.y;
  return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) };
}

export function hit(item: EditorObject, point: Point, tolerance: number) {
  const { x, y } = localPoint(item, point);
  const w = item.width / 2 + tolerance, h = item.height / 2 + tolerance;
  return item.kind === 'circle' ? (x / w) ** 2 + (y / h) ** 2 <= 1 : Math.abs(x) <= w && Math.abs(y) <= h;
}

export function placement(center: Point, objects: EditorObject[], width: number, height: number, viewport: {
  left: number; top: number; right: number; bottom: number;
}) {
  const occupied = (point: Point) => objects.some((item) =>
    item.kind !== 'rectangle' && item.kind !== 'circle' &&
    Math.abs(item.x - point.x) < (item.width + width) / 2 + .15 &&
    Math.abs(item.y - point.y) < (item.height + height) / 2 + .15);
  const fits = ({ x, y }: Point) => x - width / 2 >= viewport.left && x + width / 2 <= viewport.right &&
    y - height / 2 >= viewport.top && y + height / 2 <= viewport.bottom;
  if (fits(center) && !occupied(center)) return center;
  for (let ring = 1; ring <= 8; ring++) {
    for (let row = -ring; row <= ring; row++) {
      for (let column = -ring; column <= ring; column++) {
        if (Math.max(Math.abs(row), Math.abs(column)) !== ring) continue;
        const candidate = { x: center.x + column * (width + .25), y: center.y + row * (height + .25) };
        if (fits(candidate) && !occupied(candidate)) return candidate;
      }
    }
  }
  return center;
}

export function snapWall(point: Point, objects: EditorObject[], tolerance: number) {
  let best = point;
  for (const item of objects) {
    if (item.kind !== 'wall') continue;
    const angle = item.rotation * Math.PI / 180;
    for (const direction of [-1, 1]) {
      const distance = item.width / 2 * direction;
      const endpoint = { x: item.x + Math.cos(angle) * distance, y: item.y + Math.sin(angle) * distance };
      const gap = Math.hypot(endpoint.x - point.x, endpoint.y - point.y);
      if (gap < tolerance) { best = endpoint; tolerance = gap; }
    }
  }
  return best;
}

export function construct(item: EditorObject, start: Point, end: Point): EditorObject {
  const dx = end.x - start.x, dy = end.y - start.y;
  const width = Math.max(.01, Math.hypot(dx, dy));
  return { ...item, x: (start.x + end.x) / 2, y: (start.y + end.y) / 2,
    width: item.kind === 'rectangle' ? Math.max(.01, Math.abs(dx)) : width,
    height: item.kind === 'wall' ? item.height : item.kind === 'circle' ? width : Math.max(.01, Math.abs(dy)),
    rotation: item.kind === 'wall' ? Math.atan2(dy, dx) * 180 / Math.PI : 0 };
}
