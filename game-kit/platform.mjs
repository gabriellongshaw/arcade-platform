import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve('.');
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const value = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

const lockFile = join(root, 'platform.lock.json');
const lock = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : null;
const source = value('--source') || (lock && lock.platform.source);
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: 'utf8', stdio: opts.stdio || 'pipe', ...opts });

let dir = value('--from');
let temp = null;
let ref = value('--ref') || (lock && lock.platform.ref) || 'main';

if (!dir) {
  if (!source) {
    console.error('No platform source. Use --from <path to arcade-platform> or --source <git url>.');
    process.exit(1);
  }
  if (flag('--latest')) {
    const tags = run('git', ['ls-remote', '--tags', '--refs', source]).stdout.split('\n').map(l => l.split('refs/tags/')[1]).filter(t => /^v\d+\.\d+\.\d+$/.test(t || ''));
    tags.sort((a, b) => { const [x, y] = [a, b].map(t => t.slice(1).split('.').map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
    if (!tags.length) {
      console.error('The platform has no releases yet.');
      process.exit(1);
    }
    ref = tags[tags.length - 1];
  }
  temp = mkdtempSync(join(tmpdir(), 'platform-'));
  const clone = run('git', ['clone', '--quiet', '--depth', '1', '--branch', ref, source, temp], { stdio: 'inherit' });
  if (clone.status !== 0) process.exit(clone.status || 1);
  dir = temp;
}

const argv = [join(resolve(dir), 'tools/sync.mjs'), root, '--ref', ref, ...(source ? ['--source', source] : []), ...(flag('--check') ? ['--check'] : []), ...(flag('--force') ? ['--force'] : [])];
const result = spawnSync(process.execPath, argv, { stdio: 'inherit' });
if (temp) rmSync(temp, { recursive: true, force: true });
process.exit(result.status === null ? 1 : result.status);