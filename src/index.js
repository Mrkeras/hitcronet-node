import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let native;
let nativeLoadError;
try {
  native = require('../build/Release/hitcronet.node');
} catch (error) {
  nativeLoadError = error;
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

export class TLSConfig {
  constructor(options = {}) { this.options = { ...options }; }
  toNativeOptions() { return { ...this.options }; }
  static fromJA3(ja3, options = {}) { return new TLSConfig({ ...options, ja3 }); }
  static fromJA4(ja4, options = {}) { return new TLSConfig({ ...options, ja4 }); }
}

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
  }
  get ok() { return this.status >= 200 && this.status < 400; }
  get content() { return this._body; }
  get text() { return this._body.toString('utf8'); }
  get status_code() { return this.status; }
  getHeader(name, fallback = undefined) { return this.headers.get(name) ?? fallback; }
  getHeaders(name) { const value = this.headers.get(name); return value === null ? [] : [value]; }
  json() { return JSON.parse(this.text); }
  async arrayBuffer() { return this._body.buffer.slice(this._body.byteOffset, this._body.byteOffset + this._body.byteLength); }
  async bytes() { return Buffer.from(this._body); }
  async textAsync() { return this.text; }
  *iterContent(chunkSize = 65536) {
    if (!Number.isInteger(chunkSize) || chunkSize <= 0) throw new RangeError('chunkSize must be a positive integer');
    for (let offset = 0; offset < this._body.length; offset += chunkSize) yield this._body.subarray(offset, offset + chunkSize);
  }
  iter_content(chunkSize = 65536) { return this.iterContent(chunkSize); }
  async *aiterContent(chunkSize = 65536) { yield* this.iterContent(chunkSize); }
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
    const { writeFile } = await import('node:fs/promises');
    await writeFile(destination, this._body);
    return destination;
  }
  async close() {}
  raiseForStatus() {
    if (this.status >= 400) throw new HTTPError(`${this.status} ${this.reason} for url: ${this.url}`);
    return this;
  }
}

export class Client {
  constructor(options = {}) {
    if (!native) throw new HitCronetError(`Cannot load hitcronet native addon: ${nativeLoadError?.message ?? 'unknown error'}`);
    const retry = retryConfig(options.retry);
    const tls = options.tls instanceof TLSConfig ? options.tls.toNativeOptions() : options.tls;
    const result = native.createClient({
      libraryPath: options.libraryPath,
      userAgent: options.userAgent,
      proxy: options.proxy,
      verify: options.verify,
      enableQuic: options.enableQuic,
      enableHttp2: options.enableHttp2,
      enableBrotli: options.enableBrotli,
      experimentalOptions: options.experimentalOptions ?? (tls ? JSON.stringify({ hitcronet_tls_profile: tls }) : undefined),
    });
    if (result instanceof Error) throw new HitCronetError(result.message);
    this._handle = result;
    this._closed = false;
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
    if (options.signal !== undefined) throw new TypeError('AbortSignal cancellation is not implemented in the native binding yet');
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
    if (options.body !== undefined) requestOptions.body = Buffer.isBuffer(options.body) ? options.body : Buffer.from(String(options.body));
    if (options.data !== undefined) requestOptions.body = Buffer.isBuffer(options.data) ? options.data : Buffer.from(String(options.data));
    if (options.json !== undefined) {
      requestOptions.body = Buffer.from(JSON.stringify(options.json));
      requestOptions.headers = { ...headers, 'content-type': 'application/json' };
    }
    const attempts = policy.allowedMethods.includes(requestOptions.method) ? policy.maxRetries : 0;
    let lastError;
    for (let attempt = 0; attempt <= attempts; attempt += 1) {
      try {
        const raw = await native.request(this._handle, requestOptions);
        const response = new Response(raw);
        for (const setCookie of response.headers.getSetCookie?.() ?? []) {
          const pair = setCookie.split(';', 1)[0];
          const separator = pair.indexOf('=');
          if (separator > 0) this.cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
        }
        response.retryCount = attempt;
        if (policy.statusCodes.includes(response.status) && attempt < attempts) {
          const delay = policy.delay(attempt + 1, response.headers.get('retry-after'));
          await new Promise(resolve => setTimeout(resolve, delay * 1000)); continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        if (attempt >= attempts || error instanceof RequestCancelled) {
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
  get isClosed() { return this._closed; }
  async close() {
    if (!this._closed) { native.close(this._handle); this._closed = true; }
  }

  async download(url, destination, options = {}) {
    const response = await this.get(url, options);
    response.raiseForStatus();
    await response.save(destination);
    return response;
  }
  async [Symbol.asyncDispose]() { await this.close(); }
}

export class AsyncClient extends Client {
  async aclose() { await this.close(); }
  async [Symbol.asyncDispose]() { await this.close(); }
}

export async function request(method, url, options = {}) {
  const client = new Client(options);
  try { return await client.request(method, url, options); } finally { await client.close(); }
}
export const get = (url, options) => request('GET', url, options);
export const head = (url, options) => request('HEAD', url, options);
export const post = (url, options) => request('POST', url, options);
export const put = (url, options) => request('PUT', url, options);
export const patch = (url, options) => request('PATCH', url, options);
export const del = (url, options) => request('DELETE', url, options);
export const options = (url, options) => request('OPTIONS', url, options);
