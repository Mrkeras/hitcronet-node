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
    this.name = 'HitCronetError';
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
  async close() {}
  raiseForStatus() {
    if (this.status >= 400) throw new HitCronetError(`${this.status} ${this.reason} for url: ${this.url}`);
    return this;
  }
}

export class Client {
  constructor(options = {}) {
    if (!native) throw new HitCronetError(`Cannot load hitcronet native addon: ${nativeLoadError?.message ?? 'unknown error'}`);
    const result = native.createClient({
      libraryPath: options.libraryPath,
      userAgent: options.userAgent,
      proxy: options.proxy,
      verify: options.verify,
    });
    if (result instanceof Error) throw new HitCronetError(result.message);
    this._handle = result;
    this._closed = false;
  }
  async request(method, url, options = {}) {
    if (this._closed) throw new HitCronetError('Client is closed');
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) throw new TypeError('url must be an absolute http:// or https:// URL');
    const requestOptions = { method: String(method).toUpperCase(), url };
    if (options.headers !== undefined) requestOptions.headers = options.headers;
    const raw = await native.request(this._handle, requestOptions);
    return new Response(raw);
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
