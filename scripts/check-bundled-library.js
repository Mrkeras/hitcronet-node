import { existsSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

const platform = { darwin: 'macos', linux: 'linux', win32: 'windows' }[process.platform];
const arch = { arm64: 'arm64', x64: 'x64' }[process.arch];
if (!platform || !arch) throw new Error(`Unsupported hitcronet platform: ${process.platform}/${process.arch}`);
const extension = process.platform === 'darwin' ? 'dylib' : process.platform === 'win32' ? 'dll' : 'so';
const prefix = process.platform === 'win32' ? 'cronet' : 'libcronet';
const path = join('vendor', `${platform}-${arch}`, `${prefix}.145.0.7632.218.${extension}`);
if (!existsSync(path)) throw new Error(`Missing bundled Cronet library: ${path}`);
console.log(path);
