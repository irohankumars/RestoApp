import { z } from 'zod';

const identifier = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/);
const coordinate = z.number().finite().min(-1_000_000).max(1_000_000);
const point = z.object({ x: coordinate, y: coordinate });
const size = z.number().positive().max(100_000);
const item = z.object({ id: identifier }).passthrough();
const opening = item.extend({ wallId: identifier, position: z.number().min(0).max(1), width: size });
const floor = item.extend({
  walls: z.array(item.extend({ start: point, end: point, thickness: size })).max(1200),
  doors: z.array(opening).max(600),
  windows: z.array(opening).max(600),
  rooms: z.array(item.extend({ name: z.string().max(150), walls: z.array(identifier).max(1200) })).max(400),
  furniture: z.array(item.extend({
    catalogId: identifier, position: point, rotation: coordinate,
    scale: z.object({ x: coordinate, y: coordinate, z: coordinate }),
    width: size.optional(), depth: size.optional(),
  })).max(1500),
  columns: z.array(item).max(500).optional(),
  guides: z.array(item).max(500).optional(),
  measurements: z.array(item).max(500).optional(),
  annotations: z.array(item).max(500).optional(),
  textAnnotations: z.array(item.extend({ text: z.string().max(1000) })).max(500).optional(),
  groups: z.array(item.extend({ elementIds: z.array(identifier).max(2000) })).max(500).optional(),
  stairs: z.array(z.never()).max(0),
});
const links = z.record(identifier, identifier);
const tableDefinition = z.object({
  id: identifier, sectionId: identifier, name: z.string().trim().min(1).max(100), seats: z.number().int().min(1).max(100),
});

export const planDocument = z.object({
  project: z.object({
    id: identifier,
    name: z.string().max(150),
    activeFloorId: identifier,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    floors: z.tuple([floor]),
  }),
  tables: links,
  sections: links,
  newTables: z.record(identifier, tableDefinition).optional(),
}).superRefine((value, context) => {
  const [level] = value.project.floors;
  const reject = (message: string) => context.addIssue({ code: 'custom', message });
  if (value.project.activeFloorId !== level.id) reject('The active floor must be the restaurant floor.');
  const identities = [
    ...level.walls, ...level.doors, ...level.windows, ...level.rooms, ...level.furniture,
    ...(level.columns ?? []), ...(level.textAnnotations ?? []), ...(level.groups ?? []),
    ...(level.guides ?? []), ...(level.measurements ?? []), ...(level.annotations ?? []),
  ].map((entry) => entry.id);
  if (new Set(identities).size !== identities.length) reject('Plan objects must have unique identifiers.');
  const walls = new Set(level.walls.map((wall) => wall.id));
  if ([...level.doors, ...level.windows].some((entry) => !walls.has(entry.wallId))) reject('An opening references a missing wall.');
  const furniture = new Set(level.furniture.filter((entry) => /^dining_table(?:_(?:round|square|oval|one|two|four|six|eight|group))?$/.test(entry.catalogId)).map((entry) => entry.id));
  if (Object.keys(value.tables).some((key) => !furniture.has(key))) reject('Only dining tables can have operational links.');
  if (new Set(Object.values(value.tables)).size !== Object.keys(value.tables).length) reject('Each operational table can be placed once.');
  const pending = Object.entries(value.newTables ?? {});
  if (pending.some(([object, table]) => !furniture.has(object) || value.tables[object])) reject('New table definitions must target unlinked dining furniture.');
  const allTableIds = [...Object.values(value.tables), ...pending.map(([, table]) => table.id)];
  if (new Set(allTableIds).size !== allTableIds.length) reject('Operational table identifiers must be unique.');
  const areas = new Set([...level.rooms, ...(level.textAnnotations ?? [])].map((entry) => entry.id));
  if (Object.keys(value.sections).some((key) => !areas.has(key))) reject('A section link must reference a room or dining-area label.');
});

export type PlanDocument = z.infer<typeof planDocument>;

export const planMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('table'), id: identifier }),
  z.object({ type: z.literal('leave'), document: planDocument.optional() }),
  z.object({ type: z.literal('change'), document: planDocument }),
  z.object({ type: z.literal('publish'), document: planDocument }),
]);
