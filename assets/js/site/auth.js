import { CLOUD } from '../core/cloud.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.5.2';

const listeners = new Set();
let loading = null;
let state = { status: 'loading', user: null };

let dress = user => user;

const shown = () => (state.user ? { ...state, user: dress(state.user), google: state.user.photo } : state);

function publish(next) {
  state = next;
  listeners.forEach(fn => fn(shown()));
}

export function setDress(fn) {
  dress = fn;
  publish(state);
}

export async function idToken() {
  const { auth } = await load();
  return auth.currentUser ? auth.currentUser.getIdToken() : null;
}

function load() {
  if (!loading) {
    loading = (async () => {
      const [appMod, authMod] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`)]);
      const app = appMod.initializeApp(CLOUD.firebase);
      return { auth: authMod.getAuth(app), authMod };
    })();
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

const cleanPhoto = url => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);

export const current = () => state;

export function watch(fn) {
  listeners.add(fn);
  fn(shown());
  return () => listeners.delete(fn);
}

export async function start() {
  try {
    const { auth, authMod } = await load();
    authMod.onAuthStateChanged(
      auth,
      user => {
        if (!user || user.isAnonymous) return publish({ status: 'out', user: null });
        publish({ status: 'in', user: { uid: user.uid, name: user.displayName || '', photo: cleanPhoto(user.photoURL) } });
      },
      () => publish({ status: 'unavailable', user: null })
    );
  } catch {
    publish({ status: 'unavailable', user: null });
  }
}

export async function signIn() {
  const { auth, authMod } = await load();
  const provider = new authMod.GoogleAuthProvider();
  const guest = auth.currentUser && auth.currentUser.isAnonymous ? auth.currentUser : null;
  try {
    if (guest) {
      await authMod.linkWithPopup(guest, provider);
      await guest.getIdToken(true);
      await guest.reload();
      publish({ status: 'in', user: { uid: guest.uid, name: guest.displayName || '', photo: cleanPhoto(guest.photoURL) } });
    } else {
      await authMod.signInWithPopup(auth, provider);
    }
  } catch (e) {
    if (guest && e.code === 'auth/credential-already-in-use') {
      const credential = authMod.GoogleAuthProvider.credentialFromError(e);
      if (!credential) throw e;
      await authMod.signInWithCredential(auth, credential);
      return;
    }
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      if (guest) await authMod.linkWithRedirect(guest, provider);
      else await authMod.signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}

export async function signOut() {
  const { auth, authMod } = await load();
  await authMod.signOut(auth);
}