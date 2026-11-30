import { z } from 'zod';

const sessionSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
  user: z.object({ id: z.uuid() }),
});
export type StagingSession = z.infer<typeof sessionSchema>;

export function createStagingAuth(origin: string, publishableKey: string, transport = fetch) {
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.username || base.password || !publishableKey.startsWith('sb_publishable_')) {
    throw new Error('Configure a Supabase HTTPS URL and publishable key.');
  }

  async function post(path: string, body: object, accessToken?: string): Promise<unknown> {
    const response = await transport(new URL(path, base).toString(), {
      method: 'POST',
      headers: {
        apikey: publishableKey,
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.msg ?? error?.message ?? ('Supabase request failed (' + response.status + ').'));
    }
    return response.status === 204 ? null : response.json();
  }

  return {
    async register(email: string, password: string, fullName: string) {
      const result = await post('/auth/v1/signup', { email, password, data: { full_name: fullName } });
      const session = sessionSchema.safeParse(result);
      if (session.success) return { session: session.data, confirmationRequired: false };
      z.object({ id: z.uuid(), email: z.email() }).parse(result);
      return { session: null, confirmationRequired: true };
    },
    async signIn(email: string, password: string) {
      return sessionSchema.parse(await post('/auth/v1/token?grant_type=password', { email, password }));
    },
    async refresh(refreshToken: string) {
      return sessionSchema.parse(await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: refreshToken }));
    },
    async signOut(session: StagingSession) {
      await post('/auth/v1/logout?scope=local', {}, session.access_token);
    },
    async createRestaurant(session: StagingSession, input: { name: string; type: string; phone: string; address: string }) {
      return z.uuid().parse(await post('/rest/v1/rpc/create_restaurant', {
        p_name: input.name, p_restaurant_type: input.type, p_phone: input.phone, p_address: input.address,
      }, session.access_token));
    },
    async publishMenu(session: StagingSession, restaurantId: string, token: string, snapshot: {
      categories: { id: string; name: string }[];
      foods: { category_id: string; name: string; description: string; price_paise: number; available: boolean }[];
    }) {
      const result = await post('/rest/v1/rpc/publish_restaurant_menu', {
        p_restaurant: restaurantId, p_token: token, p_categories: snapshot.categories, p_foods: snapshot.foods,
      }, session.access_token);
      return z.string().parse(result);
    },
  };
}
