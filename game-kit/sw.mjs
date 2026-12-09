import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { precache, withPrecache } from './lib.mjs';

const root = resolve(process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || '.');
const file = join(root, 'sw.js');
const current = readFileSync(file, 'utf8');
const next = withPrecache(current, precache(root));
if (process.argv.includes('--check')) {
  if (next !== current) {
    console.error('sw.js precache is out of date. Run `npm run sw`.');
    process.exit(1);
  }
  console.log('sw.js precache is up to date');
} else {
  writeFileSync(file, next);
  console.log(next === current ? 'sw.js already up to date' : 'sw.js updated');
}