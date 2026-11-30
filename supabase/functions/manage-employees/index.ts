const origin = Deno.env.get('SUPABASE_URL') ?? '';
const publicKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const adminKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const reply = (message: string, status: number) => Response.json({ message }, { status, headers: cors });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return reply('Method unavailable.', 405);
  const auth = request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return reply('Sign in again.', 401);
  try {
    const caller = { Authorization: auth, apikey: publicKey, 'Content-Type': 'application/json' };
    const user = await fetch(origin + '/auth/v1/user', { headers: caller });
    if (!user.ok) return reply('Sign in again.', 401);
    const { id: owner } = await user.json();
    const input = await request.json().catch(() => null);
    if (!input || !['create','edit','password'].includes(input.action)
      || typeof input.restaurantId !== 'string' || !uuid.test(input.restaurantId)
      || (input.action !== 'create' && (typeof input.employeeId !== 'string' || !uuid.test(input.employeeId)))) {
      return reply('Invalid employee request.', 400);
    }
    const existing = input.action !== 'create';
    const allowed = await fetch(origin + '/rest/v1/rpc/owner_can_manage_waiter', {
      method: 'POST', headers: caller,
      body: JSON.stringify({ p_restaurant: input.restaurantId, p_waiter: existing ? input.employeeId : null }),
    });
    if (!allowed.ok || await allowed.json() !== true) return reply('You cannot manage this employee.', 403);

    const body: Record<string, unknown> = {};
    if (input.action !== 'password') {
      const name = typeof input.name === 'string' ? input.name.trim() : '';
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
      if (name.length < 2 || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return reply('Enter a valid name and email address.', 400);
      }
      body.email = email;
      body.user_metadata = { full_name: name };
    }
    if (input.action !== 'edit') {
      if (typeof input.password !== 'string' || input.password.length < 8
        || new TextEncoder().encode(input.password).length > 72) {
        return reply('Use a password of at least 8 characters and at most 72 bytes.', 400);
      }
      body.password = input.password;
    }
    if (!existing) {
      body.email_confirm = true;
      body.app_metadata = { restoapp_waiter: { owner, restaurant: input.restaurantId } };
    }
    const result = await fetch(origin + '/auth/v1/admin/users' + (existing ? '/' + input.employeeId : ''), {
      method: existing ? 'PUT' : 'POST',
      headers: { apikey: adminKey, Authorization: 'Bearer ' + adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!result.ok) {
      const error = await result.json().catch(() => ({}));
      if (['email_exists', 'user_already_exists'].includes(error.error_code ?? error.code) || result.status === 409) {
        return reply('That email is already in use.', 409);
      }
      return reply('Supabase could not save the employee account.', result.status < 500 ? 400 : 502);
    }
    return Response.json({ ok: true }, { headers: cors });
  } catch {
    return reply('Employee service is temporarily unavailable.', 502);
  }
});
export {};

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): unknown;
};
