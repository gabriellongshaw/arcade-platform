import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { render, withCsp, withGameCss, contentSecurityPolicy, withPrecache } from '../../game-kit/lib.mjs';
import { rulesFor } from '../rules.mjs';

const game = { id: 'x', name: 'X', firestore: false, csp: { playPages: ['play/index.html'], play: { script: 'https://ads.example' } } };

test('render fills tokens, includes and conditionals, and fails loudly on a missing value', () => {
  assert.equal(render('{{name}}{{#if firestore}}!{{/if}} {{include a}}', game, {}, () => '[{{id}}]'), 'X [x]');
  assert.throws(() => render('{{nope}}', game, {}, () => ''), /no value for \{\{nope\}\}/);
});

test('CSP follows the config, and only play pages get the extras', () => {
  assert.ok(!contentSecurityPolicy(game).includes('firebaseio'));
  assert.ok(contentSecurityPolicy({ ...game, firestore: true }).includes('firebaseio'));
  const html = '<meta http-equiv="Content-Security-Policy" content="old">';
  assert.ok(withCsp(html, game, 'play/index.html').includes('ads.example'));
  assert.ok(!withCsp(html, game, 'index.html').includes('ads.example'));
  assert.equal(withCsp(withCsp(html, game, 'index.html'), game, 'index.html'), withCsp(html, game, 'index.html'));
});

test('game.css is linked last, once, with the right depth, and removed when absent', () => {
  const html = '<html><head>\n  <link rel="stylesheet" href="a.css">\n</head></html>';
  const a = withGameCss(html, 'shop/index.html', true);
  assert.equal(withGameCss(a, 'shop/index.html', true), a);
  assert.ok(a.includes('href="../assets/css/game.css"'));
  assert.equal(withGameCss(a, 'shop/index.html', false), html);
});

test('precache block is replaced in place', () => {
  const sw = "a\nconst CACHE_VERSION = 'old';\nconst PRECACHE = [\n  'x'\n];\nb";
  assert.ok(withPrecache(sw, { version: 'v1', files: ['y'] }).includes("'v1'"));
  assert.throws(() => withPrecache('nothing', { version: 'v', files: [] }));
});

test('rules: default deny, shared collections closed, only listed collections opened', () => {
  const rules = rulesFor(JSON.parse(readFileSync(new URL('../../registry.json', import.meta.url))).games);
  assert.match(rules, /match \/accounts\/\{uid\} \{ allow read, write: if false; \}/);
  assert.match(rules, /match \/dashBoardThird\/\{uid\} \{ allow read: if true/);
  assert.ok(!rules.includes('flitBoard'));
  assert.match(rules, /match \/\{document=\*\*\} \{ allow read, write: if false; \}\s*\n\s*\}\n\}/);
});
test('CSP lets the shell frame the game pages it hosts', () => {
  assert.match(contentSecurityPolicy(game), /frame-src 'self' /);
});

test('releases are picked from tags by "latest", a major, or a minor', async () => {
  const { pickRelease } = await import('../../seeds/scripts/platform.mjs');
  const tags = ['v1.0.0', 'v1.2.0', 'v1.10.1', 'v2.0.0', 'v1.10.0', 'nightly'];
  assert.equal(pickRelease('latest', tags), 'v2.0.0');
  assert.equal(pickRelease('1', tags), 'v1.10.1');
  assert.equal(pickRelease('v1.2', tags), 'v1.2.0');
  assert.equal(pickRelease('3', tags), null);
  assert.equal(pickRelease('main', tags), null);
});

