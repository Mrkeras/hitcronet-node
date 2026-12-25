import crypto from 'node:crypto';

const PROFILE_CIPHERS = new Set([10,47,53,156,157,4865,4866,4867,49161,49162,49171,49172,49187,49191,49195,49196,49199,49200,52392,52393]);
const PROFILE_EXTENSIONS = new Set([0,5,10,11,13,16,18,21,23,27,35,43,45,51,17513,17613,51764,65037,65281]);
const PROFILE_GROUPS = new Set([23,24,25,29,4588,25497,512]);
const DEFAULT_SIGNATURES = [0x0403,0x0804,0x0401,0x0503,0x0805,0x0501,0x0806,0x0601];
const PROFILE_SIGNATURES = new Set([...DEFAULT_SIGNATURES,0x0402,0x0502,0x0602,0x0807,0x0809,0x080a,0x080b,0x0904,0x0905,0x0906]);

const grease = value => (value & 0x0f0f) === 0x0a0a && (value >> 8) === (value & 0xff);
const clean = values => values.filter(value => !grease(value));
function parseIds(text, separator, base, name, limit = 65535) {
  if (!text) return [];
  const pattern = base === 10 ? /^\d+$/ : /^[0-9a-fA-F]{4}$/;
  const values = text.split(separator);
  if (values.some(value => !pattern.test(value))) throw new ValueError(`Invalid ${name} list`);
  const result = values.map(value => Number.parseInt(value, base));
  if (result.some(value => value > limit) || new Set(result).size !== result.length) throw new ValueError(`${name} must contain unique IDs between 0 and ${limit}`);
  return limit === 65535 ? clean(result) : result;
}
class ValueError extends Error { constructor(message) { super(message); this.name = 'ValueError'; } }
const sha12 = value => crypto.createHash('sha256').update(value, 'ascii').digest('hex').slice(0, 12);
export function alpnCode(protocols) {
  if (!protocols?.length || !protocols[0]) return '00';
  const data = Buffer.from(protocols[0], 'ascii');
  const allowed = /[0-9A-Za-z]/;
  return allowed.test(String.fromCharCode(data[0])) && allowed.test(String.fromCharCode(data.at(-1))) ? String.fromCharCode(data[0]) + String.fromCharCode(data.at(-1)) : data.toString('hex').slice(0, 1) + data.toString('hex').slice(-1);
}

export class JA3Fingerprint {
  constructor(version, ciphers, extensions, groups, pointFormats) { Object.assign(this, { version, ciphers, extensions, groups, pointFormats }); Object.freeze(this); }
  static parse(value) {
    if (typeof value !== 'string') throw new TypeError('JA3 must be a raw string');
    const fields = value.trim().split(',');
    if (fields.length !== 5 || !/^\d+$/.test(fields[0]) || Number(fields[0]) > 65535) throw new ValueError('JA3 requires five valid comma-separated fields; a hash cannot be decoded');
    return new JA3Fingerprint(Number(fields[0]), parseIds(fields[1], '-', 10, 'cipher'), parseIds(fields[2], '-', 10, 'extension'), parseIds(fields[3], '-', 10, 'group'), parseIds(fields[4], '-', 10, 'point format', 255));
  }
  get text() { return [this.version, this.ciphers, this.extensions, this.groups, this.pointFormats].map((value, index) => index ? value.join('-') : value).join(','); }
  get normalizedText() { return new JA3Fingerprint(this.version, this.ciphers, [...this.extensions].sort((a,b) => a-b), this.groups, this.pointFormats).text; }
  get hash() { return crypto.createHash('md5').update(this.text, 'ascii').digest('hex'); }
  get normalizedHash() { return crypto.createHash('md5').update(this.normalizedText, 'ascii').digest('hex'); }
}

