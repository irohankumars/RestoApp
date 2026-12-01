import { z } from 'zod';
import { callWorkspace } from './remote-floor.service';

const history = z.object({
  timezone: z.string(),
  sessions: z.array(z.object({
    id: z.uuid(), table: z.string(), guests: z.number(), started: z.string(), ended: z.string(),
    waiter: z.string().nullable(), waiterId: z.uuid().nullable(),
    orders: z.array(z.object({ id: z.uuid(), created: z.string(), actorId: z.uuid().optional(),
      actorName: z.string().nullable().optional(), items: z.array(z.object({
      id: z.uuid(), name: z.string(), price: z.number(), ordered: z.number(), served: z.number(),
      cancelled: z.number(), notes: z.string(),
    })) })),
  })),
});

export async function readHistory(values: { first_day?: string; last_day?: string; order_key?: string; visit_key?: string } = {}) {
  return history.parse(await callWorkspace('historical_service', values));
}

export async function readDrafts() {
  return z.array(z.object({ id: z.uuid(), table: z.string(), items: z.array(z.object({
    name: z.string(), quantity: z.number(),
  })) })).parse(await callWorkspace('service_drafts'));
}
