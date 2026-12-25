import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let native;
let nativeLoadError;
try {
  native = require('../build/Release/hitcronet.node');
} catch (error) {
  nativeLoadError = error;
}

function bundledLibraryPath() {
  const platform = {
    darwin: 'macos',
    linux: 'linux',
    win32: 'windows',
  }[process.platform];
  const arch = {
    arm64: 'arm64',
    x64: 'x64',
  }[process.arch];
  if (!platform || !arch) return undefined;
  const extension = process.platform === 'darwin' ? 'dylib' : process.platform === 'win32' ? 'dll' : 'so';
  const prefix = process.platform === 'win32' ? 'cronet' : 'libcronet';
  const path = fileURLToPath(new URL(`../vendor/${platform}-${arch}/${prefix}.145.0.7632.218.${extension}`, import.meta.url));
  return existsSync(path) ? path : undefined;
}

export class HitCronetError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class RequestError extends HitCronetError {}
export class RequestTimeout extends RequestError {}
export class RequestCancelled extends RequestError {}
export class HTTPError extends HitCronetError {}
export class WebSocketError extends RequestError {}
export class WebSocketClosed extends WebSocketError {}

export { TLSConfig, JA3Fingerprint, JA4Fingerprint, ClientHello, HTTP2Config, alpnCode } from './fingerprint.js';
import { TLSConfig, HTTP2Config } from './fingerprint.js';
export { availableProfiles, getProfile, registerProfile } from './profiles.js';
import { availableProfiles, getProfile } from './profiles.js';

export class RetryConfig {
  constructor(options = {}) {
    this.maxRetries = options.maxRetries ?? 3;
    this.backoffFactor = options.backoffFactor ?? 0.5;
    this.maxDelay = options.maxDelay ?? 30;
    this.allowedMethods = options.allowedMethods ?? ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];
    this.statusCodes = options.statusCodes ?? [429, 502, 503, 504];
    this.respectRetryAfter = options.respectRetryAfter ?? true;
    if (!Number.isSafeInteger(this.maxRetries) || this.maxRetries < 0) throw new RangeError('maxRetries must be a non-negative safe integer');
    for (const key of ['backoffFactor', 'maxDelay']) {
      if (typeof this[key] !== 'number' || !Number.isFinite(this[key]) || this[key] < 0) throw new RangeError(`${key} must be finite and non-negative`);
    }
    if (!Array.isArray(this.allowedMethods) || this.allowedMethods.some(m => typeof m !== 'string' || !/^[A-Za-z]+$/.test(m))) throw new TypeError('allowedMethods must be an array of HTTP method names');
    if (!Array.isArray(this.statusCodes) || this.statusCodes.some(s => !Number.isInteger(s) || s < 400 || s > 599)) throw new RangeError('statusCodes must be an array of HTTP error statuses');
    if (typeof this.respectRetryAfter !== 'boolean') throw new TypeError('respectRetryAfter must be boolean');
    this.allowedMethods = Object.freeze(this.allowedMethods.map(m => m.toUpperCase()));
    this.statusCodes = Object.freeze([...this.statusCodes]);
    Object.freeze(this);
  }
  delay(retryNumber, retryAfter = null) {
    if (!Number.isSafeInteger(retryNumber) || retryNumber < 1) throw new RangeError('retryNumber must be a positive safe integer');
    if (this.respectRetryAfter && retryAfter) {
      const text = String(retryAfter).trim();
      const seconds = /^\d+$/.test(text) ? Number(text) : (Date.parse(text) - Date.now()) / 1000;
      if (!Number.isNaN(seconds)) return Math.min(this.maxDelay, Math.max(0, seconds));
    }
    return Math.min(this.maxDelay, this.backoffFactor * 2 ** Math.min(retryNumber - 1, 60));
  }
}

function retryConfig(value) {
  if (value instanceof RetryConfig) return value;
  if (value === null || value === undefined) return new RetryConfig({ maxRetries: 0 });
  if (Number.isSafeInteger(value) && value >= 0) return new RetryConfig({ maxRetries: value });
  throw new TypeError('retry must be a RetryConfig, non-negative safe integer, or null');
}

