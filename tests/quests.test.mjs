import test from 'node:test';
import assert from 'node:assert/strict';
import { allQuests, applyRun, cleanQuests, dayKey, freshQuests, mergeQuests, msUntilReset, weekKey } from '../assets/js/core/quests.js';
import { MAX_STATS, SUM_STATS } from '../assets/js/game/quests.js';

const day = new Date(Date.UTC(2026, 0, 7, 12));

test('day and week keys accept a Date or milliseconds', () => {
  assert.equal(dayKey(day), '2026-01-07');
  assert.equal(weekKey(day), weekKey(day.getTime()));
  assert.match(weekKey(day), /^\d{4}-W\d{2}$/);
});

test('the reset is never in the past and a week is at most seven days', () => {
  assert.ok(msUntilReset('d', day) > 0 && msUntilReset('d', day) <= 86400000);
  assert.ok(msUntilReset('w', day) > 0 && msUntilReset('w', day) <= 7 * 86400000);
  assert.equal(msUntilReset('w', day), msUntilReset('w', day.getTime()));
});

test('quests are the same for the same day and every one has a stat the game tracks', () => {
  const q = freshQuests(day);
  assert.deepEqual(allQuests(q), allQuests(q));
  const stats = new Set([...SUM_STATS, ...MAX_STATS]);
  for (const quest of allQuests(q)) assert.ok(stats.has(quest.stat), quest.id);
});

test('a run adds to the sum stats, keeps the best for the max stats and survives cleaning', () => {
  const run = { score: 7, coins: 7, flaps: 20, meters: 90, dodged: 3, jumps: 2, doubles: 1, slides: 1, droneSlides: 0, pickups: 1, airCoins: 0, shieldSaves: 0, lanes: 0, noJump: 10, noSlide: 20, mode: 'side' };
  let q = applyRun(freshQuests(day), run, day);
  q = applyRun(q, { ...run, score: 3 }, day);
  assert.equal(q.d.runs, 2);
  assert.equal(q.d.score, 7);
  assert.deepEqual(cleanQuests(q, day), q);
  assert.equal(mergeQuests(q, q, day).d.runs, 4);
});