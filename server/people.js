import { FieldValue } from 'firebase-admin/firestore';

export const IDENTITY = ['username', 'usernameAt', 'displayName', 'displayLower', 'photoMode', 'photoOn', 'photoData', 'photo', 'name', 'searchable', 'privacy', 'publicBoard'];

const isIdentity = key => IDENTITY.includes(key);

export function createPeople({ db, game }) {
  const accountRef = uid => db.doc(`accounts/${uid}`);
  const profileRef = uid => db.doc(`${game.id}Profiles/${uid}`);

  const merge = (account, profile) => {
    if (!account && !profile) return undefined;
    const out = { ...(profile || {}) };
    if (account) for (const key of IDENTITY) if (account[key] !== undefined) out[key] = account[key];
    return out;
  };

  const snapOf = (accountSnap, profileSnap) => ({
    id: profileSnap.id,
    exists: accountSnap.exists || profileSnap.exists,
    hasProfile: profileSnap.exists,
    data: () => merge(accountSnap.exists ? accountSnap.data() : null, profileSnap.exists ? profileSnap.data() : null)
  });

  function split(change) {
    const account = {};
    const profile = {};
    for (const [key, value] of Object.entries(change)) (isIdentity(key) ? account : profile)[key] = value;
    if ('updatedAt' in change && Object.keys(account).length && Object.keys(profile).length) account.updatedAt = change.updatedAt;
    return { account, profile };
  }

  return {
    accountRef,
    profileRef,
    split,
    merge,

    async read(tx, uid) {
      const [a, p] = await Promise.all([tx.get(accountRef(uid)), tx.get(profileRef(uid))]);
      return snapOf(a, p);
    },

    async get(uid) {
      const [a, p] = await Promise.all([accountRef(uid).get(), profileRef(uid).get()]);
      return snapOf(a, p);
    },

    async getMany(uids) {
      if (!uids.length) return [];
      const snaps = await db.getAll(...uids.map(accountRef), ...uids.map(profileRef));
      return uids.map((_, i) => snapOf(snaps[i], snaps[uids.length + i]));
    },

    write(tx, uid, change, { create = false } = {}) {
      const { account, profile } = split(change);
      if (Object.keys(account).length) tx.set(accountRef(uid), account, { merge: true });
      if (Object.keys(profile).length) {
        if (create) tx.set(profileRef(uid), profile, { merge: true });
        else tx.update(profileRef(uid), profile);
      }
    },

    touch: () => ({ updatedAt: FieldValue.serverTimestamp() })
  };
}