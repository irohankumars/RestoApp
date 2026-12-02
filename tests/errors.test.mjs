import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyError, errorPresentation, safeErrorMessage, safeFieldError } from '../src/lib/errors.ts';

test('classifies simulated network, authentication and database failures', () => {
  const cases = [
    [new Error('Network request failed'), 'load', false, 'offline'],
    [new Error('java.net.UnknownHostException: staging.example.test'), 'load', true, 'connection'],
    [{ status: 503 }, 'load', true, 'unavailable'],
    [{ name: 'TimeoutError' }, 'load', true, 'timeout'],
    [{ code: 'invalid_credentials', status: 400 }, 'unexpected', true, 'credentials'],
    [{ code: 'email_not_confirmed' }, 'unexpected', true, 'unverified'],
    [{ status: 401 }, 'load', true, 'expired'],
    [{ code: '42501' }, 'save', true, 'forbidden'],
    [{ code: '42P01' }, 'save', true, 'save'],
    [{ code: '23505', message: 'Table already occupied' }, 'mutation', true, 'occupied'],
    [{ message: 'Claim request already used' }, 'mutation', true, 'duplicate'],
    [new TypeError('unexpected'), 'unexpected', true, 'unexpected'],
  ];
  for (const [error, context, online, kind] of cases) assert.equal(classifyError(error, context, online).kind, kind);
});

test('ambiguous writes require reconciliation and DNS reads can safely retry', () => {
  const error = new Error('Unable to resolve host api.private.example');
  const read = classifyError(error, 'load', true);
  assert.equal(read.retryable, true);
  assert.deepEqual(errorPresentation(read.message), {
    heading: 'Unable to connect',
    description: 'Please check your internet connection and try again.',
    retryable: true,
  });
  const write = classifyError(error, 'mutation', true);
  assert.equal(write.recovery, 'reconcile');
  assert.equal(write.retryable, false);
});

test('errors, field validation and development diagnostics exclude sensitive values', () => {
  const sensitive = 'https://private.example/rest/v1/staff SELECT password FROM private_schema Bearer secret-token';
  const error = Object.assign(new Error(sensitive), { details: sensitive, token: sensitive });
  assert.equal(safeErrorMessage(error), 'Something went wrong. Please try again.');
  assert.equal(safeFieldError(sensitive), 'Check this field and try again.');
  assert.equal(safeFieldError('Passwords must match.'), 'Passwords must match.');
  assert.equal(classifyError(error, 'load').message, 'Unable to load information. Please try again.');
});
