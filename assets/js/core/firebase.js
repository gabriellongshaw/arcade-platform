import { GAME } from '../game/config.js';
import { CLOUD } from './cloud.js';

let cached = null;

const SDK = 'https://www.gstatic.com/firebasejs/10.5.2';

const DB = 'firebaseLocalStorageDb';
const STORE = 'firebaseLocalStorage';

export function legacySessionKeys(apiKey = CLOUD.firebase.apiKey, name = GAME.id) {
  return { from: `firebase:authUser:${apiKey}:${name}`, to: `firebase:authUser:${apiKey}:[DEFAULT]` };
}

export async function carryOverSession({ storage = localStorage, idb = window.indexedDB, ...names } = {}) {
  const flag = `${GAME.id}:session-carried`;
  try {
    if (storage.getItem(flag)) return false;
  } catch {
    return false;
  }
  const { from, to } = legacySessionKeys(names.apiKey, names.name);
  const done = moved => {
    try {
      storage.setItem(flag, '1');
    } catch {}
    return moved;
  };
  if (!idb) return done(false);
  try {
    const db = await new Promise((resolve, reject) => {
      const request = idb.open(DB);
      request.onupgradeneeded = () => request.transaction.abort();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('blocked'));
    });
    try {
      if (!db.objectStoreNames.contains(STORE)) return done(false);
      return await new Promise((resolve, reject) => {
        let moved = false;
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        const old = store.get(from);
        old.onsuccess = () => {
          const saved = old.result;
          if (!saved || !saved.value) return;
          const current = store.get(to);
          current.onsuccess = () => {
            if (current.result) return;
            store.put({ fbase_key: to, value: { ...saved.value, appName: '[DEFAULT]' } });
            moved = true;
          };
        };
        tx.oncomplete = () => resolve(done(moved));
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export function loadFirebase() {
  if (window.__gameRedirect) return new Promise(() => {});
  if (!cached) {
    cached = (async () => {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-auth.js`),
        GAME.firestore ? import(`${SDK}/firebase-firestore.js`) : null,
        carryOverSession()
      ]);
      const app = appMod.initializeApp(CLOUD.firebase);
      const cloud = { auth: authMod.getAuth(app), authMod };
      if (fsMod) {
        cloud.db = fsMod.getFirestore(app);
        cloud.fsMod = fsMod;
      }
      return cloud;
    })();
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}