import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStagingAuth } from '../src/services/staging-auth.service.ts';
import { workspaceDestination } from '../src/lib/workspace.ts';

test('unconfirmed credentials get a verification message and owner destinations depend on membership', async () => {
  const auth = createStagingAuth('https://staging.example.test', 'sb_publishable_fixture', async () =>
    Response.json({ error_code: 'email_not_confirmed' }, { status: 400 }));
  await assert.rejects(auth.signIn('owner@example.test', 'fixture-password'), {
    code: 'email_not_confirmed',
    message: 'Your email address has not been verified. Please check your inbox and confirm your email before signing in.',
  });
  assert.equal(workspaceDestination({ membership: null, hasMembership: false }), '/setup');
  assert.equal(workspaceDestination({ membership: { role: 'owner' }, hasMembership: true }), '/owner');
});

test('staging auth distinguishes confirmation from a session and authorizes workspace and menu RPCs', async () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const email = 'owner@example.test';
  const session = { access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, user: { id } };
  const calls = [];
  const workspace = { profile: { full_name: 'Fixture Owner', email }, membership: null, hasMembership: false };
  const replies = [{ id, email }, session, id, '2026-11-30T00:00:00Z', session, null, workspace, id];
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
  assert.deepEqual(await auth.workspace(signedIn), workspace);
  assert.equal(await auth.serviceRpc(signedIn, 'submit_service_order', { r: id, t: id, request: id, guests: 2, lines: [{ id, quantity: 1 }] }), id);
  for (const index of [2, 3, 5, 6, 7]) assert.equal(calls[index][1].headers.Authorization, 'Bearer fixture-access');
  assert.match(calls[6][0], /read_current_workspace$/);
  assert.match(calls[7][0], /submit_service_order$/);
  assert.equal(JSON.parse(calls[7][1].body).request, id);
  assert.equal(calls[0][1].headers.Authorization, undefined);
  assert.equal(new URL(calls[0][0]).searchParams.get('redirect_to'), 'https://restoapp-staging.pages.dev/auth/verified');
  assert.match(calls[4][0], /grant_type=refresh_token$/);
  assert.equal(JSON.parse(calls[3][1].body).p_restaurant, id);
  assert.throws(() => createStagingAuth('https://staging.example.test', 'sb_secret_fixture'), /publishable key/);
});

test('missing or malformed Supabase origin fails before transport', () => {
  for (const origin of ['', 'localhost:8082', 'http://example.com', 'https://user@example.com', 'https://example.com/path']) {
    assert.throws(() => createStagingAuth(origin, 'sb_publishable_fixture'), /Supabase HTTPS origin is missing or invalid/);
  }
});

test('signup resend uses its own endpoint and preserves cooldown information', async () => {
  const auth = createStagingAuth('https://staging.example.test', 'sb_publishable_fixture', async (url, options) => {
    const endpoint = new URL(url);
    assert.equal(endpoint.pathname, '/auth/v1/resend');
    assert.equal(endpoint.searchParams.get('redirect_to'), 'https://restoapp-staging.pages.dev/auth/verified');
    assert.deepEqual(JSON.parse(options.body), { email: 'owner@example.test', type: 'signup' });
    return Response.json({ error_code: 'over_email_send_rate_limit' }, { status: 429, headers: { 'Retry-After': '90' } });
  });
  await assert.rejects(auth.resendSignup('owner@example.test'), { status: 429, code: 'over_email_send_rate_limit', retryAfter: 90 });
});

test('recovery exchanges a typed token and validates identity before updating password', async () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const session = { access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, user: { id } };
  const calls = [];
  const replies = [{}, session, { id }, { id }];
  const auth = createStagingAuth('https://staging.example.test', 'sb_publishable_fixture', async (url, options) => {
    calls.push([new URL(url), options]);
    return Response.json(replies.shift());
  });
  await auth.requestRecovery('test@example.invalid', 'restoapp://reset-password');
  await auth.updateRecoveredPassword(await auth.verifyRecovery('fixture-hash'), 'fixture-password');
  assert.equal(calls[0][0].searchParams.get('redirect_to'), 'restoapp://reset-password');
  assert.deepEqual(JSON.parse(calls[1][1].body), { type: 'recovery', token_hash: 'fixture-hash' });
  assert.equal(calls[2][1].method, 'GET');
  assert.equal(calls[2][1].body, undefined);
  assert.equal(calls[3][1].method, 'PUT');
  assert.equal(calls[3][1].headers.Authorization, 'Bearer fixture-access');
});
