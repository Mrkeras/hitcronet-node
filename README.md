# hitcronet-node

Node.js implementation of [hitcronet](https://github.com/mr-keras/hitcronet), intended to expose Cronet-backed HTTP requests from JavaScript.

> **Status: scaffold only.** The Cronet C API binding and request lifecycle are not implemented yet. `Client` throws a clear `HitCronetError`; this package does not silently use Node's `fetch`, which would have different TLS and HTTP behavior.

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

The first functional milestone is a Node-API native addon around the Cronet C API: engine lifecycle, asynchronous requests, response reads, cancellation/timeouts, then headers and platform packaging. Until that exists, the example above is design intent, not working functionality.

## License

MIT. Cronet binaries and profile data, when added, retain their upstream notices and must be distributed only with the corresponding license files.
