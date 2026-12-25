import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { AsyncClient, RetryConfig, RequestCancelled } from '../src/index.js';

const libraryPath = process.env.HITCRONET_TEST_LIBRARY;
test('real Cronet: retry, method safety, exhaustion, OPTIONS and AbortSignal cancellation', { skip: !libraryPath }, async () => {
  const counts = new Map();
  const server = createServer((req, res) => {
    const key = req.method + req.url;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (req.url === '/slow') {
      setTimeout(() => { res.writeHead(200); res.end('slow'); }, 500);
      return;
    }
    const failed = req.url === '/exhaust' || count === 1;
    res.writeHead(failed ? 503 : 200, { 'content-type': 'text/plain', 'retry-after': '0' });
    res.end(failed ? 'retry' : 'done');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = new AsyncClient({ libraryPath, proxy: 'DIRECT', baseUrl: `http://127.0.0.1:${server.address().port}`, retry: new RetryConfig({ maxRetries: 2, backoffFactor: 0 }) });
  try {
    const get = await client.get('/get');
    assert.equal(get.status, 200); assert.equal(get.retryCount, 1); assert.equal(get.text, 'done');
    const post = await client.post('/post');
    assert.equal(post.status, 503); assert.equal(post.retryCount, 0); assert.equal(counts.get('POST/post'), 1);
    const exhausted = await client.get('/exhaust');
    assert.equal(exhausted.status, 503); assert.equal(exhausted.retryCount, 2); assert.equal(counts.get('GET/exhaust'), 3);
    const disabled = await client.get('/disabled', { retry: null });
    assert.equal(disabled.status, 503); assert.equal(counts.get('GET/disabled'), 1);
    const opt = await client.options('/options');
    assert.equal(opt.status, 200); assert.equal(opt.retryCount, 1);
    await assert.rejects(client.get('/bad', { retry: Infinity }), TypeError);
    await assert.rejects(client.get('/bad', { signal: AbortSignal.abort() }), RequestCancelled);
    const controller = new AbortController();
    const aborted = client.get('/slow', { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    await assert.rejects(aborted, RequestCancelled);
    assert.equal(counts.get('GET/slow'), 1);
    console.log('Cronet: GET retries=1; POST requests=1; exhaustion requests=3; null retry requests=1; OPTIONS retries=1; AbortSignal canceled one native request');
  } finally {
    await client.aclose();
    await new Promise(resolve => server.close(resolve));
  }
});
