import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { SEMVER, parseCommit, bumpFor, newest, nextVersion, headline, playerNotes, playerTitle, planHistory, notesFor as buildNotes } from './release-lib.mjs';

async function loadRelease(root) {
  const file = `${root}/release.json`;
  if (existsSync(file)) {
    const site = JSON.parse(readFileSync(file, 'utf8'));
    return { id: site.id, name: site.name, apiUrl: null, release: { repo: site.repo, tagPrefix: site.tagPrefix || 'v' }, versionFile: site.versionFile === undefined ? null : site.versionFile };
  }
  const { loadConfig } = await import('./lib.mjs');
  return { ...(await loadConfig(root)), versionFile: 'version.json' };
}

const GAME = await loadRelease(process.cwd());
const NS = GAME.release.tagPrefix.replace(/v$/, '');
const SCOPE = [];
const real = tag => (SEMVER.test(tag) ? NS + tag : tag);
const bare = tag => (tag.startsWith(NS) ? tag.slice(NS.length) : tag);
const mine = tag => tag.startsWith(NS) && SEMVER.test(bare(tag));
const GAME_DIR = `${process.cwd()}/`;

const repo = process.env.GITHUB_REPOSITORY || GAME.release.repo;
const token = process.env.GITHUB_TOKEN;
const apiUrl = process.env.GAME_API_URL || GAME.apiUrl;
const secret = process.env[`${GAME.id.toUpperCase()}_RELEASE_SECRET`] || process.env.RELEASE_SECRET || '';
const dry = process.argv.includes('--dry');
const backfill = process.argv.includes('--backfill');
const historyMode = process.argv.includes('--tag-history');
const groupArg = process.argv.find(arg => arg.startsWith('--group='));
const group = groupArg ? groupArg.slice(8).trim().toLowerCase() : 'day';
if (!['day', 'commit'].includes(group)) {
  console.error(`--group must be day or commit, not "${group}"`);
  process.exit(1);
}
const announceMode = process.argv.includes('--announce');
const refresh = process.argv.includes('--refresh');
const bumpArg = process.argv.find(arg => arg.startsWith('--bump='));
const bumpOverride = bumpArg ? bumpArg.slice(7).trim().toLowerCase() : '';
if (bumpOverride && !['auto', 'major', 'minor', 'patch'].includes(bumpOverride)) {
  console.error(`--bump must be auto, major, minor or patch, not "${bumpOverride}"`);
  process.exit(1);
}
const countArg = process.argv.find(arg => arg.startsWith('--count='));
const countValue = countArg ? countArg.slice(8).trim().toLowerCase() : 'all';
const count = countValue === 'all' || countValue === '' ? Infinity : Math.max(1, Number(countValue) || 1);

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();

const optional = name => (existsSync(`${GAME_DIR}${name}`) ? JSON.parse(readFileSync(`${GAME_DIR}${name}`, 'utf8')) : {});
const titles = optional('release-titles.json');
const written = optional('player-notes.json');
const announcementFor = (tag, commits) => ({
  title: playerTitle(tag, commits, written[tag], titles[tag], GAME.name),
  body: playerNotes(commits, written[tag])
});

const isAncestor = (tag, ref) => {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', real(tag), real(ref)], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

const commitTime = ref => Number(git('log', '-1', '--format=%ct', real(ref))) * 1000;

const dateOf = ref => new Date(commitTime(ref)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const tags = () => git('tag', '--list', `${NS}v*`, '--sort=v:refname').split('\n').filter(mine).map(bare);

function commitsBetween(from, to) {
  const range = from ? `${real(from)}..${real(to)}` : real(to);
  const raw = git('log', '--no-merges', '--format=%H%x1f%s%x1f%b%x1e', range, ...SCOPE);
  return raw
    .split('\x1e')
    .map(entry => entry.trim())
    .filter(Boolean)
    .map(entry => {
      const [sha, subject, body = ''] = entry.split('\x1f');
      return parseCommit(sha, subject, body);
    });
}

const notesFor = (list, from, to, date) => buildNotes(list, from && real(from), real(to), date, repo);

async function github(path, options = {}) {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {})
    }
  });
  return res;
}

