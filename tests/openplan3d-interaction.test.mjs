import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snap, screenToWorld, worldToScreen } from '../src/features/openplan3d/canvasInteraction.ts';

test('OpenPlan3D grid coordinates round-trip through the camera and zoom', () => {
  const viewport = { width: 400, height: 600, zoom: 2, camX: 10, camY: 15 };
  const screen = worldToScreen(viewport, 40, 55);
  assert.deepEqual(screenToWorld(viewport, screen.x, screen.y), { x: 40, y: 55 });
  assert.equal(snap(27, true, true, 20), 20);
  assert.equal(snap(27, true, false, 20), 30);
  assert.equal(snap(27, false, true, 20), 27);
});
