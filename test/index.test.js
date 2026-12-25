import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, HitCronetError } from '../src/index.js';

test('Client requires a Cronet library path', () => {
  assert.throws(() => new Client(), { name: 'HitCronetError' });
  assert.equal(typeof HitCronetError, 'function');
});