test('the ignore block is added once, replaced in place, and leaves other lines alone', async () => {
  const { withIgnoreBlock } = await import('../managed.mjs');
  const first = withIgnoreBlock('node_modules/\n', ['b.js', 'a.js']);
  assert.match(first, /^node_modules\/\n\n# >>> platform files/);
  assert.ok(first.indexOf('/a.js') < first.indexOf('/b.js'));
  const second = withIgnoreBlock(`${first}.vercel/\n`, ['c.js']);
  assert.equal(second.match(/>>> platform files/g).length, 1);
  assert.ok(second.includes('/c.js') && !second.includes('/a.js') && second.includes('.vercel/'));
});

test('sync --deploy fills an empty game, ignores what it fetched, and a second run changes nothing', async () => {
  const { execFileSync } = await import('node:child_process');
  const { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'game-'));
  mkdirSync(join(dir, 'assets/js/game'), { recursive: true });
  writeFileSync(join(dir, 'assets/js/game/config.js'), readFileSync(new URL('./fixtures/config.js', import.meta.url)));
  writeFileSync(join(dir, 'index.html'), '<!DOCTYPE html><html><head></head><body></body></html>');
  const sync = [new URL('../sync.mjs', import.meta.url).pathname, dir, '--deploy'];
  const run = argv => { try { return execFileSync(process.execPath, argv, { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { return String(e.stdout); } };
  run(sync);
  for (const f of ['sw.js', 'manifest.json', 'shell.html', '404.html', 'scripts/platform/check.mjs', 'assets/js/core/shell.js', 'scripts/platform.mjs', 'platform.json']) assert.ok(existsSync(join(dir, f)), f);
  const ignore = readFileSync(join(dir, '.gitignore'), 'utf8');
  assert.match(ignore, /\/shell\.html/);
  assert.match(ignore, /\/sw\.js/);
  assert.doesNotMatch(ignore, /\/scripts\/platform\.mjs\n/, 'the fetcher stays committed');
  assert.doesNotMatch(ignore, /\/platform\.json/, 'the platform choice stays committed');
  const again = run(sync);
  assert.match(again, /0 changed/);
});

test('sync-site gives a plain site the shared 404, font, buttons and motion', async () => {
  const { execFileSync } = await import('node:child_process');
  const { existsSync, mkdtempSync, readFileSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  writeFileSync(join(dir, 'platform.json'), JSON.stringify({ kind: 'site', id: 'arcade', name: 'Arcade' }));
  execFileSync(process.execPath, [new URL('../sync-site.mjs', import.meta.url).pathname, dir], { stdio: 'pipe' });
  const gameNotFound = readFileSync(new URL('../../pages/404.html', import.meta.url), 'utf8');
  const siteNotFound = readFileSync(join(dir, '404.html'), 'utf8');
  assert.equal(siteNotFound.replace(/ data-game="arcade" data-name="Arcade"/, ''), gameNotFound);
  for (const f of ['assets/fonts/ProductSans-Regular.ttf', 'assets/css/fonts.css', 'assets/css/components/buttons.css', 'assets/css/components/account.css', 'assets/css/components/settings.css', 'assets/css/animations.css', 'assets/js/core/motion.js', 'platform.registry.json', 'platform.lock.json']) assert.ok(existsSync(join(dir, f)), f);
  assert.match(readFileSync(join(dir, '.gitignore'), 'utf8'), /\/404\.html/);
});

test('the boardgame bundle gives a board game its shared pieces and a site check that catches drift', async () => {
  const { execFileSync, spawnSync } = await import('node:child_process');
  const { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'board-'));
  writeFileSync(join(dir, 'platform.json'), JSON.stringify({ kind: 'site', bundle: 'boardgame', id: 'x', name: 'X' }));
  writeFileSync(join(dir, 'release.json'), JSON.stringify({ id: 'x', name: 'X', repo: 'o/x', versionFile: 'version.json' }));
  writeFileSync(join(dir, 'version.json'), JSON.stringify({ version: '0.1.0' }));
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ icons: [] }));
  const sync = new URL('../sync-site.mjs', import.meta.url).pathname;
  execFileSync(process.execPath, [sync, dir], { stdio: 'pipe' });
  for (const f of ['404.html', 'assets/js/components/modal.js', 'assets/js/components/version.js', 'assets/js/core/sw.js', 'assets/css/components/multiplayer.css', 'assets/js/site/account.js', 'assets/css/platform-animations.css', 'scripts/platform/release.mjs', 'scripts/platform/check.mjs', 'browserconfig.xml']) assert.ok(existsSync(join(dir, f)), f);
  assert.ok(!existsSync(join(dir, 'assets/css/components/buttons.css')), 'the game keeps its own buttons');
  assert.match(readFileSync(join(dir, '.gitignore'), 'utf8'), /\/assets\/js\/components\/modal\.js/);
  const check = () => spawnSync(process.execPath, [join(dir, 'scripts/platform/check.mjs'), dir], { encoding: 'utf8' });
  assert.match(check().stdout, /icons\.js/, 'the shared bot-difficulty page needs the game to provide core/icons.js');
  writeFileSync(join(dir, 'assets/js/core/icons.js'), 'export const difficultyIcons = {};');
  assert.equal(check().status, 0, check().stdout);
  mkdirSync(join(dir, 'assets/js/pages'), { recursive: true });
  writeFileSync(join(dir, 'assets/js/pages/home.js'), "import './gone.js';\n");
  assert.match(check().stdout, /gone\.js/);
  writeFileSync(join(dir, 'assets/js/pages/home.js'), '');
  writeFileSync(join(dir, 'assets/js/components/modal.js'), '// edited here');
  assert.match(check().stdout, /edited locally/);
});

test('the update toast cannot be left doing nothing', () => {
  const pwa = readFileSync(new URL('../../assets/js/components/update-toast.js', import.meta.url), 'utf8');
  assert.match(pwa, /'activated'/, 'reload when the worker already took over');
  assert.match(pwa, /setTimeout\(reload, \d+\)/, 'reload even if the worker never answers');
  assert.match(pwa, /reg\.waiting === worker/, 'only announce a version that is really waiting');
});