import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequestPost } from '../functions/api/recover-password.js';

const origin = 'https://restoapp-staging.pages.dev';
const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' };
const call = (body, headers = {}) => onRequestPost({
  request: new Request(origin + '/api/recover-password', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  }), env,
});

test('recovery rejects cross-origin requests and password updates without authorization', async () => {
  assert.equal((await call({ token_hash: 'a'.repeat(24) }, { Origin: 'https://other.example' })).status, 400);
  assert.equal((await call({ password: 'matching-test-password' })).status, 400);
});

test('recovery exchanges only recovery tokens and does not disclose refresh tokens', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.pathname, '/auth/v1/verify');
    assert.equal(JSON.parse(init.body).type, 'recovery');
    return Response.json({ access_token: 'test-access', refresh_token: 'test-refresh' });
  });
  const response = await call({ token_hash: 'a'.repeat(24) });
  assert.deepEqual(await response.json(), { accessToken: 'test-access' });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(fetch.mock.callCount(), 1);
});