export class JA4Fingerprint {
  constructor(prefix, ciphers, extensions, signatureAlgorithms = []) { Object.assign(this, { prefix, ciphers, extensions, signatureAlgorithms }); Object.freeze(this); }
  static parse(value) {
    if (typeof value !== 'string') throw new TypeError('JA4 must be a raw JA4_r or JA4_ro string');
    const fields = value.trim().split('_');
    if (![3,4].includes(fields.length) || !/^t(12|13)[di]\d{4}[A-Za-z0-9]{2}$/.test(fields[0])) throw new ValueError('Expected TCP JA4_r or JA4_ro for TLS 1.2/1.3');
    if (fields.length === 3 && fields.slice(1).every(item => /^[0-9a-fA-F]{12}$/.test(item))) throw new ValueError('A JA4 hash cannot be decoded; pass JA4_r or JA4_ro');
    const prefix = fields[0], ciphers = parseIds(fields[1], ',', 16, 'cipher'), extensions = parseIds(fields[2], ',', 16, 'extension'), signatures = fields[3] ? parseIds(fields[3], ',', 16, 'signature algorithm') : [];
    if (Math.min(ciphers.length,99) !== Number(prefix.slice(4,6))) throw new ValueError('JA4 cipher count does not match its raw list');
    if ((extensions.includes(0)) !== (prefix[3] === 'd')) throw new ValueError('JA4 SNI flag conflicts with extension list');
    if (extensions.includes(13) !== Boolean(signatures.length)) throw new ValueError('JA4 signature algorithms conflict with extension 13');
    return new JA4Fingerprint(prefix, ciphers, extensions, signatures);
  }
  get raw() { const ext = [...this.extensions].filter(v => v !== 0 && v !== 16).sort((a,b) => a-b); return `${this.prefix}_${this.ciphers.slice().sort((a,b)=>a-b).map(v=>v.toString(16).padStart(4,'0')).join(',')}_${ext.map(v=>v.toString(16).padStart(4,'0')).join(',')}${this.signatureAlgorithms.length ? '_' + this.signatureAlgorithms.map(v=>v.toString(16).padStart(4,'0')).join(',') : ''}`; }
  get rawOriginal() { const fmt = values => values.map(v=>v.toString(16).padStart(4,'0')).join(','); return `${this.prefix}_${fmt(this.ciphers)}_${fmt(this.extensions)}${this.signatureAlgorithms.length ? '_' + fmt(this.signatureAlgorithms) : ''}`; }
  get hash() { const extensions = this.extensions.filter(v => v !== 0 && v !== 16).sort((a,b)=>a-b).map(v=>v.toString(16).padStart(4,'0')).join(','); return `${this.prefix}_${this.ciphers.length ? sha12(this.ciphers.slice().sort((a,b)=>a-b).map(v=>v.toString(16).padStart(4,'0')).join(',')) : '0'.repeat(12)}_${extensions ? sha12(extensions + (this.signatureAlgorithms.length ? '_' + this.signatureAlgorithms.map(v=>v.toString(16).padStart(4,'0')).join(',') : '')) : '0'.repeat(12)}`; }
}

export class ClientHello {
  static fromBytes(records) {
    const data = Buffer.from(records); let offset = 0; let handshake = Buffer.alloc(0);
    while (offset < data.length) { if (data[offset++] !== 22) throw new ValueError('Expected TLS handshake record'); offset += 2; const length = data.readUInt16BE(offset); offset += 2; handshake = Buffer.concat([handshake, data.subarray(offset, offset + length)]); offset += length; if (handshake.length >= 4 && handshake.length >= 4 + handshake.readUIntBE(1,3)) break; }
    if (handshake[0] !== 1) throw new ValueError('Expected ClientHello handshake'); const body = handshake.subarray(4, 4 + handshake.readUIntBE(1,3)); let p = 0;
    const version = body.readUInt16BE(p); p += 2; p += 32; const sessionLength = body[p++]; p += sessionLength; const cipherLength = body.readUInt16BE(p); p += 2; const ciphers = clean(Array.from({ length: cipherLength / 2 }, (_, i) => body.readUInt16BE(p + i * 2))); p += cipherLength; const compressionLength = body[p++]; p += compressionLength; const extensionLength = body.readUInt16BE(p); p += 2; const end = p + extensionLength; const extensions = new Map();
    while (p < end) { const key = body.readUInt16BE(p); p += 2; const length = body.readUInt16BE(p); p += 2; if (extensions.has(key)) throw new ValueError('Duplicate TLS extension'); extensions.set(key, body.subarray(p, p + length)); p += length; }
    const vector = (key, width) => { const value = extensions.get(key); if (!value) return []; const len = width === 1 ? value[0] : value.readUInt16BE(0); const start = width === 1 ? 1 : 2; const bytes = value.subarray(start, start + len); return width === 1 ? [...bytes] : Array.from({ length: bytes.length / 2 }, (_, i) => bytes.readUInt16BE(i * 2)); };
    const groups = clean(vector(10,2)); const pointFormats = vector(11,1); const signatureAlgorithms = clean(vector(13,2)); const supportedVersions = clean(vector(43,2)); const alpn = [];
    if (extensions.has(16)) { const value = extensions.get(16); let q = 2; while (q < value.length) { const len = value[q++]; alpn.push(value.subarray(q, q + len).toString('ascii')); q += len; } }
    return new ClientHello(version, ciphers, [...extensions.keys()], groups, pointFormats, signatureAlgorithms, alpn, supportedVersions);
  }
  constructor(version, ciphers, extensions, groups, pointFormats, signatureAlgorithms, alpn, supportedVersions) { Object.assign(this, { version, ciphers, extensions, groups, pointFormats, signatureAlgorithms, alpn, supportedVersions }); Object.freeze(this); }
  get ja3() { return new JA3Fingerprint(this.version, this.ciphers, this.extensions, this.groups, this.pointFormats); }
  get ja4() { const version = Math.max(...this.supportedVersions, this.version); const token = version === 0x0304 ? '13' : version === 0x0303 ? '12' : '00'; return new JA4Fingerprint(`t${token}${this.extensions.includes(0) ? 'd' : 'i'}${String(Math.min(this.ciphers.length,99)).padStart(2,'0')}${String(Math.min(this.extensions.length,99)).padStart(2,'0')}${alpnCode(this.alpn)}`, this.ciphers, this.extensions, this.signatureAlgorithms); }
}

