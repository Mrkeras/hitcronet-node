import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, requests, get } from '../src/index.js';

test('requests compatibility exports preserve session and method names', () => {
  const session = requests.session({ retry: 0 });
  assert.ok(session instanceof Session);
  assert.equal(typeof requests.get, 'function');
  assert.equal(typeof requests.delete, 'function');
  return session.close();
});
