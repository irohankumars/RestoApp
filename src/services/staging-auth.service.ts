import { z } from 'zod';

const signupRedirect = 'https://restoapp-staging.pages.dev/auth/verified';

const sessionSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
  user: z.object({ id: z.uuid() }),
});
export type StagingSession = z.infer<typeof sessionSchema>;

export class SupabaseRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly retryAfter?: number;
  constructor(message: string, status: number, code?: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const workspaceSchema = z.object({
  profile: z.object({ full_name: z.string(), email: z.string() }),
  membership: z.object({
    role: z.enum(['owner', 'server']),
    restaurant: z.object({
      id: z.uuid(),
      name: z.string(),
      restaurant_type: z.string(),
      phone: z.string().nullable(),
      address: z.string().nullable(),
      timezone: z.string(),
      logo: z.string().nullable(),
    }),
  }).nullable(),
  hasMembership: z.boolean(),
});

export function createStagingAuth(origin: string, publishableKey: string, transport = fetch) {
  const base = origin.trim().replace(/\/$/, '');
  const key = publishableKey.trim();
  // All routes below are fixed root-relative paths. Avoid native URL resolution.
  if (!/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/i.test(base)) {
    throw new Error('Supabase HTTPS origin is missing or invalid in this app build.');
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('Configure a Supabase publishable key for this app build.');
  }

  async function post(path: string, body: object, accessToken?: string, method = 'POST'): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await transport(base + path, {
        method,
        headers: {
          apikey: key,
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
        },
        body: method === 'GET' ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        const retry = response.headers.get('Retry-After');
        const retryAfter = retry && /^\d+$/.test(retry) ? Number(retry) : undefined;
        throw new SupabaseRequestError(error?.msg ?? error?.message ?? ('Supabase request failed (' + response.status + ').'), response.status, error?.error_code, retryAfter);
      }
      return response.status === 204 ? null : await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw new Error('The connection timed out. Check your network and try again.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    async resendSignup(email: string) {
      await post('/auth/v1/resend?redirect_to=' + encodeURIComponent(signupRedirect), { email, type: 'signup' });
    },
    async requestRecovery(email: string, redirect: string) {
      try {
        await post('/auth/v1/recover?redirect_to=' + encodeURIComponent(redirect), { email });
      } catch (error) {
        if (error instanceof SupabaseRequestError && error.status === 404) return;
        throw new Error('Could not request a recovery link. Try again shortly.');
      }
    },
    async verifyRecovery(tokenHash: string) {
      return sessionSchema.parse(await post('/auth/v1/verify', { type: 'recovery', token_hash: tokenHash }));
    },
    async updateRecoveredPassword(session: StagingSession, password: string) {
      const user = z.object({ id: z.uuid() });
      const verified = user.parse(await post('/auth/v1/user', {}, session.access_token, 'GET'));
      if (verified.id !== session.user.id) throw new Error('Invalid recovery session.');
      await post('/auth/v1/user', { password }, session.access_token, 'PUT');
    },
    async workspaceRpc(session: StagingSession, operation: 'floor_workspace' | 'write_floor_document' | 'floor_section' | 'floor_table' | 'historical_service' | 'resolve_service_draft' | 'service_drafts', values: object) {
      return post('/rest/v1/rpc/' + operation, values, session.access_token);
    },
    async ownerPulse(session: StagingSession, restaurantId: string) {
      const table = z.object({ id: z.uuid(), name: z.string(), session: z.object({
        id: z.uuid(), guests: z.number(), started: z.string(),
      }).nullable() });
      return z.object({
        tables: z.array(table),
        items: z.array(z.object({ session: z.uuid(), pending: z.number(), preparing: z.number(), ready: z.number(), served: z.number() })),
        sections: z.number(), employees: z.number(), menu: z.number(), staff: z.number(),
        today: z.object({ completed: z.number(), guests: z.number(), averageMinutes: z.number().nullable() }),
        popular: z.array(z.object({ name: z.string(), quantity: z.number() })),
        hours: z.array(z.object({ hour: z.number(), orders: z.number() })),
      }).parse(await post('/rest/v1/rpc/owner_pulse', { p_restaurant: restaurantId }, session.access_token));
    },
    async serviceRpc(session: StagingSession, operation: 'service_workspace' | 'submit_service_order' | 'change_service_quantity' | 'close_service_session' | 'mark_service_occupied', values: object) {
      return post('/rest/v1/rpc/' + operation, values, session.access_token);
    },
    async register(email: string, password: string, fullName: string) {
      const result = await post('/auth/v1/signup?redirect_to=' + encodeURIComponent(signupRedirect), { email, password, data: { full_name: fullName } });
      const session = sessionSchema.safeParse(result);
      if (session.success) return { session: session.data, confirmationRequired: false };
      z.object({ id: z.uuid(), email: z.email() }).parse(result);
      return { session: null, confirmationRequired: true };
    },
    async signIn(email: string, password: string) {
      try {
        return sessionSchema.parse(await post('/auth/v1/token?grant_type=password', { email, password }));
      } catch (error) {
        if (error instanceof SupabaseRequestError && error.code === 'email_not_confirmed') {
          throw new SupabaseRequestError('Your email address has not been verified. Please check your inbox and confirm your email before signing in.', error.status, error.code);
        }
        throw error;
      }
    },
    async refresh(refreshToken: string) {
      return sessionSchema.parse(await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: refreshToken }));
    },
    async signOut(session: StagingSession) {
      await post('/auth/v1/logout?scope=local', {}, session.access_token);
    },
    async workspace(session: StagingSession) {
      return workspaceSchema.parse(await post('/rest/v1/rpc/read_current_workspace', {}, session.access_token));
    },
    async restaurantHours(session: StagingSession, restaurantId: string) {
      const result = await post('/rest/v1/rpc/restaurant_hours', { p_restaurant: restaurantId }, session.access_token);
      return z.object({ opens_at: z.string(), closes_at: z.string() }).nullable().parse(result);
    },
    async menuToken(session: StagingSession, restaurantId: string) {
      return z.uuid().parse(await post('/rest/v1/rpc/menu_token', { p_restaurant: restaurantId }, session.access_token));
    },
    async manageMenu(session: StagingSession, restaurantId: string, action: string, id: string | null, values: object) {
      return post('/rest/v1/rpc/manage_menu', { p_restaurant: restaurantId, p_action: action, p_id: id, p_values: values }, session.access_token);
    },
    async employeeRoster(session: StagingSession, restaurantId: string) {
      return z.object({
        actor: z.uuid(),
        employees: z.array(z.object({
          id: z.uuid(), user_id: z.uuid(), full_name: z.string(), email: z.string(),
          role: z.enum(['owner', 'server']), is_active: z.union([z.literal(0), z.literal(1)]),
        })),
      }).parse(await post('/rest/v1/rpc/restaurant_employee_roster', {
        p_restaurant: restaurantId,
      }, session.access_token));
    },
    async setEmployeeActive(session: StagingSession, restaurantId: string, employeeId: string, active: boolean) {
      await post('/rest/v1/rpc/set_restaurant_employee_active', {
        p_restaurant: restaurantId, p_employee: employeeId, p_active: active,
      }, session.access_token);
    },
    async manageEmployee(session: StagingSession, input:
      | { action: 'create'; restaurantId: string; name: string; email: string; password: string }
      | { action: 'edit'; restaurantId: string; employeeId: string; name: string; email: string }
      | { action: 'password'; restaurantId: string; employeeId: string; password: string }) {
      await post('/functions/v1/manage-employees', input, session.access_token);
    },
    async updateRestaurant(session: StagingSession, restaurantId: string, values: {
      name: string; type: string; phone: string; address: string; timezone: string; logo: string | null;
    }) {
      await post('/rest/v1/rpc/update_restaurant_profile', {
        p_restaurant: restaurantId, p_name: values.name, p_type: values.type, p_phone: values.phone,
        p_address: values.address, p_timezone: values.timezone, p_logo: values.logo,
      }, session.access_token);
    },
    async saveRestaurantHours(session: StagingSession, restaurantId: string, opens: string | null, closes: string | null) {
      await post('/rest/v1/rpc/save_restaurant_hours', {
        p_restaurant: restaurantId, p_opens: opens, p_closes: closes,
      }, session.access_token);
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