export class TLSConfig {
  constructor(options = {}) { this.options = { alpn: ['h2', 'http/1.1'], permuteExtensions: true, ...options }; this.validate(); Object.freeze(this.options); Object.freeze(this); }
  static fromJA3(ja3, options = {}) { return new TLSConfig({ ...options, ja3 }); }
  static fromJA4(ja4, options = {}) { return new TLSConfig({ ...options, ja4 }); }
  static fromFingerprint(value) {
    if (typeof value === 'string') return value.startsWith('t') ? TLSConfig.fromJA4(value) : TLSConfig.fromJA3(value);
    if (!value || typeof value !== 'object') throw new TypeError('fingerprint must be a raw string or object');
    const rawJa3 = value.ja3Text ?? value.ja3_text ?? value.ja3;
    const rawJa4 = value.ja4Ro ?? value.ja4_ro ?? value.ja4_r ?? (typeof value.ja4 === 'string' && value.ja4.startsWith('t') ? value.ja4 : undefined);
    return new TLSConfig({ ...value, ja3: rawJa3, ja4: rawJa3 ? undefined : rawJa4 });
  }
  validate() {
    const o = this.options;
    if (o.ja3 && o.ja4) throw new ValueError('Use one raw JA3 or JA4 profile, not both');
    if (o.ja3) {
      const parsed = JA3Fingerprint.parse(o.ja3);
      if (parsed.version !== 771) throw new ValueError('JA3 version must be 771');
      if (parsed.pointFormats.some(v => v !== 0)) throw new ValueError('Only uncompressed EC point format 0 is supported');
      if (parsed.ciphers.some(v => !PROFILE_CIPHERS.has(v)) || parsed.extensions.some(v => !PROFILE_EXTENSIONS.has(v)) || parsed.groups.some(v => !PROFILE_GROUPS.has(v))) throw new ValueError('JA3 contains unsupported IDs');
      if (parsed.extensions.includes(10) !== Boolean(parsed.groups.length)) throw new ValueError('JA3 groups conflict with extension 10');
      if (parsed.extensions.includes(13) && !DEFAULT_SIGNATURES.length) throw new ValueError('JA3 signature algorithms are required');
      if (parsed.ciphers.some(v => [4865, 4866, 4867].includes(v)) && !parsed.extensions.includes(43)) throw new ValueError('TLS 1.3 ciphers require supported_versions');
      if (parsed.extensions.includes(43) && (!parsed.extensions.includes(51) || !parsed.groups.length || !parsed.extensions.includes(13))) throw new ValueError('TLS 1.3 profiles require signature algorithms, supported_versions, key_share and groups');
    }
    if (o.ja4) { const parsed = JA4Fingerprint.parse(o.ja4); if (parsed.ciphers.some(v => !PROFILE_CIPHERS.has(v)) || parsed.extensions.some(v => !PROFILE_EXTENSIONS.has(v)) || parsed.signatureAlgorithms.some(v => !PROFILE_SIGNATURES.has(v))) throw new ValueError('JA4 contains unsupported IDs'); if (parsed.extensions.includes(10) && !o.groups?.length) throw new ValueError('JA4 requires groups'); }
    if (o.groups && (typeof o.groups === 'string' || new Set(o.groups).size !== o.groups.length || o.groups.some(v => !PROFILE_GROUPS.has(v)))) throw new ValueError('Unsupported or duplicate TLS groups');
    if (o.signatureAlgorithms && (new Set(o.signatureAlgorithms).size !== o.signatureAlgorithms.length || o.signatureAlgorithms.some(v => !PROFILE_SIGNATURES.has(v)))) throw new ValueError('Unsupported or duplicate signature algorithms');
    if (!Array.isArray(o.alpn) || o.alpn.some(v => typeof v !== 'string' || !v || !/^[\x00-\x7f]+$/.test(v))) throw new ValueError('alpn must be a sequence of non-empty ASCII names');
    if (typeof o.permuteExtensions !== 'boolean') throw new TypeError('permuteExtensions must be boolean');
  }
  toNativeOptions() {
    const o = this.options;
    if (o.ja3 || o.ja4) {
      const parsed = o.ja3 ? JA3Fingerprint.parse(o.ja3) : JA4Fingerprint.parse(o.ja4);
      const groups = o.groups ?? (o.ja3 ? parsed.groups : []); const signatures = o.signatureAlgorithms ?? (o.ja3 ? DEFAULT_SIGNATURES : parsed.signatureAlgorithms); const maxVersion = o.ja3 ? (parsed.extensions.includes(43) ? 0x0304 : 0x0303) : (parsed.prefix.slice(1,3) === '13' ? 0x0304 : 0x0303);
      return { hitcronet_tls_profile: { ciphers: parsed.ciphers, extensions: parsed.extensions, groups, signature_algorithms: signatures, max_version: maxVersion, alpn: o.alpn, key_shares: o.keyShares ?? [], trust_anchors: o.trustAnchors ?? [], grease_signature_algorithms: Boolean(o.greaseSignatureAlgorithms) } };
    }
    return { tls_cipher_suites: o.cipherSuites ?? [], tls_curves: o.curves ?? [], tls_extensions: [o.permuteExtensions ? 'permute_extensions' : 'no_permute_extensions', ...(o.alps ? [o.alps === 'new' ? 'application_settings' : 'application_settings_old'] : [])] };
  }
}

