import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequestGet } from '../functions/api/menu.js';

test('Pages menu handler requests the anonymous RPC and keeps token responses uncached', async (context) => {
  const token = '10000000-0000-0000-0000-000000000001';
  const env = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture' };
  const request = new Request('https://fixture.pages.dev/api/menu?token=' + token);
  const menu = { restaurant: { name: 'Fixture Cafe' }, categories: [], foods: [] };
  const transport = context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), env.SUPABASE_URL + '/rest/v1/rpc/read_restaurant_menu');
    assert.deepEqual(JSON.parse(options.body), { p_token: token });
    assert.equal(options.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY);
    return Response.json(menu);
  });
  const response = await onRequestGet({ request, env });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), menu);
  assert.equal(transport.mock.callCount(), 1);
  assert.equal((await onRequestGet({ request: new Request('https://fixture.pages.dev/api/menu?token=bad'), env })).status, 404);
  assert.equal((await onRequestGet({ request, env: {} })).status, 503);
  transport.mock.mockImplementation(async () => Response.json(null));
  assert.equal((await onRequestGet({ request, env })).status, 404);
  transport.mock.mockImplementation(async () => Response.json({}, { status: 403 }));
  assert.equal((await onRequestGet({ request, env })).status, 502);
});

test('Pages signs only image paths returned by the published menu RPC', async (context) => {
  const token = '10000000-0000-4000-8000-000000000001';
  const path = token + '/' + token + '.jpg';
  const base = 'https://fixture.supabase.co';
  const signed = '/object/sign/restaurant-images/' + path + '?token=fixture';
  const transport = context.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).includes('/rpc/')) {
      assert.equal(options.headers.apikey, 'sb_publishable_fixture');
      return Response.json({ restaurant: { name: 'Fixture', image_path: path }, categories: [], foods: [{ image_path: '../private.jpg' }] });
    }
    assert.equal(String(url), base + '/storage/v1/object/sign/restaurant-images/' + path);
    assert.equal(options.headers.apikey, 'sb_publishable_fixture');
    return Response.json({ signedURL: signed });
  });
  const response = await onRequestGet({
    request: new Request('https://fixture.pages.dev/api/menu?token=' + token),
    env: { SUPABASE_URL: base, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture' },
  });
  const menu = await response.json();
  assert.equal(response.status, 200);
  assert.equal(menu.restaurant.logo, base + '/storage/v1' + signed);
  assert.equal(menu.restaurant.image_path, undefined);
  assert.deepEqual(menu.foods, [{}]);
  assert.equal(transport.mock.callCount(), 2);
});

test('Pages signs active offer images in their dedicated namespace and strips storage paths', async (context) => {
  const id = '10000000-0000-4000-8000-000000000001';
  const path = id + '/offers/' + id + '/' + id + '.jpg';
  const signed = '/object/sign/restaurant-images/' + path + '?token=fixture';
  const base = 'https://fixture.supabase.co';
  const transport = context.mock.method(globalThis, 'fetch', async (url) => {
    if (String(url).includes('/rpc/')) return Response.json({
      restaurant: { name: 'Fixture' }, categories: [], foods: [{ image_path: path }],
      offers: [{ data: { title: 'Coffee offer' }, image_path: path }, { image_path: '../private.jpg' }],
    });
    assert.equal(String(url), base + '/storage/v1/object/sign/restaurant-images/' + path);
    return Response.json({ signedURL: signed });
  });
  const response = await onRequestGet({
    request: new Request('https://fixture.pages.dev/api/menu?token=' + id),
    env: { SUPABASE_URL: base, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture' },
  });
  const menu = await response.json();
  assert.deepEqual(menu.offers, [{ data: { title: 'Coffee offer' }, image: base + '/storage/v1' + signed }, {}]);
  assert.deepEqual(menu.foods, [{}]);
  assert.equal(transport.mock.callCount(), 2);
});
