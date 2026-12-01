export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  const reply = (body, status) => Response.json(body, {
    status, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
  if (request.headers.get('Origin') !== origin) return reply(null, 400);
  const input = await request.json().catch(() => null);
  const verifying = typeof input?.token_hash === 'string' && /^[A-Za-z0-9_-]{20,256}$/.test(input.token_hash);
  const updating = typeof input?.password === 'string' && input.password.length >= 8 &&
    new TextEncoder().encode(input.password).length <= 72 && /^Bearer [\w.-]+$/.test(request.headers.get('Authorization') ?? '');
  if (verifying === updating) return reply(null, 400);
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  try {
    const endpoint = new URL(verifying ? '/auth/v1/verify' : '/auth/v1/user', env.SUPABASE_URL);
    if (endpoint.protocol !== 'https:' || !key?.startsWith('sb_publishable_')) return reply(null, 503);
    const headers = { apikey: key, 'Content-Type': 'application/json' };
    if (updating) headers.Authorization = request.headers.get('Authorization');
    const response = await fetch(endpoint, {
      method: verifying ? 'POST' : 'PUT', headers,
      body: JSON.stringify(verifying ? { type: 'recovery', token_hash: input.token_hash } : { password: input.password }),
    });
    if ([400, 401, 403, 410, 422, 429].includes(response.status)) return reply(null, response.status);
    if (!response.ok) return reply(null, 502);
    if (updating) {
      await fetch(new URL('/auth/v1/logout?scope=local', endpoint), { method: 'POST', headers }).catch(() => {});
      return reply({ updated: true }, 200);
    }
    const session = await response.json();
    return typeof session.access_token === 'string' ? reply({ accessToken: session.access_token }, 200) : reply(null, 502);
  } catch {
    return reply(null, 502);
  }
}
