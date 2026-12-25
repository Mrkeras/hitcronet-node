import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { AsyncClient, RequestTimeout, get } from '../src/index.js';
const libraryPath = process.env.HITCRONET_TEST_LIBRARY;
test('Cronet streams before EOF, reads on demand, and closes early', { skip: !libraryPath, timeout: 15000 }, async () => {
  let ended = false, release;
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.write('first\n');
    release = () => { ended = true; res.end('second\n'); };
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const client = new AsyncClient({ libraryPath, proxy: 'DIRECT', timeout: 3000 });
  try {
    const response = await client.get(url, { stream: true });
    assert.equal(ended, false);
    const iterator = response.aiterContent();
    const first = await iterator.next();
    assert.equal(first.value.toString(), 'first\n'); assert.equal(ended, false);
    release();
    const chunks = [first.value]; for await (const chunk of iterator) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString(), 'first\nsecond\n');
    const early = await client.get(url, { stream: true });
    const reader = early.aiterContent(); await reader.next(); await reader.return();
    // Streamed module-level requests retain their engine until response.close.
    const standalone = await get(url, { libraryPath, proxy: 'DIRECT', stream: true });
    await standalone.close();
    const timeout = await client.get(url, { stream: true, timeout: 30 });
    await assert.rejects(timeout.bytes(), RequestTimeout);
    console.log('STREAM: first chunk received before server EOF; full content exact; early return/close and timeout completed');
  } finally { await client.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
