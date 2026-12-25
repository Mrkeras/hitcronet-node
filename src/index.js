/**
 * Node.js hitcronet package entry point.
 *
 * The Cronet C API binding is not yet implemented. Keep this explicit rather
 * than silently falling back to Node's different TLS/HTTP implementation.
 */
export class HitCronetError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'HitCronetError';
  }
}

export class Client {
  constructor(_options = {}) {
    throw new HitCronetError(
      'The Node.js Cronet native binding is not implemented yet. This package does not fall back to Node fetch.'
    );
  }
}
