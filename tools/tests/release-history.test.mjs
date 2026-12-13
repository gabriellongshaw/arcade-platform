import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planHistory } from '../../game-kit/release-lib.mjs';
import { SITE_FILES } from '../sync-site.mjs';
import { releaseVersion } from '../../game-kit/lib.mjs';

const day = n => Date.UTC(2026, 11, n, 12);
const entries = list => list.map(([d, subject, body = ''], i) => ({ sha: `${i}`.padEnd(40, '0'), time: day(d), subject, body }));

test('history is tagged once per day of work, starting at 0.1.0', () => {
  const steps = planHistory(entries([[1, 'feat: first'], [1, 'fix: second'], [2, 'fix: third'], [3, 'feat: fourth']]));
  assert.deepEqual(steps.map(s => s.version), ['v0.1.0', 'v0.1.1', 'v0.2.0']);
  assert.equal(steps[0].subject, 'fix: second');
  assert.equal(steps[0].count, 2);
});

test('days without a release-worthy commit roll into the next release', () => {
  const steps = planHistory(entries([[1, 'feat: first'], [2, 'chore: tidy'], [2, 'docs: words'], [3, 'fix: bug']]));
  assert.deepEqual(steps.map(s => s.version), ['v0.1.0', 'v0.1.1']);
  assert.equal(steps[1].count, 3);
});

test('one tag per commit when asked', () => {
  const steps = planHistory(entries([[1, 'feat: a'], [1, 'feat: b'], [1, 'fix: c']]), { group: 'commit' });
  assert.deepEqual(steps.map(s => s.version), ['v0.1.0', 'v0.2.0', 'v0.2.1']);
});

test('breaking changes stay below 1.0.0 until the product is released as 1.0.0', () => {
  const steps = planHistory(entries([[1, 'feat!: rewrite'], [2, 'feat!: again']]));
  assert.deepEqual(steps.map(s => s.version), ['v0.1.0', 'v0.2.0']);
});

test('commits marked skip release are ignored', () => {
  const steps = planHistory(entries([[1, 'feat: a'], [2, 'chore(release): update version [skip release]']]));
  assert.deepEqual(steps.map(s => s.version), ['v0.1.0']);
});

test('sites fetch the account and release files from the platform', () => {
  const targets = SITE_FILES.map(([, to]) => to);
  for (const file of ['assets/js/site/auth.js', 'assets/js/site/account.js', 'assets/js/core/cloud.js', 'assets/js/core/graphics.js', 'assets/js/components/blur-setting.js', 'scripts/platform/release.mjs', 'scripts/platform/release-lib.mjs']) assert.ok(targets.includes(file), file);
});

test('the platform version comes from the release tag it was fetched at', () => {
  assert.equal(releaseVersion('v1.4.2', '1.0.0'), '1.4.2');
  assert.equal(releaseVersion('main', '1.0.0'), '1.0.0');
  assert.equal(releaseVersion(null, '1.0.0'), '1.0.0');
});