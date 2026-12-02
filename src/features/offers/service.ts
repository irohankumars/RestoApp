import { remoteAuth, requireRemoteSession } from '../../lib/remote-session';

export const offerTypes = {
  bogo: 'Buy One Get One', percentage: 'Percentage Discount', flat: 'Flat Discount',
  complimentary: 'Complimentary Item', happy: 'Happy Hours', combo: 'Combo Deal',
  next: 'Next-Visit Offer', custom: 'Custom Promotion',
} as const;
export type OfferType = keyof typeof offerTypes;
export type OfferStatus = 'draft' | 'published' | 'paused';
export type LinkRole = 'eligible' | 'purchase' | 'reward' | 'component';
export type OfferLink = { id: string; name: string; role: LinkRole; quantity: number };
export type Offer = {
  id: string; status: OfferStatus; effective: string; version: number; position: number;
  starts: string; ends: string | null; days: number[]; daily_start: string | null; daily_end: string | null;
  data: { title: string; description: string; conditions: string; type: OfferType; theme: 'green' | 'ink' | 'plum';
    percentage?: string; amount?: string; minimum?: string; image?: string };
  items: OfferLink[];
};
export async function offerRequest(restaurant: string, operation: string, offer?: Offer, payload?: object, id?: string) {
  return await remoteAuth().workspaceRpc(await requireRemoteSession(), 'manage_offers', {
    r: restaurant, operation, offer: offer?.id ?? id ?? null, expected: offer?.version ?? null, payload: payload ?? {},
  }) as Offer[];
}