function encodeMultipart(data, files) {
  const boundary = `----hitcronet-${Math.random().toString(16).slice(2)}`;
  const chunks = [];
  const fields = data && typeof data === 'object' && !Buffer.isBuffer(data) ? Object.entries(data) : [];
  for (const [name, value] of fields) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${String(value)}\r\n`));
  }
  for (const [name, input] of Object.entries(files ?? {})) {
    const item = Buffer.isBuffer(input) || input instanceof Uint8Array ? { content: Buffer.from(input), filename: name } : typeof input === 'string' ? { content: Buffer.from(input), filename: name } : input;
    if (!item || item.content === undefined) throw new TypeError(`Invalid multipart file: ${name}`);
    const content = Buffer.isBuffer(item.content) ? item.content : Buffer.from(item.content);
    const filename = item.filename ?? name;
    const type = item.contentType ?? 'application/octet-stream';
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`), content, Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

export class Response {
  constructor(raw) {
    this.url = raw.url;
    this.status = raw.status;
    this.statusCode = raw.status;
    this.reason = raw.reason;
    this.protocol = raw.protocol;
    this.headers = new Headers(raw.headers);
    this._body = Buffer.from(raw.body);
    this.body = this._body;
    this._network = raw.network ?? null;
    this._consumed = false;
  }
  get ok() { return this.status >= 200 && this.status < 400; }
  get content() { if (this._network) throw new TypeError('Use await response.bytes() for a network stream'); return this._body; }
  get text() { return this.content.toString('utf8'); }
  get status_code() { return this.status; }
  getHeader(name, fallback = undefined) { return this.headers.get(name) ?? fallback; }
  getHeaders(name) { const value = this.headers.get(name); return value === null ? [] : [value]; }
  json() { return JSON.parse(this.text); }
  async arrayBuffer() { const bytes = await this.bytes(); return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); }
  async bytes() {
    if (this._network) {
      const chunks = []; for await (const chunk of this.aiterContent()) chunks.push(chunk);
      this._body = Buffer.concat(chunks); this.body = this._body; this._network = null;
    }
    return Buffer.from(this._body);
  }
  async textAsync() { return (await this.bytes()).toString('utf8'); }
  *iterContent(chunkSize = 65536) {
    if (!Number.isInteger(chunkSize) || chunkSize <= 0) throw new RangeError('chunkSize must be a positive integer');
    if (this._network) throw new TypeError('Use aiterContent for a network stream');
    for (let offset = 0; offset < this._body.length; offset += chunkSize) yield this._body.subarray(offset, offset + chunkSize);
  }
  iter_content(chunkSize = 65536) { return this.iterContent(chunkSize); }
  async *aiterContent(chunkSize = 65536) {
    if (!Number.isInteger(chunkSize) || chunkSize <= 0) throw new RangeError('chunkSize must be positive');
    if (!this._network) { yield* this.iterContent(chunkSize); return; }
    if (this._consumed) throw new TypeError('Streaming response has already been consumed');
    this._consumed = true;
    try {
      while (true) {
        const item = await this._network.next(); if (item.done) return;
        for (let offset = 0; offset < item.value.length; offset += chunkSize) yield item.value.subarray(offset, offset + chunkSize);
      }
    } finally { await this.close(); }
  }
  aiter_content(chunkSize = 65536) { return this.aiterContent(chunkSize); }
  *iterLines(chunkSize = 65536) {
    let pending = '';
    for (const chunk of this.iterContent(chunkSize)) {
      pending += chunk.toString('utf8');
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      yield* lines;
    }
    if (pending) yield pending;
  }
  iter_lines(chunkSize = 65536) { return this.iterLines(chunkSize); }
  async save(destination, chunkSize = 65536) {
    const { open } = await import('node:fs/promises');
    const file = await open(destination, 'w');
    try { for await (const chunk of this.aiterContent(chunkSize)) await file.writeFile(chunk); }
    finally { await file.close(); }
    return destination;
  }
  async close() { if (this._network) await this._network.close(); }
  raiseForStatus() {
    if (this.status >= 400) throw new HTTPError(`${this.status} ${this.reason} for url: ${this.url}`);
    return this;
  }
}