export class HTTP2Config {
  constructor(options = {}) { this.settings = options.settings ?? [[1,65536],[2,0],[4,6291456],[6,262144]]; this.windowUpdate = options.windowUpdate ?? 15663105; this.pseudoHeaderOrder = options.pseudoHeaderOrder ?? ['m','a','s','p']; this.headerPriority = options.headerPriority ?? true; this.validate(); Object.freeze(this); }
  static fromAkamai(text) { const [settings, window, priorities, order] = String(text).split('|'); if (priorities !== '0') throw new ValueError('Standalone PRIORITY frames are unsupported'); return new HTTP2Config({ settings: settings.split(';').map(item => item.split(':').map(Number)), windowUpdate: Number(window), pseudoHeaderOrder: order.split(',') }); }
  validate() { if (!Array.isArray(this.settings) || !this.settings.length || this.settings.length > 32 || this.settings.some(pair => !Array.isArray(pair) || pair.length !== 2 || !Number.isInteger(pair[0]) || pair[0] < 1 || pair[0] > 65535 || !Number.isInteger(pair[1]) || pair[1] < 0 || pair[1] > 0xffffffff)) throw new ValueError('Invalid HTTP/2 settings'); if (this.settings.some(([id, value]) => id === 2 && value !== 0)) throw new ValueError('HTTP/2 server push is unsupported'); if (!Number.isInteger(this.windowUpdate) || this.windowUpdate < 0 || this.windowUpdate > 2147418112) throw new ValueError('Invalid HTTP/2 window update'); if (!Array.isArray(this.pseudoHeaderOrder) || this.pseudoHeaderOrder.join('') !== 'masp') throw new ValueError('pseudoHeaderOrder must be a permutation of m,a,s,p'); if (typeof this.headerPriority !== 'boolean') throw new TypeError('headerPriority must be boolean'); }
  toNativeOptions() { return { hitcronet_http2_profile: { settings: this.settings, window_update: this.windowUpdate, pseudo_header_order: this.pseudoHeaderOrder.join(''), header_priority: this.headerPriority } }; }
}
