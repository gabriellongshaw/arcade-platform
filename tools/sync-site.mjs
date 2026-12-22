import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { releaseVersion, sha, walk } from '../game-kit/lib.mjs';
import { trackedAmong, untrack, writeIgnore } from './managed.mjs';

const PLATFORM = fileURLToPath(new URL('../', import.meta.url));

export const SITE_FILES = [
  ['pages/404.html', '404.html'],
  ['assets/fonts/ProductSans-Regular.ttf', 'assets/fonts/ProductSans-Regular.ttf'],
  ['assets/css/fonts.css', 'assets/css/fonts.css'],
  ['assets/css/animations.css', 'assets/css/animations.css'],
  ['assets/css/components/buttons.css', 'assets/css/components/buttons.css'],
  ['assets/css/components/account.css', 'assets/css/components/account.css'],
  ['assets/css/components/settings.css', 'assets/css/components/settings.css'],
  ['assets/css/components/friends.css', 'assets/css/components/friends.css'],
  ['assets/css/components/player.css', 'assets/css/components/player.css'],
  ['assets/js/core/privacy.js', 'assets/js/core/privacy.js'],
  ['assets/js/components/ui.js', 'assets/js/components/ui.js'],
  ['assets/js/core/motion.js', 'assets/js/core/motion.js'],
  ['assets/js/core/cloud.js', 'assets/js/core/cloud.js'],
  ['assets/js/core/graphics.js', 'assets/js/core/graphics.js'],
  ['assets/js/components/blur-setting.js', 'assets/js/components/blur-setting.js'],
  ['assets/js/site/auth.js', 'assets/js/site/auth.js'],
  ['assets/js/site/account.js', 'assets/js/site/account.js'],
  ['game-kit/release.mjs', 'scripts/platform/release.mjs'],
  ['game-kit/release-lib.mjs', 'scripts/platform/release-lib.mjs'],
  ['registry.json', 'platform.registry.json']
];

// A bundle is a ready-made set of shared files for a kind of site. Set "bundle" in
// platform.json to use one instead of the launcher's list. `boardgame` is for
// two-player board games (Othello, Connect Four): the account menu and sign-in, the
// release tools, and the modal, multiplayer, confetti, QR and bot-difficulty pieces
// those games used to each carry a copy of. Everything in boardgame/ is copied to the
// same path in the game; the pairs below are files that live elsewhere in the platform.
export const BUNDLES = {
  boardgame: {
    dir: 'boardgame',
    files: [
      ['pages/404.html', '404.html'],
      ['assets/fonts/ProductSans-Regular.ttf', 'assets/fonts/ProductSans-Regular.ttf'],
      ['assets/css/fonts.css', 'assets/css/fonts.css'],
      ['assets/css/animations.css', 'assets/css/platform-animations.css'],
      ['assets/css/components/account.css', 'assets/css/components/account.css'],
      ['assets/js/core/motion.js', 'assets/js/core/motion.js'],
      ['assets/js/core/cloud.js', 'assets/js/core/cloud.js'],
      ['assets/js/site/auth.js', 'assets/js/site/auth.js'],
      ['assets/js/site/account.js', 'assets/js/site/account.js'],
      ['game-kit/release.mjs', 'scripts/platform/release.mjs'],
      ['game-kit/release-lib.mjs', 'scripts/platform/release-lib.mjs'],
      ['game-kit/check.mjs', 'scripts/platform/check.mjs'],
      ['game-kit/lib.mjs', 'scripts/platform/lib.mjs'],
      ['game-kit/serve.mjs', 'scripts/platform/serve.mjs']
    ]
  }
};

export function siteFiles(site) {
  const files = new Map();
  const bundle = site.bundle ? BUNDLES[site.bundle] : null;
  if (site.bundle && !bundle) throw new Error(`Unknown bundle "${site.bundle}". Known: ${Object.keys(BUNDLES).join(', ')}.`);
  if (bundle) for (const f of walk(join(PLATFORM, bundle.dir))) files.set(f, readFileSync(join(PLATFORM, bundle.dir, f)));
  for (const [from, to] of bundle ? bundle.files : SITE_FILES) {
    let data = readFileSync(join(PLATFORM, from));
    if (to.endsWith('.html')) data = String(data).replace(/<html\b([^>]*)>/i, (_, attrs) => `<html${attrs} data-game="${site.id}" data-name="${site.name}">`);
    files.set(to, data);
  }
  return files;
}

function main() {
  const args = process.argv.slice(2);
  const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const target = resolve(args.find((a, i) => !a.startsWith('--') && !['--ref', '--source'].includes(args[i - 1])) || '.');
  const configFile = join(target, 'platform.json');
  if (!existsSync(configFile)) {
    console.error(`platform.json not found in ${target}.`);
    process.exit(1);
  }
  const site = JSON.parse(readFileSync(configFile, 'utf8'));
  if (!site.id || !site.name) {
    console.error('platform.json needs an "id" and a "name" for the site.');
    process.exit(1);
  }
  const pkg = JSON.parse(readFileSync(join(PLATFORM, 'package.json'), 'utf8'));
  const commit = (() => {
    try {
      return execFileSync('git', ['-C', PLATFORM, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return null;
    }
  })();

  const files = siteFiles(site);
  const changed = [];
  for (const [path, data] of files) {
    const file = join(target, path);
    if (!existsSync(file) || sha(readFileSync(file)) !== sha(data)) changed.push(path);
    if (args.includes('--check')) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
  if (args.includes('--check')) {
    changed.forEach(c => console.log(`update ${c}`));
    console.log(changed.length ? `${changed.length} change(s) pending` : 'platform is up to date');
    process.exit(changed.length ? 1 : 0);
  }

  const version = releaseVersion(opt('--ref'), pkg.version);
  const lock = { platform: { source: opt('--source') || site.source || pkg.repository, ref: opt('--ref'), version, commit }, files: Object.fromEntries([...files].map(([p, d]) => [p, sha(d)])) };
  writeFileSync(join(target, 'platform.lock.json'), JSON.stringify(lock, null, 2));
  const managed = [...files.keys(), 'platform.lock.json'];
  writeIgnore(target, managed);
  if (args.includes('--untrack')) console.log(`untracked ${untrack(target, managed)} file(s) from git (they are fetched on deploy now); commit the removal`);
  else if (trackedAmong(target, managed).length) console.log('note: some platform files are still tracked by git. Run `npm run platform -- --untrack` once, then commit.');
  changed.forEach(c => console.log(`${existsSync(join(target, c)) ? 'sync' : 'add'} ${c}`));
  console.log(`${site.id}: platform ${version}${commit ? ` (${commit})` : ''}, ${files.size} files`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();