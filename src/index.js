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
    this.statusCodes = options.statusCodes ?? [429, 502, 503, 504];
  }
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
  }
  get ok() { return this.status >= 200 && this.status < 400; }
  get content() { return this._body; }
  get text() { return this._body.toString('utf8'); }
  json() { return JSON.parse(this.text); }
  async arrayBuffer() { return this._body.buffer.slice(this._body.byteOffset, this._body.byteOffset + this._body.byteLength); }
  async bytes() { return Buffer.from(this._body); }
  async textAsync() { return this.text; }
  *iterContent(chunkSize = 65536) {
    if (!Number.isInteger(chunkSize) || chunkSize <= 0) throw new RangeError('chunkSize must be a positive integer');
    for (let offset = 0; offset < this._body.length; offset += chunkSize) yield this._body.subarray(offset, offset + chunkSize);
  }
  async *aiterContent(chunkSize = 65536) { yield* this.iterContent(chunkSize); }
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
    this.retry = options.retry ?? 0;
    this.followRedirects = options.followRedirects ?? true;
    this.maxRedirects = options.maxRedirects ?? 10;
    this.headers = { ...(options.headers ?? {}) };
    this.baseUrl = options.baseUrl ? String(options.baseUrl).replace(/\/$/, '') + '/' : null;
    this.cookies = new Map(Object.entries(options.cookies ?? {}));
  }
  async request(method, url, options = {}) {
    if (this._closed) throw new HitCronetError('Client is closed');
    if (typeof url !== 'string') throw new TypeError('url must be a string');
    if (this.baseUrl) url = new URL(url, this.baseUrl).href;
    if (!/^https?:\/\//i.test(url)) throw new TypeError('url must be an absolute http:// or https:// URL');
    const requestOptions = {
      method: String(method).toUpperCase(), url,
      timeout: options.timeout ?? this.timeout,
      followRedirects: options.followRedirects ?? this.followRedirects,
      maxRedirects: options.maxRedirects ?? this.maxRedirects,
    };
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
    const attempts = options.retry ?? this.retry;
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
        if (response.status >= 500 && attempt < attempts) { await new Promise(resolve => setTimeout(resolve, 100 * 2 ** attempt)); continue; }
        return response;
      } catch (error) {
        lastError = error;
        if (attempt >= attempts) {
          const ErrorType = /timed out/i.test(error.message) ? RequestTimeout : /canceled/i.test(error.message) ? RequestCancelled : RequestError;
          throw new ErrorType(error.message, { cause: error });
        }
        await new Promise(resolve => setTimeout(resolve, 100 * 2 ** attempt));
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
