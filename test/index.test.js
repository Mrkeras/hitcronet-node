import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, HTTPError, HitCronetError, RequestError, RequestTimeout, Response, RetryConfig, TLSConfig } from '../src/index.js';

test('Client uses the bundled Cronet library and reports invalid custom paths', () => {
  const client = new Client({ proxy: 'DIRECT' });
  assert.equal(client.isClosed, false);
  return client.close().then(() => {
    assert.throws(() => new Client({ libraryPath: '/definitely/missing/libcronet.dylib' }), { name: 'HitCronetError' });
  });
});

test('response helpers expose buffered content and status behavior', async () => {
  const response = new Response({ url: 'https://example.test/', status: 200, reason: 'OK', protocol: 'h2', headers: [['content-type', 'text/plain']], body: Buffer.from('one\ntwo') });
  assert.equal(response.ok, true);
  assert.equal(response.text, 'one\ntwo');
  assert.deepEqual([...response.iterLines()], ['one', 'two']);
  assert.equal((await response.bytes()).toString(), 'one\ntwo');
  assert.throws(() => new Response({ url: '/', status: 500, reason: 'bad', headers: [], body: Buffer.alloc(0) }).raiseForStatus(), HTTPError);
});

test('configuration classes are constructible', () => {
  const ja3 = '771,4865-4866-4867,0-5-10-11-13-16-43-51,29-23,0';
  assert.equal(new TLSConfig({ ja3 }).toNativeOptions().hitcronet_tls_profile.ciphers[0], 4865);
  assert.equal(new RetryConfig({ maxRetries: 2 }).maxRetries, 2);
  assert.equal(new RequestTimeout('late').name, 'RequestTimeout');
  assert.equal(new RequestError('failed').name, 'RequestError');
  assert.equal(typeof HitCronetError, 'function');
});
