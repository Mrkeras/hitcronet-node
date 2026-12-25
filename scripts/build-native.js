import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const include = process.env.NODE_INCLUDE || join(dirname(process.execPath), '..', 'include', 'node');
const output = join(root, 'build', 'Release', 'hitcronet.node');
mkdirSync(join(root, 'build', 'Release'), { recursive: true });
const source = join(root, 'native', 'hitcronet.cc');
let compiler;
let args;
if (process.platform === 'win32') {
  compiler = process.env.CXX || 'cl.exe';
  args = ['/nologo', '/LD', '/EHsc', '/std:c++17', `/I${include}`, source, `/Fe:${output}`];
  if (process.env.NODE_LIB) args.push('/link', process.env.NODE_LIB);
} else {
  compiler = process.env.CXX || 'c++';
  args = ['-std=c++17', '-shared', '-fPIC', '-DNAPI_VERSION=8', `-I${include}`, source, '-o', output];
  if (process.platform === 'darwin') args.push('-undefined', 'dynamic_lookup');
}
execFileSync(compiler, args, { stdio: 'inherit' });
console.log(output);
