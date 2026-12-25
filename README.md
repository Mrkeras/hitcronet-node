# hitcronet-node

Node.js implementation of [hitcronet](https://github.com/mr-keras/hitcronet), intended to expose Cronet-backed HTTP requests from JavaScript.

> **Status: early native core.** The Node-API addon now starts the bundled Cronet engine and supports asynchronous buffered requests, response headers/body, user agent, proxy, certificate verification, and client shutdown. Streaming, uploads, retries, TLS/JA3/JA4 profiles, WebSockets, and platform packaging are still being added. The package does not silently use Node's `fetch`, which would have different TLS and HTTP behavior.

## Requirements

- Node.js 20+
- A Cronet native library built with the hitcronet patches for each supported platform

## Development

```sh
npm test
npm run lint
```

## Planned API

```js
import { Client } from 'hitcronet-node';

const client = new Client({ timeout: 30_000 });
try {
  const response = await client.get('https://example.com');
  console.log(response.status, response.protocol, await response.text());
} finally {
  await client.close();
}
```

Build the local addon with `npm run build:native`. Set `HITCRONET_LIBRARY` to a Cronet library built with the hitcronet patches, or pass `libraryPath` to `Client`. The next milestones are cancellation/timeouts, streaming, uploads, profiles, WebSockets, and platform packaging.

## License

MIT. Cronet binaries and profile data, when added, retain their upstream notices and must be distributed only with the corresponding license files.
