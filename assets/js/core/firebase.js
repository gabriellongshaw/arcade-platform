import { GAME } from '../game/config.js';
import { CLOUD } from './cloud.js';

let cached = null;

const SDK = 'https://www.gstatic.com/firebasejs/10.5.2';

export function loadFirebase() {
  if (window.__gameRedirect) return new Promise(() => {});
  if (!cached) {
    cached = (async () => {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-auth.js`),
        GAME.firestore ? import(`${SDK}/firebase-firestore.js`) : null
      ]);
      const app = appMod.initializeApp(CLOUD.firebase)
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