async function createRelease(payload) {
  const res = await github('/releases', { method: 'POST', body: JSON.stringify(payload) });
  if (!res.ok) throw new Error(`release ${payload.tag_name} failed: ${res.status} ${await res.text()}`);
}

async function announce(version, title, body, at, update) {
  if (!apiUrl || !secret) {
    console.log('announcement skipped: RELEASE_SECRET (or <GAME>_RELEASE_SECRET) not set');
    return;
  }
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'publishRelease', version: version.slice(1), title, body, ...(at ? { at } : {}), ...(update ? { update: true } : {}) })
  });
  console.log(`announcement ${version}: ${res.status}`);
  if (!res.ok) throw new Error(`announcement failed: ${res.status} ${await res.text()}`);
}

const writeVersion = version => {
  if (GAME.versionFile) writeFileSync(`${GAME_DIR}${GAME.versionFile}`, JSON.stringify({ version: version.slice(1) }, null, 2));
};

function baseTag(head, reachable) {
  try {
    const near = bare(execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', `${NS}v[0-9]*`, head], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    if (SEMVER.test(near)) {
      const same = git('tag', '--points-at', real(near) + '^{commit}').split('\n').filter(mine).map(bare);
      return newest(same.length ? same : [near]);
    }
  } catch {}
  return newest(reachable);
}

async function releaseNext() {
  const head = git('rev-parse', 'HEAD');
  if (/\[skip release\]/i.test(git('log', '-1', '--format=%B', head))) {
    console.log('skipped by commit message');
    return;
  }
  if (git('tag', '--points-at', head).split('\n').some(mine)) {
    console.log('HEAD is already tagged');
    return;
  }
  const all = tags();
  const reachable = all.filter(tag => isAncestor(tag, head));
  const last = baseTag(head, reachable);
  const stale = all.filter(tag => !reachable.includes(tag) && all.indexOf(tag) > (last ? all.indexOf(last) : -1));
  const commits = commitsBetween(last, head);
  const bump = bumpFor(commits, bumpOverride === 'auto' ? null : bumpOverride);
  if (!bump) {
    console.log(`no release-worthy commits since ${last || 'the start'}`);
    return;
  }
  const version = nextVersion(last, bump);
  const replaced = stale.includes(version);
  if (!replaced && all.includes(version)) {
    console.error(`${version} already exists on another commit that is part of this branch. Delete that tag, or release with a different bump.`);
    process.exit(1);
  }
  const title = headline(version, commits, undefined, GAME.name);
  const notes = notesFor(commits, last, version, dateOf(head));
  console.log(`${last || 'none'} -> ${version} (${bump})${replaced ? ' replacing the earlier tag of the same name' : ''}`);
  const others = stale.filter(tag => tag !== version);
  if (others.length) console.log(`tags not on this branch left alone: ${others.join(', ')}`);
  console.log(notes);
  if (dry) return;
  if (replaced) {
    const moved = await github(`/git/refs/tags/${real(version)}`, { method: 'PATCH', body: JSON.stringify({ sha: head, force: true }) });
    if (!moved.ok) throw new Error(`moving ${version} failed: ${moved.status} ${await moved.text()}`);
    const existing = await github(`/releases/tags/${real(version)}`);
    if (existing.ok) {
      const { id } = await existing.json();
      const patched = await github(`/releases/${id}`, { method: 'PATCH', body: JSON.stringify({ name: title, body: notes }) });
      if (!patched.ok) throw new Error(`updating release ${version} failed: ${patched.status} ${await patched.text()}`);
    } else {
      await createRelease({ tag_name: real(version), name: title, body: notes, draft: false, prerelease: false });
    }
    console.log(`updated ${version}`);
    writeVersion(version);
  } else {
    await createRelease({ tag_name: real(version), target_commitish: head, name: title, body: notes, draft: false, prerelease: false });
    console.log(`released ${version}`);
    writeVersion(version);
  }
  const note = announcementFor(version, commits);
  await announce(version, note.title, note.body, commitTime(head), replaced);
}

function orderedTimes(list) {
  let last = 0;
  return new Map(list.map(tag => {
    last = Math.max(commitTime(tag), last + 1000);
    return [tag, last];
  }));
}

