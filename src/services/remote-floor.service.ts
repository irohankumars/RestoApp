import type { TableInput } from '../lib/management';
import { z } from 'zod';

import { planDocument, type PlanDocument } from '../features/openplan3d/document';
import { remoteAuth, requireRemoteSession } from '../lib/remote-session';

const version = z.object({ id: z.uuid(), document: planDocument }).nullable();
const floor = z.object({
  draft: version, published: version,
  sections: z.array(z.object({ id: z.uuid(), name: z.string(), display_order: z.number(), is_active: z.union([z.literal(0), z.literal(1)]) })),
  tables: z.array(z.object({ id: z.uuid(), name: z.string(), seats: z.number(), section_id: z.uuid(), active: z.boolean() })),
  live: z.object({
    tables: z.array(z.object({ id: z.uuid(), session: z.object({
      id: z.uuid(), waiter: z.string().nullable(), guests: z.number(), started: z.string(), editable: z.boolean(),
    }).nullable() })),
    items: z.array(z.object({ session: z.uuid(), name: z.string(), ordered: z.number(), pending: z.number(), preparing: z.number(), ready: z.number(), served: z.number() })),
  }),
});

export async function callWorkspace(operation: Parameters<ReturnType<typeof remoteAuth>['workspaceRpc']>[1], values: object = {}) {
  const session = await requireRemoteSession();
  const client = remoteAuth();
  const id = (await client.workspace(session)).membership?.restaurant.id;
  if (!id) throw new Error('No active restaurant workspace.');
  return client.workspaceRpc(session, operation, { r: id, ...values });
}

export const remoteFloorService = {
  occupy: async (restaurant: string, table: string, request: string, guests: number) =>
    remoteAuth().serviceRpc(await requireRemoteSession(), 'mark_service_occupied', { r: restaurant, t: table, request, guests }),
  editor: async () => floor.parse(await callWorkspace('floor_workspace')),
  saveDraft: async (doc: PlanDocument, expected: string | null) =>
    z.uuid().parse(await callWorkspace('write_floor_document', { doc: planDocument.parse(doc), expected, publish: false })),
  publish: async (doc: PlanDocument, expected: string | null) =>
    z.uuid().parse(await callWorkspace('write_floor_document', { doc: planDocument.parse(doc), expected, publish: true })),
};

export const remoteSections = {
  save: (key: string | null, label: string, enabled: boolean) => callWorkspace('floor_section', { key, label, enabled }),
  remove: (key: string) => callWorkspace('floor_section', { key, label: null, enabled: false }),
  move: (key: string, direction: number) => callWorkspace('floor_section', { key, label: null, enabled: true, direction }),
};

export const remoteTables = {
  save: (key: string | null, input: TableInput) => callWorkspace('floor_table', {
    key, section: input.sectionId, label: input.name, capacity: input.seats, enabled: input.active,
  }),
  remove: (key: string) => callWorkspace('floor_table', { key, section: null, label: null, capacity: null, enabled: false }),
};
