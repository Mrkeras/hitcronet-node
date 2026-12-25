import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { Client, WebSocketClosed, RequestTimeout } from '../src/index.js';
const libraryPath = process.env.HITCRONET_TEST_LIBRARY;
test('Cronet WebSocket text/binary echo, receive timeout and engine close', { skip: !libraryPath, timeout: 15000 }, async () => {
  const sockets = new Set();
  const server = createServer();
  const frame = (kind, bytes) => Buffer.concat([Buffer.from([0x80 | kind, bytes.length]), bytes]);
  server.on('upgrade', (req, socket, head) => {
    const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\nSec-WebSocket-Protocol: echo\r\n\r\n');
    let buffer = head;
    socket.on('data', data => {
      buffer = Buffer.concat([buffer, data]);
      while (buffer.length >= 2) {
        const opcode = buffer[0] & 15, length = buffer[1] & 127;
        if (length > 125 || !(buffer[1] & 128)) { socket.destroy(); return; }
        if (buffer.length < 6 + length) return;
        const mask = buffer.subarray(2,6), payload = Buffer.from(buffer.subarray(6,6+length));
        for (let i=0;i<length;i++) payload[i] ^= mask[i%4];
        buffer = buffer.subarray(6+length);
        if (opcode === 8) { socket.end(frame(8,payload)); return; }
        socket.write(frame(opcode,payload));
      }
    });
  });
  server.on('connection', socket => { sockets.add(socket); socket.on('error', () => {}); socket.on('close', () => sockets.delete(socket)); });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const client = new Client({libraryPath,proxy:'DIRECT'});
  try {
    const ws = client.websocket(`ws://127.0.0.1:${server.address().port}`,{ subprotocols:['echo'],timeout:2000 });
    await ws.ready(); assert.equal(ws.protocol,'echo');
    await ws.send('你好 Cronet'); assert.equal(await ws.recv(2000),'你好 Cronet');
    const binary=Buffer.from([0,255,1,128]); await ws.send(binary); assert.deepEqual(await ws.recv(2000),binary);
    await assert.rejects(ws.recv(10),RequestTimeout);
    await ws.send('after timeout'); assert.equal(await ws.recv(2000),'after timeout');
    await assert.rejects(ws.close(1005),RangeError);
    await ws.close(1000,'done'); await ws.close();
    await assert.rejects(ws.recv(),WebSocketClosed);
    const active = client.websocket(`ws://127.0.0.1:${server.address().port}`,{subprotocols:['echo']});
    await active.ready(); await client.close();
    assert.equal(active._closed,true);
    console.log('WEBSOCKET: UTF-8 and binary exact; subprotocol echo; recv timeout recovers; socket/client close exit normally');
  } finally { await client.close(); for(const s of sockets) s.destroy(); await new Promise(resolve=>server.close(resolve)); }
});
