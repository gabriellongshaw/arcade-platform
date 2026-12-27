export const SEMVER = /^v(\d+)\.(\d+)\.(\d+)$/;
export const SUBJECT = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/;

const MAINTENANCE = ['refactor', 'style', 'chore', 'docs', 'build', 'ci', 'test', 'revert'];
const TITLE_MAX = 120;
const PHRASE_MAX = 60;

export function parseCommit(sha, subject, body = '') {
  const match = SUBJECT.exec(subject);
  return {
    sha,
    subject,
    type: match ? match[1] : 'other',
    scope: match && match[2] ? match[2] : '',
    text: match ? match[4] : subject,
    notes: [...body.matchAll(/^Player:\s*(.+)$/gim)].map(m => m[1].trim()),
    breaking: !!(match && match[3]) || /^BREAKING[ -]CHANGE:/m.test(body),
    force: forcedBump(`${subject}\n${body}`)
  };
}

const RANK = { patch: 1, minor: 2, major: 3 };

export function forcedBump(message) {
  const marks = [...message.matchAll(/\[(major|minor|patch)\]/gi)].map(m => m[1].toLowerCase());
  return marks.sort((a, b) => RANK[b] - RANK[a])[0] || null;
}

export function bumpFor(list, override = null) {
  if (RANK[override]) return override;
  let bump = null;
  if (list.some(c => c.breaking)) bump = 'major';
  else if (list.some(c => c.type === 'feat')) bump = 'minor';
  else if (list.some(c => c.type === 'fix' || c.type === 'perf')) bump = 'patch';
  for (const c of list) if (c.force && (!bump || RANK[c.force] > RANK[bump])) bump = c.force;
  return bump;
}

export function newest(tags) {
  const key = tag => SEMVER.exec(tag).slice(1).map(Number);
  return tags.slice().sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  }).pop() || null;
}

export function nextVersion(last, bump) {
  const [major, minor, patch] = last ? SEMVER.exec(last).slice(1).map(Number) : [0, 0, 0];
  if (bump === 'major') return `v${major + 1}.0.0`;
  if (bump === 'minor') return `v${major}.${minor + 1}.0`;
  return `v${major}.${minor}.${patch + 1}`;
}

const dayOf = time => new Date(time).toISOString().slice(0, 10);

export function planHistory(entries, { group = 'day' } = {}) {
  const usable = entries.filter(e => !/\[skip release\]/i.test(`${e.subject}\n${e.body}`));
  const steps = [];
  let version = null;
  let pending = [];
  usable.forEach((entry, i) => {
    pending.push(entry);
    const next = usable[i + 1];
    if (next && group === 'day' && dayOf(next.time) === dayOf(entry.time)) return;
    let bump = bumpFor(pending.map(e => parseCommit(e.sha, e.subject, e.body)));
    if (!bump) return;
    if (bump === 'major' && (!version || SEMVER.exec(version)[1] === '0')) bump = 'minor';
    version = nextVersion(version, bump);
    steps.push({ version, bump, sha: entry.sha, time: entry.time, subject: entry.subject, count: pending.length });
    pending = [];
  });
  return steps;
}

export const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

export function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`;
}

const label = c => c.scope || (MAINTENANCE.includes(c.type) ? c.type : '');

const line = (c, hash = true) => {
  const tag = label(c);
  return `- ${tag ? `**${tag}:** ` : ''}${c.text}${hash ? ` (${c.sha.slice(0, 7)})` : ''}`;
};

export function notesFor(list, from, to, date, repo) {
  const groups = [
    ['Breaking changes', list.filter(c => c.breaking)],
    ['Features', list.filter(c => c.type === 'feat' && !c.breaking)],
    ['Fixes', list.filter(c => (c.type === 'fix' || c.type === 'perf') && !c.breaking)],
    ['Maintenance', list.filter(c => MAINTENANCE.includes(c.type) && !c.breaking)]
  ];
  const parts = [`**Released:** ${date}`];
  groups.filter(([, items]) => items.length).forEach(([name, items]) => parts.push(`## ${name}\n\n${items.map(c => line(c)).join('\n')}`));
  if (from && repo) parts.push(`**Full changelog:** https://github.com/${repo}/compare/${from}...${to}`);
  return parts.join('\n\n');
}

const tidy = text =>
  text
    .replace(/\s*\(#\d+\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s.;:,]+$/, '')
    .trim();

const ADD_VERB = /^(?:add|adds|added|adding|introduce|introduces|implement|implements|create|creates|build|builds|support|supports|include|includes)\s+/i;

function unique(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = item.toLowerCase();
    if (!item || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function lead(list) {
  const feats = list.filter(c => c.type === 'feat' || c.breaking);
  const fixes = list.filter(c => !feats.includes(c) && (c.type === 'fix' || c.type === 'perf'));
  const texts = unique([...feats, ...fixes].map(c => tidy(c.text).replace(ADD_VERB, '')));
  if (!texts.length) return '';
  const more = texts.length - 1;
  return `${capital(clip(texts[0], PHRASE_MAX + 20))}${more ? ` (+${more} more)` : ''}`;
}

export function headline(version, list, fallback, product = 'Release') {
  const prefix = `${product} ${version.slice(1)}`;
  if (fallback) return clip(`${prefix}: ${capital(fallback)}`, TITLE_MAX);
  const main = lead(list);
  if (main) return clip(`${prefix}: ${main}`, TITLE_MAX);
  const other = list.find(c => c.type !== 'other') || list[0];
  return other ? clip(`${prefix}: ${capital(tidy(other.text))}`, TITLE_MAX) : prefix;
}

const INTERNAL_SCOPES = ['release', 'pwa', 'test', 'tests', 'ci', 'build', 'deps', 'workflow', 'docs'];
const BULLET = '\u2022 ';
const NOTE_MAX = 6;

const visible = c => !INTERNAL_SCOPES.includes(c.scope);

function seen(lines) {
  const keys = new Set();
  return lines.filter(line => {
    const key = line.toLowerCase();
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

export function playerNotes(list, written = null) {
  const hand = written && written.notes && written.notes.length ? written.notes : null;
  const trailers = list.flatMap(c => c.notes || []);
  const generated = list
    .filter(c => (c.type === 'feat' || c.type === 'fix' || c.type === 'perf') && visible(c))
    .map(c => `${c.type === 'feat' ? 'New' : 'Fixed'}: ${capital(tidy(c.text))}`);
  const lines = seen(hand || (trailers.length ? trailers : generated)).slice(0, NOTE_MAX);
  return lines.map(line => `${BULLET}${line}`).join('\n').slice(0, 1500);
}

export function playerTitle(version, list, written = null, curated = '', product = 'Release') {
  const prefix = `${product} ${version.slice(1)}`;
  const chosen = (written && written.title) || curated;
  if (chosen) return clip(`${prefix}: ${capital(chosen)}`, TITLE_MAX);
  return clip(`${prefix}: ${lead(list.filter(visible)) || 'Small improvements'}`, TITLE_MAX);
}