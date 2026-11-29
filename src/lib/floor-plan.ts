import type { LiveTable } from './operations';

export const referenceKinds = ['kitchen', 'handwash', 'entrance', 'exit', 'restroom', 'reception', 'counter', 'waiting', 'area'] as const;
export const tableSeats = [1, 2, 3, 4, 5, 6, 8] as const;
export const tableShapes = ['round', 'square', 'rectangle'] as const;
export type Shape = typeof tableShapes[number];
export type ReferenceKind = typeof referenceKinds[number];
export type ElementKind = 'table' | ReferenceKind;

export type FloorElement = {
  id: string; kind: ElementKind; tableKey: string | null; label: string; seats: number;
  shape: Shape; x: number; y: number; width: number; height: number; rotation: number;
};
export type Layout = { width: number; height: number; elements: FloorElement[] };
export type LayoutVersion = Layout & { id: string; modified_at: string; published_at: string | null };
export type SharedTable = LiveTable & { serverName: string | null; canManage: boolean };

export const emptyLayout: Layout = { width: 960, height: 720, elements: [] };

export function elementBounds(e: FloorElement) {
  const angle = e.rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return { x: (cos * e.width + sin * e.height) / 2, y: (sin * e.width + cos * e.height) / 2 };
}

export function constrainElement(element: FloorElement, layout: Pick<Layout,'width'|'height'>): FloorElement {
  const extents = elementBounds(element);
  const scale = Math.min(1, layout.width / (extents.x * 2), layout.height / (extents.y * 2));
  const xLimit = extents.x * scale / layout.width;
  const yLimit = extents.y * scale / layout.height;
  return { ...element, width: Math.max(48, Math.floor(element.width * scale)), height: Math.max(48, Math.floor(element.height * scale)),
    x: Math.min(1 - xLimit, Math.max(xLimit, element.x)), y: Math.min(1 - yLimit, Math.max(yLimit, element.y)) };
}

export function significantOverlap(layout: Layout) {
  return layout.elements.some((element, index) => {
    const a = elementBounds(element);
    return layout.elements.slice(index + 1).some((other) => {
      const b = elementBounds(other);
      return Math.abs(element.x - other.x) * layout.width < (a.x + b.x) * 0.68
        && Math.abs(element.y - other.y) * layout.height < (a.y + b.y) * 0.68;
    });
  });
}

export type UndoHistory = { past: Layout[]; present: Layout; future: Layout[] };
export function revise(history: UndoHistory, present: Layout): UndoHistory {
  return { past: [...history.past.slice(-39), history.present], present, future: [] };
}
export function undoLayout(history: UndoHistory): UndoHistory {
  const previous = history.past.at(-1);
  return previous ? { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] } : history;
}
export function redoLayout(history: UndoHistory): UndoHistory {
  const next = history.future[0];
  return next ? { past: [...history.past, history.present], present: next, future: history.future.slice(1) } : history;
}

export function liveStatus(table: SharedTable) {
  if (!table.session) return table.state;
  if (table.state === 'Attention required' && (!table.session.server_id || !table.table.is_active || !table.table.section_active)) return 'Attention required';
  const { ordered, ready, preparing, pending, served, cancelled } = table.quantities;
  if (served && ordered === served + cancelled) return 'Fully served';
  if (served) return 'Partially served';
  if (ready) return 'Ready for serving';
  if (preparing) return 'Preparing';
  if (pending) return 'Awaiting preparation';
  return 'Occupied';
}
