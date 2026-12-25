import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const include = process.env.NODE_INCLUDE || join(process.execPath, '..', '..', 'include', 'node');
const output = join(root, 'build', 'Release', 'hitcronet.node');
mkdirSync(join(root, 'build', 'Release'), { recursive: true });
const args = ['-std=c++17', '-shared', '-fPIC', '-DNAPI_VERSION=8', `-I${include}`, join(root, 'native', 'hitcronet.cc'), '-o', output];
if (process.platform === 'darwin') args.push('-undefined', 'dynamic_lookup');
execFileSync(process.env.CXX || 'c++', args, { stdio: 'inherit' });
console.log(output);
