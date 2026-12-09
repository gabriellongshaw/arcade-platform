import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { IDENTITY } from '../server/people.js';

const arg = name => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').split('=')[1];
const game = arg('game');
const write = process.argv.includes('--write');
if (!game || !/^[a-z][a-z0-9]*$/.test(game)) {
  console.error('Usage: node tools/migrate-accounts.mjs --game=<id> [--write]');
  process.exit(1);
}
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error('Set FIREBASE_SERVICE_ACCOUNT to the service account JSON for the shared project.');
  process.exit(1);
}
if (!getApps().length) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();

const stats = { usernames: 0, usernameClashes: [], accounts: 0, friends: 0, skipped: 0 };
let batch = db.batch();
let pending = 0;
const queue = async (fn) => {
  fn(batch);
  if (write && ++pending >= 400) {
    await batch.commit();
    batch = db.batch();
    pending = 0;
  }
};

const names = await db.collection(`${game}Usernames`).get();
const taken = new Map();
for (const doc of names.docs) {
  const uid = doc.data().uid;
  const shared = await db.doc(`usernames/${doc.id}`).get();
  if (shared.exists && shared.data().uid !== uid) {
    stats.usernameClashes.push({ name: doc.id, existing: shared.data().uid, incoming: uid });
    taken.set(uid, doc.id);
    continue;
  }
  if (shared.exists) continue;
  stats.usernames++;
  await queue(b => b.set(db.doc(`usernames/${doc.id}`), { uid }));
}
const clashed = new Set(stats.usernameClashes.map(c => c.incoming));

const profiles = await db.collection(`${game}Profiles`).get();
const accounts = await db.getAll(...profiles.docs.map(doc => db.doc(`accounts/${doc.id}`)));
profiles.docs.forEach((doc, i) => {
  const data = doc.data();
  const existing = accounts[i].exists ? accounts[i].data() : {};
  const fields = {};
  for (const key of IDENTITY) {
    if (data[key] === undefined || existing[key] !== undefined) continue;
    if ((key === 'username' || key === 'usernameAt') && clashed.has(doc.id)) continue;
    fields[key] = data[key];
  }
  if (!Object.keys(fields).length) return stats.skipped++;
  stats.accounts++;
  queue(b => b.set(db.doc(`accounts/${doc.id}`), fields, { merge: true }));
});

const entries = await db.collectionGroup('entries').get();
for (const doc of entries.docs) {
  const match = doc.ref.path.match(new RegExp(`^${game}Friends/([^/]+)/entries/([^/]+)$`));
  if (!match) continue;
  const target = db.doc(`friends/${match[1]}/entries/${match[2]}`);
  if ((await target.get()).exists) continue;
  stats.friends++;
  await queue(b => b.set(target, doc.data()));
}

if (write && pending) await batch.commit();
console.log(`${write ? 'Applied' : 'Dry run'} for ${game}:`);
console.log(`  usernames moved:      ${stats.usernames}`);
console.log(`  accounts written:     ${stats.accounts} (${stats.skipped} already complete)`);
console.log(`  friend entries moved: ${stats.friends}`);
if (stats.usernameClashes.length) {
  console.log(`  USERNAME CLASHES (${stats.usernameClashes.length}), left unchanged:`);
  for (const c of stats.usernameClashes) console.log(`    "${c.name}" is already ${c.existing}; ${c.incoming} will have to pick a new one`);
}
if (!write) console.log('Run again with --write to apply.');