export async function onRequestGet({ request, env }) {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  const headers = { 'Cache-Control': 'no-store' };
  const reply = (body, status) => Response.json(body, { status, headers });
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) {
    return reply(null, 404);
  }
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  let endpoint;
  try {
    endpoint = new URL('/rest/v1/rpc/read_restaurant_menu', env.SUPABASE_URL);
  } catch {
    return reply(null, 503);
  }
  if (endpoint.protocol !== 'https:' || !key?.startsWith('sb_publishable_')) return reply(null, 503);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
    });
    if (!response.ok) return reply(null, 502);
    const menu = await response.json();
    return reply(menu, menu === null ? 404 : 200);
  } catch {
    return reply(null, 502);
  }
}
