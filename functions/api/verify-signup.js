export async function onRequestPost({ request, env }) {
  const reply = (status) => new Response(null, {
    status,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(400);
  const input = await request.json().catch(() => null);
  if (typeof input?.token_hash !== 'string' || !/^[A-Za-z0-9_-]{20,256}$/.test(input.token_hash)) return reply(400);
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  try {
    const endpoint = new URL('/auth/v1/verify', env.SUPABASE_URL);
    if (endpoint.protocol !== 'https:' || !key?.startsWith('sb_publishable_')) return reply(503);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'signup', token_hash: input.token_hash }),
    });
    if ([400, 401, 403, 410, 422].includes(response.status)) return reply(400);
    if (!response.ok) return reply(502);
    const result = await response.json();
    return reply(result?.user?.email_confirmed_at ? 204 : 400);
  } catch {
    return reply(502);
  }
}
