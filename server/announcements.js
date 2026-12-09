import { createHash } from 'node:crypto';
import { cleanText } from './polls.js';

export const TAGS = ['update', 'event', 'fix', 'news'];

export const ANNOUNCEMENT_LIMITS = {
  title: 120,
  body: 1500,
  batch: 200,
  pinned: 3
};

const ID = /^[A-Za-z0-9]{20}$/;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

const releaseId = version => createHash('sha1').update(`release:${version}`).digest('hex').slice(0, 20);

const compare = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

const whole = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export const versionAbove = (version, floor) => VERSION.test(version) && VERSION.test(floor) && compare(version, floor) > 0;

export function cleanAnnouncement(body) {
  const src = body && typeof body === 'object' ? body : {};
  const title = cleanText(src.title, ANNOUNCEMENT_LIMITS.title);
  if (!title) return null;
  return {
    tag: TAGS.includes(src.tag) ? src.tag : 'update',
    title,
    body: cleanText(src.body, ANNOUNCEMENT_LIMITS.body, true),
    pinned: src.pinned === true
  };
}

export function createAnnouncements({ db, game, Fail, now }) {
  const items = () => db.collection(`${game.id}Announcements`);
  const itemRef = id => db.doc(`${game.id}Announcements/${id}`);

  const shape = (id, raw) => {
    const data = raw && typeof raw === 'object' ? raw : {};
    return {
      id,
      tag: TAGS.includes(data.tag) ? data.tag : 'update',
      title: typeof data.title === 'string' ? data.title : '',
      body: typeof data.body === 'string' ? data.body : '',
      pinned: data.pinned === true,
      at: whole(data.at),
      editedAt: whole(data.editedAt),
      version: typeof data.version === 'string' && VERSION.test(data.version) ? data.version : ''
    };
  };

  const needAdmin = user => {
    if (!user.admin) throw new Fail(403, 'admin');
  };

  const needId = body => {
    if (!body || typeof body.id !== 'string' || !ID.test(body.id)) throw new Fail(400, 'id');
    return body.id;
  };

  const everything = async () => {
    const docs = [];
    let last = null;
    for (;;) {
      const query = items().orderBy('at', 'desc');
      const snap = await (last ? query.startAfter(last) : query).limit(ANNOUNCEMENT_LIMITS.batch).get();
      docs.push(...snap.docs);
      if (snap.docs.length < ANNOUNCEMENT_LIMITS.batch) return docs;
      last = snap.docs[snap.docs.length - 1];
    }
  };

  const order = list => [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at);

  const pinnedCount = async skip => {
    const snap = await items().where('pinned', '==', true).limit(ANNOUNCEMENT_LIMITS.pinned + 2).get();
    return snap.docs.filter(doc => doc.id !== skip).length;
  };

  return {
    async listAnnouncements(user) {
      const docs = await everything();
      return { admin: !!user.admin, items: order(docs.map(doc => shape(doc.id, doc.data()))) };
    },

    async createAnnouncement(user, body) {
      needAdmin(user);
      const post = cleanAnnouncement(body);
      if (!post) throw new Fail(400, 'announcement');
      if (post.pinned && (await pinnedCount(null)) >= ANNOUNCEMENT_LIMITS.pinned) throw new Fail(409, 'pinned-full');
      const ref = items().doc();
      const doc = { ...post, at: now() };
      await ref.set(doc);
      return { item: shape(ref.id, doc) };
    },

    async editAnnouncement(user, body) {
      needAdmin(user);
      const id = needId(body);
      const post = cleanAnnouncement(body);
      if (!post) throw new Fail(400, 'announcement');
      const snap = await itemRef(id).get();
      if (!snap.exists) throw new Fail(404, 'no-announcement');
      const before = shape(id, snap.data());
      if (post.pinned && !before.pinned && (await pinnedCount(id)) >= ANNOUNCEMENT_LIMITS.pinned) throw new Fail(409, 'pinned-full');
      const change = { ...post, editedAt: now() };
      await itemRef(id).update(change);
      return { item: shape(id, { ...snap.data(), ...change }) };
    },

    async publishRelease(body) {
      if (!body || typeof body.version !== 'string' || !VERSION.test(body.version)) throw new Fail(400, 'announcement');
      const post = cleanAnnouncement({ tag: 'update', title: body.title || `${game.name} ${body.version}`, body: body.body, pinned: false });
      if (!post) throw new Fail(400, 'announcement');
      const ref = itemRef(releaseId(body.version));
      const snap = await ref.get();
      const current = now();
      const at = Number.isFinite(body.at) && body.at > 0 && body.at <= current ? Math.floor(body.at) : current;
      if (snap.exists && body.update !== true) return { item: shape(ref.id, snap.data()), existing: true };
      if (snap.exists) {
        const change = { title: post.title, body: post.body, at, version: body.version };
        await ref.update(change);
        return { item: shape(ref.id, { ...snap.data(), ...change }), existing: true, updated: true };
      }
      const doc = { ...post, at, version: body.version };
      await ref.set(doc);
      return { item: shape(ref.id, doc), existing: false };
    },

    async removeReleases(body) {
      const src = body && typeof body === 'object' ? body : {};
      const wanted = new Set(Array.isArray(src.versions) ? src.versions.filter(v => typeof v === 'string' && VERSION.test(v)) : []);
      const floor = typeof src.above === 'string' && VERSION.test(src.above) ? src.above : null;
      if (!wanted.size && !floor) throw new Fail(400, 'announcement');
      const docs = await everything();
      const hits = docs
        .map(doc => shape(doc.id, doc.data()))
        .filter(item => item.version && (wanted.has(item.version) || (floor && versionAbove(item.version, floor))));
      if (src.dry !== true) await Promise.all(hits.map(item => itemRef(item.id).delete()));
      return { removed: hits.map(item => item.version).sort(compare), dry: src.dry === true };
    },

    async deleteAnnouncement(user, body) {
      needAdmin(user);
      const id = needId(body);
      await itemRef(id).delete();
      return { ok: true };
    }
  };
}