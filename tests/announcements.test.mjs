import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../api/game.js';
import { GAME } from '../assets/js/game/config.js';
import { versionAbove } from '../server/announcements.js';

function fakeDb() {
  const data = new Map();
  const snapOf = (path, value) => ({ id: path.split('/').pop(), exists: value !== undefined, data: () => (value === undefined ? undefined : structuredClone(value)) });
  const ref = path => ({
    path,
    async get() { return snapOf(path, data.get(path)); },
    async set(value) { data.set(path, { ...value }); },
    async update(value) { data.set(path, { ...data.get(path), ...value }); },
    async delete() { data.delete(path); }
  });
  const query = (name, filters = [], sort = null, after = null, size = Infinity) => ({
    where: (field, op, value) => query(name, [...filters, [field, value]], sort, after, size),
    orderBy: (field, dir) => query(name, filters, [field, dir], after, size),
    startAfter: doc => query(name, filters, sort, doc, size),
    limit: n => query(name, filters, sort, after, n),
    async get() {
      let rows = [...data.entries()].filter(([path]) => path.startsWith(`${name}/`)).map(([path, value]) => ({ path, value }));
      rows = rows.filter(row => filters.every(([field, value]) => row.value[field] === value));
      if (sort) rows.sort((a, b) => (sort[1] === 'desc' ? b.value[sort[0]] - a.value[sort[0]] : a.value[sort[0]] - b.value[sort[0]]));
      if (after) rows = rows.slice(rows.findIndex(row => row.path === after.path) + 1);
      return { docs: rows.slice(0, size).map(row => ({ ...snapOf(row.path, row.value), path: row.path })) };
    }
  });
  return {
    data,
    doc: ref,
    collection: name => ({ ...query(name), doc: () => ref(`${name}/${Math.random().toString(36).slice(2).padEnd(20, 'x').slice(0, 20)}`) })
  };
}

const ADMIN = { uid: 'admin', name: 'Admin', anon: false, email: 'admin@example.com', verified: true, provider: 'google.com' };

function setup() {
  const db = fakeDb();
  const handle = createApi({ db, verify: async t => (t === 'user' ? ADMIN : null), secret: () => 's', now: () => 1_000_000, adminEmail: 'admin@example.com', releaseSecret: 'release-secret' });
  return { db, handle };
}

const release = (handle, version, at = 1000) => handle('release-secret', { action: 'publishRelease', version, title: `${GAME.name} ${version}`, body: '', at });

test('versionAbove compares numerically', () => {
  assert.equal(versionAbove('1.18.0', '1.17.0'), true);
  assert.equal(versionAbove('10.0.0', '9.4.2'), true);
  assert.equal(versionAbove('1.17.0', '1.17.0'), false);
  assert.equal(versionAbove('1.9.0', '1.17.0'), false);
  assert.equal(versionAbove('bad', '1.0.0'), false);
});

test('listAnnouncements returns every announcement, not just the first batch', async () => {
  const { handle } = setup();
  for (let i = 1; i <= 450; i++) await release(handle, `1.${i}.0`, i);
  const out = await handle('user', { action: 'listAnnouncements' });
  assert.equal(out.items.length, 450);
  assert.equal(new Set(out.items.map(item => item.id)).size, 450);
  assert.equal(out.items[0].version, '1.450.0');
  assert.equal(out.items[449].version, '1.1.0');
});

test('pinned announcements are listed first', async () => {
  const { handle } = setup();
  await release(handle, '1.0.0', 10);
  await release(handle, '1.1.0', 20);
  await handle('user', { action: 'createAnnouncement', title: 'Pinned note', body: '', tag: 'news', pinned: true });
  const out = await handle('user', { action: 'listAnnouncements' });
  assert.equal(out.items[0].title, 'Pinned note');
  assert.equal(out.items.length, 3);
});

test('removeReleases needs the release secret', async () => {
  const { handle } = setup();
  await assert.rejects(handle('user', { action: 'removeReleases', above: '1.0.0' }), err => err.status === 403 && err.code === 'secret');
  await assert.rejects(handle(null, { action: 'removeReleases', above: '1.0.0' }), err => err.status === 403);
});

test('removeReleases deletes only versions above the floor and honours dry runs', async () => {
  const { handle, db } = setup();
  for (const [i, version] of ['1.16.0', '1.17.0', '2.0.0', '9.4.2', '10.0.0'].entries()) await release(handle, version, i + 1);
  await handle('user', { action: 'createAnnouncement', title: 'Plain post', body: '', tag: 'news', pinned: false });
  const dry = await handle('release-secret', { action: 'removeReleases', above: '1.17.0', dry: true });
  assert.deepEqual(dry.removed, ['2.0.0', '9.4.2', '10.0.0']);
  assert.equal(db.data.size, 6);
  const real = await handle('release-secret', { action: 'removeReleases', above: '1.17.0' });
  assert.deepEqual(real.removed, ['2.0.0', '9.4.2', '10.0.0']);
  const left = (await handle('user', { action: 'listAnnouncements' })).items;
  assert.deepEqual(left.map(item => item.version).filter(Boolean).sort(), ['1.16.0', '1.17.0']);
  assert.ok(left.some(item => item.title === 'Plain post'));
});

test('removeReleases can target exact versions and rejects an empty request', async () => {
  const { handle } = setup();
  await release(handle, '3.0.0');
  await release(handle, '3.1.0');
  await assert.rejects(handle('release-secret', { action: 'removeReleases' }), err => err.status === 400);
  const out = await handle('release-secret', { action: 'removeReleases', versions: ['3.0.0', 'junk'] });
  assert.deepEqual(out.removed, ['3.0.0']);
  const left = (await handle('user', { action: 'listAnnouncements' })).items;
  assert.deepEqual(left.map(item => item.version), ['3.1.0']);
});

test('a refresh publish overwrites an announcement with the same version', async () => {
  const { handle } = setup();
  await release(handle, '1.0.0', 500);
  const again = await handle('release-secret', { action: 'publishRelease', version: '1.0.0', title: `${GAME.name} 1.0.0: Fixed`, body: 'x', at: 700, update: true });
  assert.equal(again.updated, true);
  const items = (await handle('user', { action: 'listAnnouncements' })).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].title, `${GAME.name} 1.0.0: Fixed`);
  assert.equal(items[0].at, 700);
});