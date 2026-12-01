/**
 * OpenPlan3D, MIT. See LICENSE in this directory.
 * Source: laanlabs/openPlan3D ec71074f872e98a0b1d0832966707ab7c2f22dfe
 * Adapted to use structural plan types without a browser canvas context.
 *
 * Canvas interaction utilities: coordinate conversion, snap logic, and shared types.
 * Extracted from FloorPlanCanvas.svelte.
 */
export type Point = { x: number; y: number };

/** Shared canvas state passed to rendering / hit-test functions */
export interface CanvasState {

  width: number;
  height: number;
  zoom: number;
  camX: number;
  camY: number;
}

export const GRID = 20;
export const SNAP = 10;

export function screenToWorld(cs: CanvasState, sx: number, sy: number): Point {
  return { x: (sx - cs.width / 2) / cs.zoom + cs.camX, y: (sy - cs.height / 2) / cs.zoom + cs.camY };
}

export function worldToScreen(cs: CanvasState, wx: number, wy: number): { x: number; y: number } {
  return { x: (wx - cs.camX) * cs.zoom + cs.width / 2, y: (wy - cs.camY) * cs.zoom + cs.height / 2 };
}

export function snap(v: number, enabled: boolean, snapToGrid: boolean, gridSize: number): number {
  if (!enabled) return v;
  const step = snapToGrid ? gridSize : SNAP;
  return Math.round(v / step) * step;
}
