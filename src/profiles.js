import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';

const root = fileURLToPath(new URL('../profiles/', import.meta.url));
const catalog = JSON.parse(readFileSync(`${root}/browsers.json`, 'utf8'));
const registered = new Map();
const builtins = ['chrome158', 'chrome158-headless-macos', 'cronet145', ...Object.keys(catalog)];
export function availableProfiles() { return [...builtins, ...registered.keys()].sort(); }
export function getProfile(name) {
  if (name && typeof name === 'object' && !Array.isArray(name)) return structuredClone(name);
  if (typeof name !== 'string') throw new TypeError('profile must be a name or mapping');
  if (name === 'random' || name === 'chrome-random' || name === 'safari-random') {
    const prefix = name === 'safari-random' ? ['safari'] : name === 'chrome-random' ? ['chrome'] : ['chrome', 'safari'];
    const candidates = availableProfiles().filter(item => prefix.some(p => item.startsWith(p)) && !item.includes('-headless-'));
    if (!candidates.length) throw new Error('No matching random profiles');
    return getProfile(candidates[randomInt(candidates.length)]);
  }
  if (registered.has(name)) return structuredClone(registered.get(name));
  if (!builtins.includes(name)) throw new RangeError(`Unknown profile ${name}; available: ${availableProfiles().join(', ')}`);
  const file = name === 'chrome158' || name === 'chrome158-headless-macos' || name === 'cronet145' ? `${root}/${name}.json` : null;
  return file ? JSON.parse(readFileSync(file, 'utf8')) : structuredClone(catalog[name]);
}
export function registerProfile(name, sample) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(name) || availableProfiles().includes(name)) throw new RangeError(`Invalid or existing profile name: ${name}`);
  const profile = getProfile(sample);
  if (!profile || typeof profile !== 'object') throw new TypeError('profile must be a mapping');
  registered.set(name, profile); return name;
}
