import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommit, bumpFor, newest, forcedBump, nextVersion, headline as headlineFor, playerNotes, playerTitle as playerTitleFor, notesFor } from '../scripts/platform/release-lib.mjs';

const headline = (version, list, fallback) => headlineFor(version, list, fallback, 'Dash');
const playerTitle = (version, list, written, curated) => playerTitleFor(version, list, written, curated, 'Dash');

const commits = subjects => subjects.map((subject, i) => parseCommit(`a${i}`.padEnd(40, '0'), subject));

test('title covers every feature, not only the first commit', () => {
  const list = commits(['feat: add settings page', 'feat(shop): scrolling tabs for the shop selector', 'feat: tidy home screen buttons', 'chore: bump deps']);
  const title = headline('v1.20.0', list);
  assert.equal(title, 'Dash 1.20.0: Settings page, scrolling tabs for the shop selector and tidy home screen buttons');
});

test('title mentions fixes next to features', () => {
  const list = commits(['feat: add settings page', 'fix: cramped home buttons', 'fix: shop tabs overflow']);
  assert.equal(headline('v1.20.0', list), 'Dash 1.20.0: Settings page and 2 fixes');
  assert.equal(headline('v1.20.0', commits(['feat: add settings page', 'fix: cramped home buttons'])), 'Dash 1.20.0: Settings page and fixed cramped home buttons');
});

test('patch releases list the fixes', () => {
  const list = commits(['fix: obstacle spawning', 'fix: touch input lag', 'fix(ui): menu styles']);
  assert.equal(headline('v1.8.1', list), 'Dash 1.8.1: Fixed obstacle spawning, touch input lag and menu styles');
});

test('long lists show only what fits, never a vague count', () => {
  const list = commits(['feat: add alpha thing', 'feat: add beta thing', 'feat: add gamma thing', 'feat: add delta thing', 'feat: add epsilon thing']);
  const title = headline('v2.0.0', list);
  assert.equal(title, 'Dash 2.0.0: Alpha thing, beta thing and gamma thing');
  assert.doesNotMatch(title, /more/);
  assert.ok(title.length <= 120);
  const wordy = commits([`feat: add ${'very long feature name '.repeat(6)}`, 'feat: add another long feature name that keeps going and going', 'feat: add third']);
  assert.ok(headline('v2.1.0', wordy).length <= 120);
});

test('duplicate commit texts only appear once', () => {
  const list = commits(['feat: add polls', 'feat(polls): add polls', 'feat: add Polls (#12)']);
  assert.equal(headline('v1.3.0', list), 'Dash 1.3.0: Polls');
});

test('falls back sensibly with no features or fixes', () => {
  assert.equal(headline('v1.0.0', []), 'Dash 1.0.0');
  assert.equal(headline('v1.0.1', commits(['chore: tidy'])), 'Dash 1.0.1: Tidy');
  assert.equal(headline('v1.0.0', commits(['feat: x']), 'Hand written'), 'Dash 1.0.0: Hand written');
});

test('version bumps follow conventional commits', () => {
  assert.equal(bumpFor(commits(['fix: a'])), 'patch');
  assert.equal(bumpFor(commits(['fix: a', 'feat: b'])), 'minor');
  assert.equal(bumpFor(commits(['feat!: b'])), 'major');
  assert.equal(bumpFor(commits(['chore: c'])), null);
  assert.equal(nextVersion('v1.19.0', 'minor'), 'v1.20.0');
  assert.equal(nextVersion('v1.19.0', 'patch'), 'v1.19.1');
  assert.equal(nextVersion('v1.19.4', 'major'), 'v2.0.0');
  assert.equal(nextVersion(null, 'minor'), 'v0.1.0');
});

