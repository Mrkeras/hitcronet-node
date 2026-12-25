<div align="center">

# 🌐 hitcronet

### A Node.js HTTP client backed by the Chromium Cronet network stack

**Promise requests · reusable sessions · streaming · uploads · WebSocket**<br>
**TLS / JA3 / JA4 profiles · HTTP/2 configuration · native Node-API addon**

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Cronet](https://img.shields.io/badge/Cronet-145.0.7632.218-4285F4?logo=googlechrome&logoColor=white)](https://chromium.googlesource.com/chromium/src/+/main/components/cronet/)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)
[![Bundled platforms](https://img.shields.io/badge/Bundled-macOS%20arm64%20%7C%20Linux%20x64%20%7C%20Windows%20x64-2ea44c)](#platforms-and-installation)

[简体中文](README.md) · [Installation](#installation) · [Quick start](#quick-start) · [API](#api-cheat-sheet) · [TLS profiles](#tls-ja3ja4-and-browser-samples) · [Testing](#development-and-regression)

</div>

## Overview

`hitcronet` is the Node.js implementation of [the Python hitcronet project](https://github.com/mr-keras/hitcronet). It calls the Chromium Cronet C API through a Node-API addon and exposes Promise-based requests, reusable clients, on-demand response streams, uploads, retries, and WebSockets.

The package includes Cronet libraries for macOS arm64, Linux x64, and Windows x64. npm builds a small native addon during installation and the runtime selects the bundled Cronet library for the current OS and CPU.

```text
JavaScript / TypeScript
        │
        ├─ get() / post() / requests → one-shot and compatibility entry points
        └─ Client / AsyncClient / Session → reusable clients
                         ↓
                  Node-API addon
                         ↓
              Chromium Cronet + BoringSSL
```

This is an HTTP client. It does not execute page JavaScript or provide a DOM, browser rendering, or disk-backed browser profile. A browser profile is a captured handshake/request sample, not a complete browser emulator and not a guarantee of any site's detection result.

## Features

| Area | Supported behavior | Node.js API |
| :-- | :-- | :-- |
| Requests | GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS, generic `request()` | `client.get()`, `request()`, `get()` |
| Reuse | Cookies, default headers, base URL, connection and Engine reuse | `Client`, `Session`, `session()` |
| HTTP | HTTP/1.1 and HTTP/2; Cronet can negotiate QUIC/HTTP/3 when available | `response.protocol`, `enableHttp2`, `enableQuic` |
| Bodies | Raw `Buffer`, strings, form objects, JSON | `body`, `data`, `json` |
| Uploads | Multipart fields and files | `files` |
| Responses | Status, reason, Headers, Buffer, text, JSON, ArrayBuffer | `Response` |
| Streaming | On-demand chunks, early close, line iteration, file output | `stream: true`, `aiterContent()`, `save()` |
| Redirects | Follow switch and redirect limit | `followRedirects`, `maxRedirects` |
| Retries | Backoff, Retry-After, status and method limits | `RetryConfig`, `retry` |
| Timeout and cancellation | Request deadline, AbortSignal, WebSocket receive timeout | `timeout`, `signal` |
| Proxy | Cronet proxy rules and explicit direct mode | `proxy`, for example `DIRECT` |
| TLS | TLS options, JA3, JA4, ClientHello parsing | `TLSConfig`, `JA3Fingerprint`, `JA4Fingerprint` |
| HTTP/2 fingerprint | SETTINGS, window update, pseudo-header order, HEADERS priority | `HTTP2Config` |
| Browser samples | Built-in profiles, loading, registration, random choice | `availableProfiles()`, `getProfile()` |
| WebSocket | `ws://` / `wss://`, text, binary, Origin, subprotocols | `client.websocket()` |
| Lifecycle | Idempotent close and cleanup of requests, streams, and sockets | `close()`, `aclose()` |

The negotiated protocol depends on Cronet, the server, the proxy, and the network. `enableQuic` is enabled by default, but `h3` still requires server Alt-Svc, reachable UDP, and valid certificate verification. `HTTP2Config` affects h2 only; it does not rewrite QUIC transport parameters or HTTP/3 SETTINGS.

## Installation

Node.js 20 or newer and a C++17 compiler are required. npm runs `scripts/build-native.js` during installation to compile the Node-API addon:

```sh
npm install hitcronet
```

The package already contains the Cronet libraries. You do not need to download Cronet or configure a library path for normal use. If npm is run with `--ignore-scripts`, the addon is not built and imports will fail.

### Platforms and architectures

| Platform | Bundled library | Status |
| :-- | :-- | :-- |
| macOS arm64 | `vendor/macos-arm64/*.dylib` | Real Cronet regression completed in this repository |
| Linux x64 | `vendor/linux-x64/*.so` | Included; build the addon on the target Linux host |
| Windows x64 | `vendor/windows-x64/*.dll` | Included; use MSVC `cl.exe` or a compatible toolchain |

The current package does not include macOS x64, Linux arm64, or Windows arm64 libraries. The Node process architecture must match the bundled platform directory.

### Custom Cronet library

Pass a custom dynamic library when creating a client:

```js
import { Client } from 'hitcronet';

const client = new Client({
  libraryPath: '/opt/cronet/libcronet.custom.dylib',
});
await client.close();
```

The library must export the Cronet C API used by this binding. Third-party notices for native libraries and profile data are in [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt).

## Quick start

### One request

```js
import { get } from 'hitcronet';

const response = await get('https://example.com', { timeout: 30_000 });
response.raiseForStatus();
console.log(response.status, response.protocol, response.text);
```

One-shot helpers create and close a temporary client. Buffered responses can be read immediately. A streaming response keeps the native request alive until it is consumed or closed.

### Reuse a client

```js
import { Client } from 'hitcronet';

const client = new Client({
  baseUrl: 'https://example.com/api',
  timeout: 30_000,
  headers: { accept: 'application/json' },
  cookies: { language: 'en-US' },
  proxy: 'DIRECT',
});

try {
  const response = await client.get('/status', { params: { detail: 1 } });
  response.raiseForStatus();
  console.log(response.json());
} finally {
  await client.close();
}
```

`AsyncClient` shares the same Promise API as `Client` and adds `aclose()`. `Session` is a compatibility alias for `Client`.

### Requests-style entry points

```js
import { requests } from 'hitcronet';

const response = await requests.get('https://example.com', {
  headers: { accept: 'application/json' },
});
console.log(response.status, response.text);

const session = requests.session({ profile: 'chrome158' });
try {
  const result = await session.post('https://example.com/api', {
    json: { message: 'hello' },
  });
  console.log(result.status);
} finally {
  await session.close();
}
```

`requests` is a JavaScript compatibility surface, not a full port of Python `requests`. It exports `request`, `get`, `head`, `post`, `put`, `patch`, `delete`, `options`, and `session`.

## API cheat sheet

### Top-level exports

```js
import {
  request, get, head, post, put, patch, del, options,
  Client, AsyncClient, Session, Response,
  RetryConfig, TLSConfig, HTTP2Config,
  JA3Fingerprint, JA4Fingerprint, ClientHello,
  WebSocket, AsyncWebSocket, requests,
  availableProfiles, getProfile, registerProfile,
} from 'hitcronet';
```

| Export | Purpose |
| :-- | :-- |
| `get()` / `post()` / `request()` | One-shot Promise requests with temporary client cleanup |
| `Client` | Reusable Cronet client with streaming, downloads, and WebSocket |
| `AsyncClient` | Async naming alias with `aclose()` |
| `Session` / `session()` | Reuses headers, cookies, proxy settings, and Engine |
| `Response` | Status, Headers, buffers, JSON, streams, and file output |
| `RetryConfig` | Retry budget, backoff, and Retry-After handling |
| `TLSConfig` | TLS, JA3, JA4, and extended handshake configuration |
| `HTTP2Config` | HTTP/2 SETTINGS and pseudo-header configuration |
| `availableProfiles()` / `getProfile()` / `registerProfile()` | Browser sample management |
| `HitCronetError`, `RequestError`, `RequestTimeout`, `RequestCancelled`, `HTTPError` | Error types |

### Request options

`Client` options:

- `timeout`: total request timeout in milliseconds, default `30000`.
- `headers`, `cookies`, `baseUrl`: default headers, cookies, and relative URL base.
- `proxy`: Cronet proxy rules; use `DIRECT` for explicit direct mode.
- `verify`: certificate verification, enabled by Cronet by default.
- `profile`, `random`, `userAgent`: sample selection or User-Agent override.
- `tls`, `http2`: `TLSConfig` / `HTTP2Config` or accepted raw configurations.
- `enableQuic`, `enableHttp2`, `enableBrotli`: protocol and compression switches.
- `followRedirects`, `maxRedirects`: redirect policy; defaults are follow and 10.
- `retry`: `RetryConfig`, a non-negative integer, or `null` to disable retries.
- `libraryPath`: custom Cronet dynamic library path.

Per-request options:

- `params`: query parameters.
- `headers`: request-specific header overrides.
- `body`: raw string or `Buffer`.
- `data`: object encoded as `application/x-www-form-urlencoded`; strings and buffers are sent as-is.
- `json`: JSON serialization with `application/json`.
- `files`: multipart files. A value can be a Buffer, string, or `{ content, filename, contentType }`.
- `stream`: set `true` for on-demand response chunks.
- `timeout`, `followRedirects`, `maxRedirects`, `retry`: per-request overrides.
- `signal`: a standard `AbortSignal`.

### Bodies and uploads

```js
import { Client } from 'hitcronet';

const client = new Client({ proxy: 'DIRECT' });
try {
  await client.post('https://example.com/json', { json: { id: 1 } });
  await client.post('https://example.com/form', { data: { a: '1', tag: 'node' } });
  await client.put('https://example.com/raw', { body: Buffer.from('raw bytes') });
  await client.post('https://example.com/upload', {
    data: { title: 'photo' },
    files: {
      file: {
        content: Buffer.from('file bytes'),
        filename: 'photo.txt',
        contentType: 'text/plain',
      },
    },
  });
} finally {
  await client.close();
}
```

### Response and status handling

```js
const response = await client.get('https://example.com/data');
console.log(response.status, response.statusCode, response.reason);
console.log(response.url, response.protocol);
console.log(response.headers.get('content-type'));
console.log(response.text);              // buffered response
console.log(response.json());
console.log((await response.bytes()).length);
response.raiseForStatus();               // throws HTTPError for 4xx/5xx
```

Common properties and methods are `ok`, `status`, `statusCode`, `reason`, `url`, `protocol`, `headers`, `body`, `content`, `text`, `json()`, `bytes()`, `textAsync()`, `arrayBuffer()`, `getHeader()`, `iterContent()`, `iterLines()`, `aiterContent()`, `save()`, `close()`, and `raiseForStatus()`.

### Real on-demand streaming and downloads

```js
const response = await client.get('https://example.com/large.bin', {
  stream: true,
});
try {
  for await (const chunk of response.aiterContent(64 * 1024)) {
    // chunk is a Buffer; the next chunk is requested on demand
    process.stdout.write(`received ${chunk.length} bytes\n`);
  }
} finally {
  await response.close();
}

await client.download(
  'https://example.com/archive.zip',
  './archive.zip',
  { timeout: 60_000 },
);
```

A network stream has one reader. Call `response.close()` when leaving early; `aiterContent()` also closes the stream when it ends or exits with an error. Buffered responses can use the synchronous `iterContent()` and `iterLines()` iterators.

### Cookies, redirects, and base URL

```js
const client = new Client({
  baseUrl: 'https://example.com/api/',
  cookies: { language: 'en-US' },
  followRedirects: true,
  maxRedirects: 10,
});
const response = await client.get('/login');
```

The client sends initial cookies and stores response `Set-Cookie` values in memory. Cookies remain inside the current Client/Session. Redirects are followed by default and can be disabled with `followRedirects: false`.

## Retries

Retries are disabled by default. Pass a `RetryConfig` to enable them:

```js
import { Client, RetryConfig } from 'hitcronet';

const retry = new RetryConfig({
  maxRetries: 3,
  backoffFactor: 0.5,
  maxDelay: 10,
  allowedMethods: ['GET', 'HEAD', 'OPTIONS'],
  statusCodes: [429, 502, 503, 504],
  respectRetryAfter: true,
});

const client = new Client({ retry, timeout: 30_000 });
try {
  const response = await client.get('https://example.com/api');
  console.log(response.retryCount);
  await client.post('https://example.com/api', { retry: null });
} finally {
  await client.close();
}
```

The default safe methods are `GET`, `HEAD`, `OPTIONS`, `PUT`, and `DELETE`. Add `POST` or `PATCH` only when replaying the request is safe for the application. Status retries cover `429`, `502`, `503`, and `504`; exponential backoff is bounded by `maxDelay`, and `Retry-After` can provide the wait. Certificate errors, explicit cancellation, and invalid parameters are not retried. An exhausted status retry returns the final response; an exhausted transport retry throws the last error.

## Timeout and cancellation

```js
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 100);
try {
  await client.get('https://example.com/slow', {
    timeout: 5_000,
    signal: controller.signal,
  });
} catch (error) {
  if (error.name === 'RequestCancelled') console.log('request cancelled');
} finally {
  clearTimeout(timer);
}
```

`timeout` is measured in milliseconds. Cancellation stops the native Cronet request and throws `RequestCancelled`; a deadline throws `RequestTimeout`.

## TLS, JA3/JA4, and browser samples

### TLS configuration

```js
import { Client, TLSConfig } from 'hitcronet';

const tls = new TLSConfig({
  cipherSuites: ['TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256'],
  curves: ['X25519', 'P-256'],
  alpn: ['h2', 'http/1.1'],
  permuteExtensions: false,
});

const client = new Client({ tls, proxy: 'DIRECT' });
try {
  console.log((await client.get('https://example.com')).protocol);
} finally {
  await client.close();
}
```

### Raw JA3 / JA4 fields

Hashes are for comparison only; they cannot recover the original cipher and extension order. Pass a raw JA3 or JA4 value:

```js
import { Client, JA3Fingerprint, TLSConfig } from 'hitcronet';

const rawJA3 = '771,4865-4866-4867,0-5-10-11-13-16-43-51,29-23,0';
const parsed = JA3Fingerprint.parse(rawJA3);
console.log(parsed.hash, parsed.normalizedHash);

const client = new Client({ tls: TLSConfig.fromJA3(rawJA3) });
```

`JA4Fingerprint.parse()`, `TLSConfig.fromJA4()`, and `TLSConfig.fromFingerprint()` are also available. `ClientHello.fromBytes()` parses a TLS handshake record into the fields needed for JA3/JA4. The validators reject unsupported suites, extensions, groups, signatures, ALPN values, and inconsistent versions.

### HTTP/2 configuration

```js
import { Client, HTTP2Config } from 'hitcronet';

const http2 = HTTP2Config.fromAkamai(
  '1:65536;2:0;4:6291456;6:262144|15663105|0|m,a,s,p',
);
const client = new Client({ http2 });
```

`HTTP2Config` controls SETTINGS, connection window update, pseudo-header order, and HEADERS priority. Standalone PRIORITY frames are unsupported; the configuration only applies when h2 is negotiated.

### Built-in profiles

```js
import { availableProfiles, getProfile, registerProfile, Client } from 'hitcronet';

console.log(availableProfiles());
const chrome = getProfile('chrome158');
registerProfile('my-browser', chrome);

const client = new Client({
  profile: 'chrome158',
  userAgent: chrome.user_agent,
});
```

`profile` loads and selects a built-in sample and applies its User-Agent. To send the sample's raw JA3/JA4 and HTTP/2 fields to Cronet, compose the configuration explicitly:

```js
const profile = getProfile('chrome158');
const client = new Client({
  userAgent: profile.user_agent,
  tls: TLSConfig.fromFingerprint(profile),
  http2: HTTP2Config.fromAkamai(profile.akamai_text),
});
```

`getProfile()` returns an independent object. `registerProfile()` is process-local and does not write to disk. `random: true` chooses one available profile during client initialization.

## WebSocket

```js
const ws = client.websocket('wss://example.com/socket', {
  subprotocols: ['chat'],
  origin: 'https://example.com',
  headers: { 'x-client': 'hitcronet' },
  timeout: 5_000,
});

await ws.ready();
await ws.send('hello');
console.log(await ws.recv(5_000));
await ws.send(Buffer.from([0, 1, 2]));
console.log(await ws.recv(5_000));
await ws.close(1000, 'done');
```

Text and `Uint8Array`/Buffer binary messages are supported. `recv(timeout)` returns a string or Buffer; a timeout throws `RequestTimeout`, and a remote close throws `WebSocketClosed`. WebSockets reuse the client's Cronet Engine, proxy, certificate settings, and headers.

## Lifecycle and errors

Use `try/finally` so clients, response streams, and WebSockets are always closed:

```js
const client = new Client();
try {
  // requests
} finally {
  await client.close();
}
```

`close()` is idempotent. It waits for active requests, streams, and WebSockets to be cleaned up. Error classes include:

- `HitCronetError`: addon, Engine, or client state error.
- `RequestError`: network request failure.
- `RequestTimeout`: request or WebSocket timeout.
- `RequestCancelled`: AbortSignal or client-close cancellation.
- `HTTPError`: `raiseForStatus()` found a 4xx/5xx response.
- `WebSocketError`, `WebSocketClosed`: WebSocket failure and close.

## Development and regression

```sh
npm install
npm run lint
npm test
```

The default suite runs without real network traffic. Execute the native Cronet regression by pointing the test environment at the platform library:

```sh
HITCRONET_TEST_LIBRARY="$PWD/vendor/macos-arm64/libcronet.145.0.7632.218.dylib" npm test
```

The current macOS arm64 native regression is **13 passed, 0 failed, 0 skipped**. It covers retry safety, AbortSignal cancellation, real on-demand streaming, early stream close, WebSocket text/binary messages, receive timeout, and client shutdown. This repository does not claim a real Linux x64 or Windows x64 runtime regression on the current machine; those Cronet binaries are included in the package.

Inspect the npm package before publishing:

```sh
npm pack --dry-run
```

After logging in with an npm account, publish the package as `hitcronet`:

```sh
npm login
npm publish --access public
```

## Known limits

- This package is a Node.js HTTP client. It does not provide a DOM, page rendering, browser extensions, or a JavaScript execution environment.
- A profile is a validated TLS/HTTP2 sample, not a claim of full browser replication.
- Libraries are distributed by OS and CPU. Other architectures require building Cronet and the addon yourself.
- Custom CA bundles and client certificates depend on the supported Cronet version and native extension surface; validate them against your target build.
- HTTP/3 negotiation depends on the server, UDP, proxy, Alt-Svc, and certificate verification. `enableQuic: true` alone cannot guarantee `h3`.

## Third-party notices

Cronet binaries and profile data retain their upstream licenses. See [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt) and [`profiles/THIRD_PARTY_NOTICES.txt`](profiles/THIRD_PARTY_NOTICES.txt). Project code is MIT licensed.
