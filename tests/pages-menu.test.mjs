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
