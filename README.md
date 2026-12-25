# hitcronet

Node.js implementation of [hitcronet](https://github.com/mr-keras/hitcronet), intended to expose Cronet-backed HTTP requests from JavaScript.

The package includes the Cronet libraries for macOS arm64, Linux x64, and Windows x64. It builds the Node-API addon during installation and starts the matching bundled Cronet library automatically. Buffered requests, uploads, multipart forms, redirects, retries, streaming, WebSockets, response headers/body, proxy, cancellation, sessions, browser profiles, and client shutdown are implemented. TLS, JA3, JA4, and HTTP/2 profile validation are included.

## Installation

```sh
npm install hitcronet
```

## Requirements

- Node.js 20+
- A C++ compiler is needed only when npm builds the Node-API addon during installation.

## Development

```sh
npm test
npm run lint
```

## Planned API

```js
import { Client } from 'hitcronet';

const client = new Client({ timeout: 30_000 });
try {
  const response = await client.get('https://example.com');
  console.log(response.status, response.protocol, await response.text());
} finally {
  await client.close();
}
```

The package selects the bundled Cronet library for the current OS and CPU (macOS arm64, Linux x64, or Windows x64). Pass `libraryPath` or set `HITCRONET_LIBRARY` only when using a custom Cronet build. The included native binaries retain the notices in `THIRD_PARTY_NOTICES.txt`.

## License

MIT. Cronet binaries and profile data, when added, retain their upstream notices and must be distributed only with the corresponding license files.
