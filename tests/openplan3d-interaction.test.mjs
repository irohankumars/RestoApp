import assert from 'node:assert/strict';
import { test } from 'node:test';
import { magneticSnap, resizeFurnitureFromHandle, screenToWorld, worldToScreen } from '../src/features/openplan3d/canvasInteraction.ts';

test('OpenPlan3D transforms coordinates and snaps to wall endpoints at the current zoom', () => {
  const viewport = { width: 400, height: 600, zoom: 2, camX: 10, camY: 15 };
  const screen = worldToScreen(viewport, 40, 55);
  assert.deepEqual(screenToWorld(viewport, screen.x, screen.y), { x: 40, y: 55 });

  const walls = [{ id: 'wall', start: { x: 5, y: 10 }, end: { x: 50, y: 10 } }];
  assert.deepEqual(magneticSnap({ x: 7, y: 10 }, walls, Math.round, viewport.zoom),
    { x: 5, y: 10, snappedToEndpoint: true });
  assert.deepEqual(magneticSnap({ x: 7, y: 10 }, walls, Math.round, viewport.zoom, new Set(['wall'])),
    { x: 7, y: 10 });
});

test('OpenPlan3D resize keeps the opposite edge fixed when a rectangle is rotated', () => {
  const resized = resizeFurnitureFromHandle({
    position: { x: 0, y: 0 }, rotation: 90, width: 20, depth: 20, scale: { x: 1, y: 1 },
    handle: 'resize-r', pointer: { x: 0, y: 30 }, preserveAspectRatio: false,
  });
  assert.ok(Math.abs(resized.position.x) < 1e-10);
  assert.equal(resized.position.y, 10);
  assert.deepEqual(resized.scale, { x: 2, y: 1 });
});
