import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { construct, hit, preparePublication, restore, serialize, snapWall } from '../src/features/floor-plan/editor-model.ts';
import { planDocument } from '../src/features/openplan3d/document.ts';

test('construction preserves metre dimensions and snaps to rotated wall endpoints', () => {
  const item = { id: randomUUID(), kind: 'rectangle', x: 0, y: 0, width: 1, height: .2, rotation: 0, label: '', seats: 0 };
  const room = construct(item, { x: 4, y: 7 }, { x: 21, y: 40 });
  assert.deepEqual([room.width, room.height], [17, 33]);
  const wall = construct({ ...item, kind: 'wall' }, { x: 4, y: 7 }, { x: 4, y: 40 });
  assert.deepEqual(snapWall({ x: 4, y: 39.9 }, [wall], .2), { x: 4.000000000000001, y: 40 });
  assert.equal(hit(wall, { x: 4, y: 25 }, 0), true);
});

test('a versioned draft round-trips 100 objects through the Supabase document schema', () => {
  const objects = Array.from({ length: 100 }, (_, x) => ({
    id: randomUUID(), kind: 'table', x, y: 1.25, width: 1.2, height: .8, rotation: x * 3, label: 'Table ' + x, seats: 4,
  }));
  const saved = planDocument.parse(JSON.parse(JSON.stringify(serialize(undefined, objects, randomUUID))));
  assert.deepEqual(restore(saved), objects);
  assert.deepEqual(saved.tables, {});
});

test('publication registers only new tables, preserves links and retains old furniture', () => {
  const section = randomUUID();
  const id = randomUUID();
  const existing = randomUUID();
  const item = { id, kind: 'table', x: 2, y: 3, width: 1.2, height: .8, rotation: 90, label: 'Table', seats: 4 };
  const document = serialize(undefined, [item, { ...item, id: randomUUID(), kind: 'chair' }], randomUUID);
  const first = planDocument.parse(preparePublication(document, section, ['Table']));
  assert.deepEqual(first.newTables[id], { id, name: 'Table 2', seats: 4, sectionId: section });
  assert.equal(first.project.floors[0].furniture.length, 1);
  const published = { ...first, tables: { [id]: existing }, newTables: {} };
  const again = planDocument.parse(preparePublication(published, section, ['Table 2']));
  assert.equal(again.tables[id], existing);
  assert.deepEqual(again.newTables, {});
});
