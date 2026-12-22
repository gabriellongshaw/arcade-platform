import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trackedAmong, untrack, writeIgnore } from './managed.mjs';
import { CONFIG_PATH, loadConfig, manifestFor, precache, releaseVersion, render, sha, walk, withCsp, withGameCss, withPrecache } from '../game-kit/lib.mjs';

const PLATFORM = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const target = resolve(args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--ref' && args[args.indexOf(a) - 1] !== '--source') || '.');
const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const checkOnly = args.includes('--check');
const deploy = args.includes('--deploy');
const force = args.includes('--force') || deploy;
const untrackAfter = args.includes('--untrack');
const OWN = new Set(['scripts/platform.mjs']);
const BOARDGAME_EXTRAS = [
  ['boardgame/assets/js/components/backButton.js', 'assets/js/components/backButton.js'],
  ['boardgame/assets/js/components/confetti.js', 'assets/js/components/confetti.js'],
  ['boardgame/assets/js/components/modal.js', 'assets/js/components/dialog.js'],
  ['boardgame/assets/js/components/qrScanner.js', 'assets/js/components/qrScanner.js'],
  ['boardgame/assets/css/components/modal.css', 'assets/css/components/dialog.css'],
  ['boardgame/assets/css/components/multiplayer.css', 'assets/css/components/multiplayer.css']
];

const pkg = JSON.parse(readFileSync(join(PLATFORM, 'package.json'), 'utf8'));
const seams = JSON.parse(readFileSync(join(PLATFORM, 'seams.json'), 'utf8')).required;
const commit = (() => {
  try {
    return execFileSync('git', ['-C', PLATFORM, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
})();

const read = file => readFileSync(file);
const rel = file => file;

export async function plan(game, targetDir, view = {}) {
  const files = new Map();
  const take = (from, to) => files.set(to, read(join(PLATFORM, from)));

  for (const f of walk(join(PLATFORM, 'assets'))) if (!f.startsWith('js/site/')) take(`assets/${f}`, `assets/${f}`);
  for (const f of walk(join(PLATFORM, 'server'))) take(`server/${f}`, `server/${f}`);
  for (const f of walk(join(PLATFORM, 'tests'))) take(`tests/${f}`, `tests/${f}`);
  for (const f of walk(join(PLATFORM, 'game-kit'))) if (f !== 'platform.mjs') files.set(`scripts/platform/${f}`, read(join(PLATFORM, 'game-kit', f)));

  if (game.boardgame) for (const [from, to] of BOARDGAME_EXTRAS) take(from, to);

  const partial = name => {
    for (const dir of [join(targetDir, 'partials'), join(PLATFORM, 'partials')]) {
      const f = join(dir, `${name}.html`);
      if (existsSync(f)) return readFileSync(f, 'utf8');
    }
    throw new Error(`Missing partial "${name}". Add partials/${name}.html to the game.`);
  };
  for (const f of walk(join(PLATFORM, 'pages'))) {
    let html = render(readFileSync(join(PLATFORM, 'pages', f), 'utf8'), game, view, partial, f);
    if (f.endsWith('.html')) html = html.replace(/<html\b([^>]*)>/i, (_, attrs) => `<html${attrs} data-game="${game.id}" data-name="${game.name}">`);
    files.set(f, html);
  }
  return files;
}

const view = { platformSource: pkg.repository };
async function main() {
  if (!existsSync(join(target, CONFIG_PATH))) {
    console.error(`${CONFIG_PATH} not found in ${target}. Create the game first (see the platform README).`);
    process.exit(1);
  }
  const game = await loadConfig(target);
  const ejected = new Set(game.ejected || []);
  const lockFile = join(target, 'platform.lock.json');
  const old = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : { files: {} };
  const hasGameCss = existsSync(join(target, 'assets/css/game.css'));

  const wanted = await plan(game, target, view);
  const next = {};
  const problems = [];
  const changed = [];
  const hashOf = (path, data) => sha(data);

  for (const [path, data] of wanted) {
    if (ejected.has(path)) continue;
    let out = data;
    if (path.endsWith('.html')) out = withGameCss(withCsp(String(data), game, path), path, hasGameCss);
    next[path] = out;
  }
  for (const path of ejected) if (!wanted.has(path)) problems.push(`ejected "${path}" is no longer in the platform. Remove it from "ejected" in ${CONFIG_PATH} if it is the game's own.`);

  const lockedHash = {};
  for (const [path, data] of Object.entries(next)) {
    const file = join(target, path);
    const onDisk = existsSync(file) ? read(file) : null;
    const wasLocked = path in old.files;
    if (onDisk && !wasLocked && !force) {
      problems.push(`${path} already exists and is not from the platform. Add it to "ejected" in ${CONFIG_PATH} to keep it, or move it away.`);
      continue;
    }
    if (onDisk && wasLocked && sha(onDisk) !== old.files[path] && sha(onDisk) !== sha(data) && !force) {
      problems.push(`${path} was edited here but belongs to the platform. Move the change into the platform repo, or add it to "ejected" in ${CONFIG_PATH}.`);
      continue;
    }
    lockedHash[path] = hashOf(path, data);
    if (!onDisk || sha(onDisk) !== lockedHash[path]) changed.push(`${onDisk ? 'update' : 'add'} ${path}`);
  }

  const removals = [];
  for (const [path, hash] of Object.entries(old.files)) {
    if (path in next || ejected.has(path) || OWN.has(path)) continue;
    const file = join(target, path);
    if (!existsSync(file)) continue;
    if (sha(read(file)) === hash || force) removals.push(path);
    else problems.push(`${path} is no longer in the platform but was edited here. Delete it or add it to "ejected".`);
  }

  if (problems.length) {
    console.error(`Cannot sync ${game.id}:\n${problems.map(p => `  - ${p}`).join('\n')}`);
    process.exit(1);
  }

  if (checkOnly) {
    for (const c of changed) console.log(c);
    for (const r of removals) console.log(`remove ${r}`);
    console.log(changed.length || removals.length ? `${changed.length + removals.length} change(s) pending` : 'platform is up to date');
    process.exit(changed.length || removals.length ? 1 : 0);
  }

  for (const path of Object.keys(lockedHash)) {
    const file = join(target, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, next[path]);
  }
  for (const path of removals) rmSync(join(target, path), { force: true });

  const own = walk(target).filter(f => f.endsWith('.html') && !(f in lockedHash) && !f.startsWith('partials/') && !f.startsWith('.'));
  for (const f of own) {
    const html = readFileSync(join(target, f), 'utf8');
    const fixed = withGameCss(withCsp(html, game, f), f, hasGameCss);
    if (fixed !== html) {
      writeFileSync(join(target, f), fixed);
      changed.push(`update ${f}`);
    }
  }

  writeFileSync(join(target, 'manifest.json'), manifestFor(game));
  const swTemplate = readFileSync(join(PLATFORM, 'sw.js'), 'utf8').replace(/\{\{id\}\}/g, game.id);
  writeFileSync(join(target, 'sw.js'), withPrecache(swTemplate, precache(target)));

  for (const f of walk(join(PLATFORM, 'seeds'))) {
    const dest = join(target, f);
    if (existsSync(dest)) continue;
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, render(readFileSync(join(PLATFORM, 'seeds', f), 'utf8'), game, view, () => { throw new Error('seeds cannot include partials'); }, `seeds/${f}`));
    changed.push(`seed ${f}`);
  }

  const version = releaseVersion(opt('--ref'), pkg.version);
  const lock = {
    platform: { source: opt('--source') || (old.platform && old.platform.source) || pkg.repository || null, ref: opt('--ref') || (old.platform && old.platform.ref) || null, version, commit },
    files: Object.fromEntries(Object.entries(lockedHash).sort(([a], [b]) => (a < b ? -1 : 1)))
  };
  writeFileSync(lockFile, JSON.stringify(lock, null, 2));

  const managed = [...Object.keys(lockedHash), 'manifest.json', 'sw.js', 'platform.lock.json'];
  if (writeIgnore(target, managed)) changed.push('update .gitignore');
  const tracked = trackedAmong(target, managed);
  if (tracked.length && untrackAfter) console.log(`untracked ${untrack(target, managed)} file(s) from git (they are fetched on deploy now); commit the removal`);
  else if (tracked.length) console.log(`note: ${tracked.length} platform file(s) are still tracked by git. Run \`npm run platform -- --untrack\` once, then commit.`);

  const missing = seams.filter(s => !existsSync(join(target, s)));
  for (const c of changed) console.log(c);
  for (const r of removals) console.log(`remove ${r}`);
  console.log(`${game.id}: platform ${version}${commit ? ` (${commit})` : ''}, ${Object.keys(lockedHash).length} files, ${changed.length + removals.length} changed`);
  if (missing.length) {
    console.error(`\nThe game still has to provide:\n${missing.map(m => `  - ${m}`).join('\n')}`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();