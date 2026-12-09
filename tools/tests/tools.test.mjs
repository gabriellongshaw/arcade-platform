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