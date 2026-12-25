import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, HitCronetError } from '../src/index.js';

test('Client fails explicitly until the Cronet native binding exists', () => {
  assert.throws(() => new Client(), {
    name: 'HitCronetError',
    message: /native binding is not implemented/
  });
  assert.equal(typeof HitCronetError, 'function');
});
