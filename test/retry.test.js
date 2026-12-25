import test from 'node:test';
import assert from 'node:assert/strict';
import { RetryConfig } from '../src/index.js';

test('retry policy validates budgets, delay, methods and statuses', () => {
  for (const maxRetries of [-1, 0.5, Infinity, true, '2']) assert.throws(() => new RetryConfig({ maxRetries }));
  for (const backoffFactor of [-1, NaN, Infinity, '1']) assert.throws(() => new RetryConfig({ backoffFactor }));
  assert.throws(() => new RetryConfig({ allowedMethods: 'GET' }));
  assert.throws(() => new RetryConfig({ allowedMethods: ['G ET'] }));
  assert.throws(() => new RetryConfig({ statusCodes: [200] }));
  assert.throws(() => new RetryConfig({ respectRetryAfter: 1 }));
  assert.deepEqual(new RetryConfig({ allowedMethods: ['get'] }).allowedMethods, ['GET']);
});

test('retry delay supports exponential backoff, caps and Retry-After', () => {
  const p = new RetryConfig({ backoffFactor: 0.5, maxDelay: 3 });
  assert.deepEqual([1, 2, 3, 4].map(n => p.delay(n)), [0.5, 1, 2, 3]);
  assert.equal(p.delay(1, '20'), 3);
  assert.equal(p.delay(1, '0'), 0);
  assert.equal(p.delay(1, 'invalid'), 0.5);
  assert.equal(p.delay(1, 'Wed, 21 Oct 2015 07:28:00 GMT'), 0);
  assert.equal(p.delay(1, new Date(Date.now() + 60000).toUTCString()), 3);
  assert.equal(new RetryConfig({ respectRetryAfter: false }).delay(1, '20'), 0.5);
  assert.throws(() => p.delay(0));
  assert.throws(() => p.allowedMethods.push('POST'));
});
