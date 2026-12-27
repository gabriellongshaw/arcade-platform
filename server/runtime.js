import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { isAdmin } from './polls.js';

export class Fail extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export const PHOTO_MODES = ['google', 'custom', 'none'];

export const whole = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export const cleanPhoto = v => {
  try {
    return typeof v === 'string' && new URL(v).protocol === 'https:' ? v : null;
  } catch {
    return null;
  }
};

export const shortName = full => {
  const parts = typeof full === 'string' ? full.replace(/[\u0000-\u001f\u007f]/g, '').trim().split(/\s+/).filter(Boolean) : [];
  if (!parts.length) return 'Player';
  const first = parts[0].slice(0, 16);
  return parts.length === 1 ? first : `${first} ${[...parts[parts.length - 1]][0].toUpperCase()}.`;
};

export function createRunTokens({ secret, now }) {
  const sign = (uid, started) => createHmac('sha256', secret()).update(`${uid}.${started}`).digest('hex');
  return {
    issue: (uid, started) => `${uid}.${started}.${sign(uid, started)}`,
    read(uid, token) {
      const parts = typeof token === 'string' ? token.split('.') : [];
      if (parts.length !== 3 || parts[0] !== uid) return null;
      const started = Number(parts[1]);
      if (!Number.isSafeInteger(started) || started > now() + 1000) return null;
      const want = Buffer.from(sign(uid, started));
      const got = Buffer.from(parts[2]);
      if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
      return started;
    }
  };
}

const digest = value => createHash('sha256').update(String(value)).digest();

export function createDispatcher({ actions, anonActions, verify, adminEmail, releaseSecret, releases }) {
  const releaseAllowed = token => !!releaseSecret && !!token && timingSafeEqual(digest(token), digest(releaseSecret));
  return async function handle(token, body) {
    if (body && (body.action === 'publishRelease' || body.action === 'removeReleases')) {
      if (!releaseAllowed(token)) throw new Fail(403, 'secret');
      return body.action === 'publishRelease' ? releases.publishRelease(body) : releases.removeReleases(body);
    }
    const user = await verify(token);
    if (!user) throw new Fail(401, 'auth');
    const run = body && typeof body.action === 'string' && Object.hasOwn(actions, body.action) ? actions[body.action] : null;
    if (!run) throw new Fail(400, 'action');
    if (user.anon && !anonActions.has(body.action)) throw new Fail(403, 'signin');
    return run({ ...user, admin: isAdmin(user, adminEmail) }, body);
  };
}

const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function createHandler({ origins, createApi }) {
  let handle = null;
  let account = null;

  function setup() {
    if (handle) return handle;
    account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
    if (!getApps().length) initializeApp({ credential: cert(account) });
    handle = createApi({
      db: getFirestore(),
      secret: () => account.private_key,
      verify: async token => {
        try {
          const decoded = await getAuth().verifyIdToken(token);
          const provider = decoded.firebase ? decoded.firebase.sign_in_provider : null;
          return { uid: decoded.uid, name: decoded.name || null, photo: decoded.picture || null, anon: provider === 'anonymous', email: decoded.email || null, verified: decoded.email_verified === true, provider };
        } catch {
          return null;
        }
      }
    });
    return handle;
  }

  function cors(req, res) {
    const origin = req.headers.origin;
    if (origin && (origins.includes(origin) || LOCAL.test(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  return async function handler(req, res) {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    try {
      const out = await setup()(token, req.body && typeof req.body === 'object' ? req.body : {});
      return res.status(200).json(out);
    } catch (e) {
      if (e instanceof Fail) return res.status(e.status).json({ error: e.code });
      console.error(e);
      return res.status(500).json({ error: 'server' });
    }
  };
}

export const RUN_OVERLAP_MS = 15000;

export const overlaps = (started, lastEnd) => started < whole(lastEnd) - RUN_OVERLAP_MS;

export function earn(profile, amount, cap, at) {
  const day = new Date(at).toISOString().slice(0, 10);
  const used = profile.earnedDay === day ? whole(profile.earnedCoins) : 0;
  const coins = Math.max(0, Math.min(whole(amount), cap - used));
  return { coins, earnedDay: day, earnedCoins: used + coins };
}