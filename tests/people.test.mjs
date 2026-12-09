import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDb } from './fakedb.mjs';
import { createPeople, IDENTITY } from '../server/people.js';
import { createSocial } from '../server/social.js';
import { Fail } from '../server/runtime.js';

const sanitize = raw => ({ coins: 0, privacy: {}, ...(raw || {}) });
const view = p => p;

function game(db, id) {
  const people = createPeople({ db, game: { id } });
  async function load(tx, uid) {
    const snap = await people.read(tx, uid);
    if (!snap.hasProfile) throw new Fail(409, 'no-profile');
    return sanitize(snap.data());
  }
  const social = createSocial({ db, game: { id }, people, load, sanitize, view, Fail, publish: async () => true, now: () => Date.now(), reservedNames: ['dash', 'flit'] });
  return { people, social, load };
}
const user = { uid: 'u1', name: 'Gabriel' };

test('split sends identity to the account and the rest to the game', () => {
  const { people } = game(createFakeDb(), 'dash');
  const { account, profile } = people.split({ username: 'gab', coins: 5, displayName: 'G', owned: ['a'] });
  assert.deepEqual(Object.keys(account).sort(), ['displayName', 'username']);
  assert.deepEqual(Object.keys(profile).sort(), ['coins', 'owned']);
  assert.ok(IDENTITY.includes('privacy'));
});

test('a username chosen in one game is the same person in the other', async () => {
  const db = createFakeDb();
  const dash = game(db, 'dash');
  const flit = game(db, 'flit');
  db.store.set('dashProfiles/u1', { coins: 10 });
  await dash.social.setUsername(user, { username: 'gab' });
  assert.equal(db.store.get('usernames/gab').uid, 'u1');
  assert.equal(db.store.get('accounts/u1').username, 'gab');
  assert.equal(db.store.get('dashProfiles/u1').username, undefined);

  db.store.set('flitProfiles/u1', { coins: 3 });
  const seen = await flit.people.get('u1');
  assert.equal(seen.data().username, 'gab');
  assert.equal(seen.data().coins, 3);
});

test('usernames are unique across games and game ids are reserved', async () => {
  const db = createFakeDb();
  const dash = game(db, 'dash');
  const flit = game(db, 'flit');
  db.store.set('dashProfiles/u1', {});
  db.store.set('flitProfiles/u2', {});
  await dash.social.setUsername(user, { username: 'gab' });
  await assert.rejects(() => flit.social.setUsername({ uid: 'u2', name: 'B' }, { username: 'gab' }), { message: /taken/ });
  await assert.rejects(() => flit.social.setUsername({ uid: 'u2', name: 'B' }, { username: 'dash' }), { message: /taken/ });
});

test('legacy identity on an old game profile still reads, and the account wins when set', async () => {
  const db = createFakeDb();
  const { people } = game(db, 'dash');
  db.store.set('dashProfiles/u1', { username: 'old', coins: 2 });
  assert.equal((await people.get('u1')).data().username, 'old');
  db.store.set('accounts/u1', { username: 'new' });
  const merged = (await people.get('u1')).data();
  assert.equal(merged.username, 'new');
  assert.equal(merged.coins, 2);
});

test('write creates the game profile only when asked and never copies identity into it', async () => {
  const db = createFakeDb();
  const { people } = game(db, 'flit');
  await db.runTransaction(async tx => people.write(tx, 'u9', { username: 'x', coins: 1 }, { create: true }));
  assert.deepEqual(db.store.get('flitProfiles/u9'), { coins: 1 });
  assert.equal(db.store.get('accounts/u9').username, 'x');
});

test('friends are shared: a request made in one game shows in the other', async () => {
  const db = createFakeDb();
  const dash = game(db, 'dash');
  const flit = game(db, 'flit');
  for (const [uid, n] of [['u1', 'gab'], ['u2', 'bob']]) {
    db.store.set(`dashProfiles/${uid}`, {});
    db.store.set(`flitProfiles/${uid}`, {});
    await dash.social.setUsername({ uid, name: n }, { username: n });
  }
  await dash.social.request({ uid: 'u1', name: 'gab' }, { username: 'bob' });
  assert.equal(db.store.get('friends/u1/entries/u2').state, 'out');
  assert.ok(![...db.store.keys()].some(k => /^(dash|flit)Friends/.test(k)));
  const seen = await flit.social.social({ uid: 'u2', name: 'bob' });
  assert.deepEqual(seen.incoming.map(p => p.username), ['gab']);
  await flit.social.respond({ uid: 'u2', name: 'bob' }, { uid: 'u1', accept: true });
  const back = await dash.social.social({ uid: 'u1', name: 'gab' });
  assert.deepEqual(back.friends.map(p => p.username), ['bob']);
});