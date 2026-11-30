import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStagingAuth } from '../src/services/staging-auth.service.ts';

test('staging auth distinguishes confirmation from a session and authorizes workspace and menu RPCs', async () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const email = 'owner@example.test';
  const session = { access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, user: { id } };
  const calls = [];
  const replies = [{ id, email }, session, id, '2026-11-30T00:00:00Z', session, null];
  const auth = createStagingAuth('https://staging.example.test', 'sb_publishable_fixture', async (url, options) => {
    calls.push([url, options]);
    const result = replies.shift();
    return result === null ? new Response(null, { status: 204 }) : Response.json(result);
  });

  assert.deepEqual(await auth.register(email, 'fixture-password', 'Fixture Owner'), { session: null, confirmationRequired: true });
  const signedIn = await auth.signIn(email, 'fixture-password');
  assert.deepEqual(signedIn, session);
  assert.equal(await auth.createRestaurant(signedIn, { name: 'Cafe', type: 'Cafe', phone: '', address: '' }), id);
  await auth.publishMenu(signedIn, id, id, { categories: [], foods: [] });
  await auth.refresh(signedIn.refresh_token);
  await auth.signOut(signedIn);
  for (const index of [2, 3, 5]) assert.equal(calls[index][1].headers.Authorization, 'Bearer fixture-access');
  assert.equal(calls[0][1].headers.Authorization, undefined);
  assert.match(calls[4][0], /grant_type=refresh_token$/);
  assert.equal(JSON.parse(calls[3][1].body).p_restaurant, id);
  assert.throws(() => createStagingAuth('https://staging.example.test', 'sb_secret_fixture'), /publishable key/);
});