class NetworkBody {
  constructor() {
    this.id = 0; this.ended = false; this.error = null; this.pending = null;
    this.completion = new Promise(resolve => { this.finish = resolve; });
  }
  event(value) {
    if (Buffer.isBuffer(value)) {
      const resolve = this.pending?.resolve; this.pending = null;
      if (resolve) resolve({ value, done: false });
    } else {
      this.ended = true;
      if (value instanceof Error) this.error = /timed out/i.test(value.message) ? new RequestTimeout(value.message) : new RequestCancelled(value.message);
      if (this.pending) {
        if (this.error) this.pending.reject(this.error); else this.pending.resolve({ done: true });
        this.pending = null;
      }
      this.finish();
    }
  }
  next() {
    if (this.error) return Promise.reject(this.error);
    if (this.ended) return Promise.resolve({ done: true });
    if (this.pending) return Promise.reject(new TypeError('Only one stream reader is permitted'));
    return new Promise((resolve, reject) => { this.pending = { resolve, reject }; native.streamControl(this.id, false); });
  }
  async close() {
    if (!this.ended) native.streamControl(this.id, true);
    await this.completion;
  }
}

export class Client {
  constructor(options = {}) {
    if (!native) throw new HitCronetError(`Cannot load hitcronet native addon: ${nativeLoadError?.message ?? 'unknown error'}`);
    const retry = retryConfig(options.retry);
    if (options.profile !== undefined && options.tls !== undefined) throw new TypeError('profile cannot be combined with tls');
    const profile = options.profile === undefined && !options.random ? undefined : getProfile(options.random ? 'random' : options.profile);
    const tls
 = options.tls instanceof TLSConfig ? options.tls.toNativeOptions() : options.tls ? TLSConfig.fromFingerprint(options.tls).toNativeOptions() : undefined;
    const http2 = options.http2 instanceof HTTP2Config ? options.http2.toNativeOptions() : options.http2 ? HTTP2Config.fromAkamai(options.http2).toNativeOptions() : undefined;
    const result = native.createClient({
      libraryPath: options.libraryPath ?? bundledLibraryPath(),
      userAgent: options.userAgent ?? profile?.user_agent,
      proxy: options.proxy,
      verify: options.verify,
      enableQuic: options.enableQuic,
      enableHttp2: options.enableHttp2,
      enableBrotli: options.enableBrotli,
      experimentalOptions: options.experimentalOptions ?? (tls || http2 ? JSON.stringify({ ...(tls ?? {}), ...(http2 ?? {}) }) : undefined),
    });
    if (result instanceof Error) throw new HitCronetError(result.message);
    this._handle = result;
    this._closed = false;
    this._pending = new Set();
    this._streams = new Set();
    this._websockets = new Set();
    this.timeout = options.timeout ?? 30000;
    this.retry = retry;
    this.followRedirects = options.followRedirects ?? true;
    this.maxRedirects = options.maxRedirects ?? 10;
    this.headers = { ...(options.headers ?? {}) };
    this.baseUrl = options.baseUrl ? String(options.baseUrl).replace(/\/$/, '') + '/' : null;
    this.cookies = new Map(Object.entries(options.cookies ?? {}));
  }
  async request(method, url, options = {}) {
    if (this._closed) throw new HitCronetError('Client is closed');
    if (options.signal?.aborted) throw new RequestCancelled('Request cancelled');
    if (options.signal !== undefined && typeof options.signal.addEventListener !== 'function') throw new TypeError('signal must be an AbortSignal');
    const policy = retryConfig(options.retry === undefined ? this.retry : options.retry);
    if (typeof url !== 'string') throw new TypeError('url must be a string');
    if (this.baseUrl) url = new URL(url, this.baseUrl).href;
    if (!/^https?:\/\//i.test(url)) throw new TypeError('url must be an absolute http:// or https:// URL');
    const requestOptions = {
      method: String(method).toUpperCase(), url,
      timeout: options.timeout ?? this.timeout,
      followRedirects: options.followRedirects ?? this.followRedirects,
      maxRedirects: options.maxRedirects ?? this.maxRedirects,
    };
    if (options.params !== undefined) {
      const query = new URLSearchParams(options.params).toString();
      if (query) url += (url.includes('?') ? '&' : '?');
      if (query) url += query;
      requestOptions.url = url;
    }
    const headers = { ...this.headers, ...(options.headers ?? {}) };
    const cookie = [...this.cookies].map(([key, val]) => `${key}=${val}`).join('; ');
    if (cookie && !Object.keys(headers).some(key => key.toLowerCase() === 'cookie')) headers.cookie = cookie;
    if (Object.keys(headers).length) requestOptions.headers = headers;
    if (options.files !== undefined) {
      const multipart = encodeMultipart(options.data, options.files);
      requestOptions.body = multipart.body;
      requestOptions.headers = { ...headers, 'content-type': multipart.contentType };
    } else if (options.body !== undefined) requestOptions.body = Buffer.isBuffer(options.body) ? options.body : Buffer.from(String(options.body));
    else if (options.data !== undefined) {
      if (options.data && typeof options.data === 'object' && !Buffer.isBuffer(options.data)) {
        requestOptions.body = Buffer.from(new URLSearchParams(options.data).toString());
        requestOptions.headers = { ...headers, 'content-type': 'application/x-www-form-urlencoded' };
      } else requestOptions.body = Buffer.isBuffer(options.data) ? options.data : Buffer.from(String(options.data));
    }
    if (options.json !== undefined) {
      requestOptions.body = Buffer.from(JSON.stringify(options.json));
      requestOptions.headers = { ...headers, 'content-type': 'application/json' };
    }
    const attempts = policy.allowedMethods.includes(requestOptions.method) ? policy.maxRetries : 0;
    let lastError;
    for (let attempt = 0; attempt <= attempts; attempt += 1) {
      try {
        const network = options.stream ? new NetworkBody() : null;
        const pending = native.request(this._handle, network ? { ...requestOptions, onEvent: value => network.event(value) } : requestOptions);
        const completion = network ? network.completion : pending.catch(() => {});
        this._pending.add(completion);
        completion.then(() => { this._pending.delete(completion); if (network) this._streams.delete(network); });
        if (network) this._streams.add(network);
        const abortHandler = options.signal ? () => pending.cancel?.() : null;
        if (abortHandler) options.signal.addEventListener('abort', abortHandler, { once: true });
        let raw;
        try { raw = await pending; }
        finally { if (abortHandler) options.signal.removeEventListener('abort', abortHandler); }
        if (network) { network.id = raw.streamId; raw.network = network; }
        const response = new Response(raw);
        for (const setCookie of response.headers.getSetCookie?.() ?? []) {
          const pair = setCookie.split(';', 1)[0];
          const separator = pair.indexOf('=');
          if (separator > 0) this.cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
        }
        response.retryCount = attempt;
        if (policy.statusCodes.includes(response.status) && attempt < attempts) {
          await response.close();
          const delay = policy.delay(attempt + 1, response.headers.get('retry-after'));
          await new Promise(resolve => setTimeout(resolve, delay * 1000)); continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        const canceled = /canceled/i.test(error.message);
        if (attempt >= attempts || error instanceof RequestCancelled || canceled) {
          const ErrorType = /timed out/i.test(error.message) ? RequestTimeout : /canceled/i.test(error.message) ? RequestCancelled : RequestError;
          throw new ErrorType(error.message, { cause: error });
        }
        await new Promise(resolve => setTimeout(resolve, policy.delay(attempt + 1) * 1000));
      }
    }
    throw lastError;
  }
  get(url, options) { return this.request('GET', url, options); }
  head(url, options) { return this.request('HEAD', url, options); }
  post(url, options) { return this.request('POST', url, options); }
  put(url, options) { return this.request('PUT', url, options); }
  patch(url, options) { return this.request('PATCH', url, options); }
  delete(url, options) { return this.request('DELETE', url, options); }
  options(url, options) { return this.request('OPTIONS', url, options); }
  websocket(url, options = {}) { return new WebSocket(this, url, options); }
  get isClosed() { return this._closed; }
  async close() {
    if (this._closing) return this._closing;
    this._closed = true;
    this._closing = (async () => {
      await Promise.all([...this._websockets].map(socket => socket.close()));
      await Promise.all([...this._streams].map(stream => stream.close()));
      await Promise.all([...this._pending]);
      native.close(this._handle);
    })();
    return this._closing;
  }

  async download(url, destination, options = {}) {
    const response = await this.get(url, { ...options, stream: true });
    try { response.raiseForStatus(); await response.save(destination); return response; }
    finally { await response.close(); }
  }
  async [Symbol.asyncDispose]() { await this.close(); }
}

export class AsyncClient extends Client {
  async aclose() { await this.close(); }
  async [Symbol.asyncDispose]() { await this.close(); }
}

export class Session extends Client {}

export class WebSocket {
  constructor(client, url, options = {}) {
    if (client.isClosed) throw new WebSocketError('Client is closed');
    const parsed = new URL(url);
    if (!['ws:', 'wss:'].includes(parsed.protocol) || /[\x00-\x20\x7f]/.test(url) || parsed.username || parsed.password) throw new TypeError('WebSocket url must be an absolute ws:// or wss:// URL');
    const protocols = options.subprotocols ?? [];
    const token = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
    if (!Array.isArray(protocols) || protocols.some(p => typeof p !== 'string' || !token.test(p)) || new Set(protocols).size !== protocols.length) throw new TypeError('Invalid WebSocket subprotocols');
    const headers = new Headers({ ...client.headers, ...options.headers });
    const reserved = new Set(['connection', 'upgrade', 'sec-websocket-key', 'sec-websocket-version', 'sec-websocket-protocol', 'origin']);
    for (const [name] of headers) if (reserved.has(name)) throw new TypeError('Use origin/subprotocols options for handshake headers');
    const origin = options.origin ?? '';
    if (typeof origin !== 'string' || /[\x00-\x20\x7f]/.test(origin)) throw new TypeError('Invalid WebSocket origin');
    const timeout = options.timeout === undefined ? client.timeout : options.timeout;
    if (timeout !== null && (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout <= 0)) throw new TypeError('timeout must be a positive number or null');
    this.client = client; this.url = url; this.protocol = '';
    this._queue = []; this._waiters = []; this._closed = false;
    this._opened = new Promise((resolve, reject) => { this._resolveOpen = resolve; this._rejectOpen = reject; });
    this._opened.catch(() => {});
    this._closedPromise = new Promise(resolve => { this._resolveClosed = resolve; });
    this._handle = native.wsCreate(client._handle, event => this._event(event));
    client._websockets.add(this);
    if (timeout !== null) this._openTimer = setTimeout(() => this._terminate(new RequestTimeout('WebSocket connection timed out')), timeout);
    try { native.wsAction(this._handle, 'connect', url, protocols.join(','), origin, [...headers].map(([k, v]) => `${k}: ${v}`).join('\r\n')); }
    catch (error) { this._terminate(new WebSocketError(error.message)); throw error; }
  }
  _event(event) {
    if (this._closed) return;
    if (event.kind === 0) { clearTimeout(this._openTimer); this.protocol = event.text; this._resolveOpen(); return; }
    if (event.kind === 1 || event.kind === 2) {
      const value = event.kind === 1 ? Buffer.from(event.data).toString('utf8') : Buffer.from(event.data);
      const waiter = this._waiters.shift(); if (waiter) waiter.resolve(value); else this._queue.push(value); return;
    }
    const error = event.kind === 3 ? new WebSocketClosed(`WebSocket closed: ${event.code}`) : new WebSocketError(event.text);
    error.code = event.code; error.reason = event.text;
    this.closeCode = event.code; this.closeReason = event.text;
    this._terminate(error);
  }
  _terminate(error) {
    if (this._closed) return;
    this._closed = true; this._terminal = error; clearTimeout(this._openTimer);
    if (this._handle) { native.wsAction(this._handle, 'destroy'); this._handle = null; }
    this.client._websockets.delete(this);
    this._rejectOpen(error);
    for (const waiter of this._waiters.splice(0)) waiter.reject(error);
    this._resolveClosed();
  }
  async ready() { await this._opened; return this; }
  async send(message) {
    await this._opened;
    if (this._closed || this._closing) throw this._terminal ?? new WebSocketClosed('WebSocket closed');
    if (typeof message !== 'string' && !(message instanceof Uint8Array)) throw new TypeError('message must be string or Uint8Array');
    const data = Buffer.from(message);
    native.wsAction(this._handle, 'send', typeof message === 'string' ? 1 : 2, data);
  }
  async recv(timeout = null) {
    if (timeout !== null && (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout <= 0)) throw new TypeError('timeout must be positive or null');
    if (this._queue.length) return this._queue.shift();
    if (this._closed) throw this._terminal;
    return new Promise((resolve, reject) => {
      let timer;
      const waiter = { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } };
      this._waiters.push(waiter);
      if (timeout !== null) timer = setTimeout(() => {
        const index = this._waiters.indexOf(waiter); if (index !== -1) this._waiters.splice(index, 1);
        reject(new RequestTimeout('WebSocket receive timed out'));
      }, timeout);
    });
  }
  async close(code = 1000, reason = '') {
    if (!Number.isInteger(code) || !([1000,1001,1002,1003,1007,1008,1009,1010,1011,1012,1013,1014].includes(code) || (code >= 3000 && code <= 4999))) throw new RangeError('Invalid WebSocket close code');
    if (typeof reason !== 'string' || reason.includes('\0') || Buffer.byteLength(reason) > 123) throw new TypeError('Close reason must be at most 123 UTF-8 bytes');
    if (this._closed) return;
    if (!this._closing) {
      this._closing = true;
      this._closeTimer = setTimeout(() => this._terminate(new WebSocketClosed('WebSocket close timed out')), 1000);
      this._closedPromise.then(() => clearTimeout(this._closeTimer));
      try { native.wsAction(this._handle, 'close', code, reason); }
      catch { this._terminate(new WebSocketClosed('WebSocket closed')); }
    }
    await this._closedPromise;
  }
  async [Symbol.asyncDispose]() { await this.close(); }
}

export class AsyncWebSocket {
  constructor(socket) { this.socket = socket; }
  get protocol() { return this.socket.protocol; }
  send(message) { return this.socket.send(message); }
  recv(timeout) { return this.socket.recv(timeout); }
  close(code, reason) { return this.socket.close(code, reason); }
  async [Symbol.asyncDispose]() { await this.close(); }
}

export async function request(method, url, options = {}) {
  const client = new Client(options);
  try {
    const response = await client.request(method, url, options);
    if (options.stream) {
      const close = response.close.bind(response);
      response.close = async () => { await close(); await client.close(); };
    } else await client.close();
    return response;
  } catch (error) { await client.close(); throw error; }
}
export const get = (url, options) => request('GET', url, options);
export const head = (url, options) => request('HEAD', url, options);
export const post = (url, options) => request('POST', url, options);
export const put = (url, options) => request('PUT', url, options);
export const patch = (url, options) => request('PATCH', url, options);
export const del = (url, options) => request('DELETE', url, options);
export const options = (url, options) => request('OPTIONS', url, options);
export const session = options => new Session(options);
export const requests = Object.freeze({ request, get, head, post, put, patch, delete: del, options, session });