test('notes group commits and the summary lists them', () => {
  const list = commits(['feat(ui): add settings page', 'fix: tabs', 'chore: deps']);
  const notes = notesFor(list, 'v1.0.0', 'v1.1.0', '5 December 2026', 'me/dash');
  assert.match(notes, /## Features\n\n- \*\*ui:\*\* add settings page/);
  assert.match(notes, /## Fixes/);
  assert.match(notes, /## Maintenance/);
  assert.match(notes, /compare\/v1\.0\.0\.\.\.v1\.1\.0/);
  assert.equal(playerNotes(list), '\u2022 New: Add settings page\n\u2022 Fixed: Tabs');
});

test('maintenance lines use the scope, or the type when there is none', () => {
  const list = commits(['docs: describe settings page', 'chore(pwa): refresh service worker', 'feat(ui): add thing']);
  const notes = notesFor(list, 'v1.0.0', 'v1.1.0', '5 December 2026', 'me/dash');
  assert.match(notes, /- \*\*docs:\*\* describe settings page/);
  assert.match(notes, /- \*\*pwa:\*\* refresh service worker/);
  assert.match(notes, /- \*\*ui:\*\* add thing/);
});

test('a breaking change is listed once, under breaking changes only', () => {
  const list = commits(['feat(platform)!: join the arcade', 'fix(ui): tabs']);
  const notes = notesFor(list, 'v1.0.0', 'v2.0.0', '9 December 2026', 'me/dash');
  assert.match(notes, /## Breaking changes\n\n- \*\*platform:\*\* join the arcade/);
  assert.doesNotMatch(notes, /## Features/);
  assert.equal(notes.match(/join the arcade/g).length, 1);
  assert.match(notes, /## Fixes/);
});

test('a [major] marker forces a major release without ! or a footer', () => {
  assert.equal(forcedBump('feat: big change [major]'), 'major');
  assert.equal(forcedBump('fix: x\n\nbody [MINOR] and [patch]'), 'minor');
  assert.equal(forcedBump('feat: nothing'), null);
  assert.equal(bumpFor(commits(['feat: add things', 'fix: tidy [major]'])), 'major');
  assert.equal(bumpFor(commits(['chore: only a chore [minor]'])), 'minor');
  assert.equal(bumpFor(commits(['feat: add things', 'fix: a [patch]'])), 'minor');
  assert.equal(bumpFor(commits(['feat!: break'])), 'major');
});

test('an explicit bump overrides the commits', () => {
  assert.equal(bumpFor(commits(['chore: nothing']), 'major'), 'major');
  assert.equal(bumpFor(commits(['feat: a']), 'patch'), 'patch');
  assert.equal(bumpFor(commits(['feat: a']), null), 'minor');
  assert.equal(bumpFor(commits(['feat: a']), 'auto'), 'minor');
});

test('newest picks the highest version, not the last in the list', () => {
  assert.equal(newest(['v1.9.0', 'v1.10.0', 'v1.2.0']), 'v1.10.0');
  assert.equal(newest(['v2.0.0', 'v10.1.0', 'v9.6.0']), 'v10.1.0');
  assert.equal(newest([]), null);
});

test('announcements hide internal changes and never show a count', () => {
  const list = commits(['feat(release): build titles', 'fix(pwa): refresh cache', 'feat: add settings page', 'fix(tabs): scrolling selectors', 'chore: bump deps']);
  const body = playerNotes(list);
  assert.equal(body, '\u2022 New: Add settings page\n\u2022 Fixed: Scrolling selectors');
  assert.doesNotMatch(body, /more/);
});

test('player trailers and written notes replace generated lines', () => {
  const list = [parseCommit('a'.padEnd(40, '0'), 'feat(settings): add settings page', 'Player: A new settings page for sound and controls'), parseCommit('b'.padEnd(40, '0'), 'fix: thing')];
  assert.equal(playerNotes(list), '\u2022 A new settings page for sound and controls');
  assert.equal(playerNotes(list, { notes: ['Hand written'] }), '\u2022 Hand written');
});

test('announcement titles are plain, using written or curated titles when present', () => {
  const list = commits(['feat(settings): add settings page', 'fix(tabs): scrolling selectors']);
  assert.equal(playerTitle('v1.23.0', list), 'Dash 1.23.0: New features and fixes');
  assert.equal(playerTitle('v1.23.0', commits(['feat: add thing'])), 'Dash 1.23.0: New features');
  assert.equal(playerTitle('v1.23.0', commits(['fix: thing'])), 'Dash 1.23.0: Fixes and improvements');
  assert.equal(playerTitle('v1.23.0', list, { title: 'better tabs' }), 'Dash 1.23.0: Better tabs');
  assert.equal(playerTitle('v1.23.0', list, null, 'polls'), 'Dash 1.23.0: Polls');
});

test('another product name only changes the prefix', () => {
  const list = commits(['feat: add pillars']);
  assert.equal(headlineFor('v0.5.0', list, undefined, 'Flit'), 'Flit 0.5.0: Pillars');
  assert.equal(playerTitleFor('v0.5.0', list, null, '', 'Flit'), 'Flit 0.5.0: New features');
});