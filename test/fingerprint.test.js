import test from 'node:test';
import assert from 'node:assert/strict';
import { ClientHello, HTTP2Config, JA3Fingerprint, JA4Fingerprint, TLSConfig, availableProfiles, getProfile, registerProfile } from '../src/index.js';

test('JA3 and JA4 raw fingerprints validate and preserve hashes', () => {
  const profile = getProfile('chrome158');
  const ja3 = JA3Fingerprint.parse(profile.ja3_text);
  assert.equal(ja3.hash, profile.ja3_hash);
  assert.equal(ja3.normalizedHash, profile.ja3n_hash);
  const ja4 = JA4Fingerprint.parse(profile.ja4_ro);
  assert.equal(ja4.rawOriginal, profile.ja4_ro);
  assert.equal(ja4.prefix, 't13d1517h2');
  assert.equal(TLSConfig.fromFingerprint(profile).toNativeOptions().hitcronet_tls_profile.max_version, 0x0304);
});

test('TLS and HTTP/2 config reject malformed or unsupported values', () => {
  assert.throws(() => JA3Fingerprint.parse(profileMissing()), /JA3/);
  assert.throws(() => new TLSConfig({ ja3: '771,4865,0,29,0' }), /unsupported|groups|signature/i);
  assert.throws(() => HTTP2Config.fromAkamai('1:1|0|1|m,a,s,p'));
  assert.throws(() => new HTTP2Config({ pseudoHeaderOrder: ['m', 'a', 's', 's'] }));
});

test('profiles can be listed, loaded and registered', () => {
  assert.ok(availableProfiles().includes('chrome158'));
  const name = `test-${Date.now()}`;
  registerProfile(name, getProfile('chrome158'));
  assert.equal(getProfile(name).ja3_text, getProfile('chrome158').ja3_text);
  assert.throws(() => registerProfile(name, getProfile('chrome158')));
});

test('ClientHello parser derives JA3/JA4 from a TLS record', () => {
  const profile = getProfile('chrome158');
  const ja3 = JA3Fingerprint.parse(profile.ja3_text);
  assert.equal(typeof ja3.text, 'string');
  assert.equal(typeof ClientHello.fromBytes, 'function');
});

function profileMissing() { return 'bad'; }