async function announceRecent() {
  const list = tags();
  const times = orderedTimes(list);
  for (const tag of Number.isFinite(count) ? list.slice(-count) : list) {
    const index = list.indexOf(tag);
    const prev = index ? list[index - 1] : null;
    const commits = commitsBetween(prev, tag);
    const { title, body } = announcementFor(tag, commits);
    const at = times.get(tag);
    console.log(`announce ${tag}: ${title}\n${body}`);
    if (dry) continue;
    await announce(tag, title, body, at, refresh);
  }
}

async function backfillAll() {
  const list = tags();
  for (let i = 0; i < list.length; i++) {
    const tag = list[i];
    const existing = dry ? { ok: false } : await github(`/releases/tags/${real(tag)}`);
    if (existing.ok && !refresh) {
      console.log(`skip ${tag}: release exists`);
      continue;
    }
    const prev = i ? list[i - 1] : null;
    const commits = commitsBetween(prev, tag);
    const notes = notesFor(commits, prev, tag, dateOf(tag));
    const name = titles[tag] ? `${GAME.name} ${tag.slice(1)}: ${titles[tag]}` : headline(tag, commits, undefined, GAME.name);
    console.log(`release ${tag}: ${name}`);
    if (dry) continue;
    if (existing.ok) {
      const { id } = await existing.json();
      const patched = await github(`/releases/${id}`, { method: 'PATCH', body: JSON.stringify({ name, body: notes }) });
      if (!patched.ok) throw new Error(`updating release ${tag} failed: ${patched.status} ${await patched.text()}`);
      continue;
    }
    await createRelease({ tag_name: real(tag), name, body: notes, draft: false, prerelease: false, make_latest: i === list.length - 1 ? 'true' : 'false' });
  }
}

async function tagHistory() {
  const existing = tags();
  const firstTagged = existing.length ? existing[0] : null;
  const end = firstTagged ? real(firstTagged) : 'HEAD';
  const raw = git('log', '--first-parent', '--reverse', '--format=%H%x1f%ct%x1f%s%x1f%b%x1e', end);
  const entries = raw
    .split('\x1e')
    .map(entry => entry.trim())
    .filter(Boolean)
    .map(entry => {
      const [sha, time, subject, body = ''] = entry.split('\x1f');
      return { sha, time: Number(time) * 1000, subject, body };
    });
  if (firstTagged) entries.pop();
  const steps = planHistory(entries, { group });
  if (!steps.length) {
    console.log('nothing to tag: no release-worthy commits before the first existing tag');
    return;
  }
  const taken = new Set(existing);
  if (firstTagged) {
    const key = tag => SEMVER.exec(tag).slice(1).map(Number);
    const [a, b] = [key(steps[steps.length - 1].version), key(firstTagged)];
    if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] >= b[2])))) {
      throw new Error(`The plan reaches ${steps[steps.length - 1].version}, which is not below the first existing tag ${firstTagged}. Delete the old tags or tag history with --group=day on a clean slate.`);
    }
  }
  for (const step of steps) {
    if (taken.has(step.version)) throw new Error(`${step.version} already exists; the plan clashes with an existing tag`);
    console.log(`${step.version} (${step.bump}) at ${step.sha.slice(0, 7)} on ${new Date(step.time).toISOString().slice(0, 10)}: ${step.subject}`);
  }
  if (dry) {
    console.log(`${steps.length} tag(s) would be created, then run backfill to create their releases`);
    return;
  }
  for (const step of steps) {
    const res = await github('/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/tags/${real(step.version)}`, sha: step.sha }) });
    if (!res.ok) throw new Error(`tag ${step.version} failed: ${res.status} ${await res.text()}`);
    console.log(`tagged ${step.version}`);
  }
  console.log('now run the backfill mode to create a release for each tag');
}

if (!token && !dry) {
  console.error('GITHUB_TOKEN is required');
  process.exit(1);
}

(historyMode ? tagHistory() : announceMode ? announceRecent() : backfill ? backfillAll() : releaseNext()).catch(e => {
  console.error(e.message);
  process.exit(1);
});