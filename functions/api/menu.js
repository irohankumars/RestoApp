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
    if (menu && typeof menu === 'object') {
      const photos = [menu.restaurant, ...menu.foods, ...(menu.offers ?? [])];
      await Promise.all(photos.map(async (item) => {
        const path = item.image_path;
        delete item.image_path;
        const pattern = menu.offers?.includes(item)
          ? /^[0-9a-f-]{36}\/offers\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/
          : /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;
        if (typeof path !== 'string' || !pattern.test(path)) return;
        try {
          const signed = await fetch(new URL('/storage/v1/object/sign/restaurant-images/' + path, endpoint), {
            method: 'POST',
            headers: {
              apikey: key,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ expiresIn: 300 }),
          });
          if (!signed.ok) return;
          const { signedURL } = await signed.json();
          if (typeof signedURL === 'string' && signedURL.startsWith('/object/sign/restaurant-images/' + path + '?')) {
            item.image = new URL('/storage/v1' + signedURL, endpoint).toString();
          }
        } catch {
          // The published text remains available if an image is missing.
        }
      }));
      if (menu.restaurant.image) menu.restaurant.logo = menu.restaurant.image;
    }
    return reply(menu, menu === null ? 404 : 200);
  } catch {
    return reply(null, 502);
  }
}
