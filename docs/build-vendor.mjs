#!/usr/bin/env node
// Rebuilds docs/vendor/cordis.js from the cordis package.
//
// Usage:
//   node docs/build-vendor.mjs [--prefix <dir>]
//
// <dir> must be a directory where `cordis@VERSION` and `esbuild` are already
// installed (default: looks in ./.vendor-tmp, creates it via npm if absent).
// React UMD builds are static files committed under docs/vendor/ and are not
// rebuilt here.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const out = join(here, 'vendor', 'cordis.js');

const args = process.argv.slice(2);
const prefixIdx = args.indexOf('--prefix');
const prefix = prefixIdx >= 0 ? resolve(args[prefixIdx + 1]) : join(root, '.vendor-tmp');

if (!existsSync(join(prefix, 'node_modules', 'cordis'))) {
  mkdirSync(prefix, { recursive: true });
  console.log(`Installing cordis@4.0.0-rc.16 + esbuild into ${prefix} ...`);
  writeFileSync(join(prefix, 'package.json'), '{"private":true}\n');
  execFileSync('npm', ['i', '--no-audit', '--no-fund', 'cordis@4.0.0-rc.16', 'esbuild'], {
    cwd: prefix,
    stdio: 'inherit',
  });
}

const esbuild = join(prefix, 'node_modules', '.bin', 'esbuild');
const entry = join(prefix, 'node_modules', 'cordis', 'lib', 'index.js');

execFileSync(esbuild, [entry, '--bundle', '--format=esm', '--outfile=' + out], {
  stdio: 'inherit',
});
console.log('Wrote ' + out);