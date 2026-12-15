import { CAP, DAILY_COUNT, DAILY_POOL, DAILY_REWARDS, MAX_STATS, SUM_STATS, WEEKLY_COUNT, WEEKLY_POOL, runStats } from '../game/quests.js';

const pad = n => String(n).padStart(2, '0');
export const whole = v => (Number.isFinite(v) && v > 0 ? Math.min(CAP, Math.floor(v)) : 0);

const asDate = now => (now instanceof Date ? now : new Date(now));

export function dayKey(when = new Date()) {
  const now = asDate(when);
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
}

export function weekKey(when = new Date()) {
  const now = asDate(when);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return `${year}-W${pad(week)}`;
}

export function msUntilReset(scope, when = new Date()) {
  const now = asDate(when);
  const days = scope === 'd' ? 1 : 7 - ((now.getUTCDay() + 6) % 7);
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days);
  return Math.max(0, next - now.getTime());
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function dailyQuests(day) {
  const rand = rng(hash('d:' + day));
  return shuffled(DAILY_POOL, rand)
    .slice(0, DAILY_COUNT)
    .map((q, i) => ({
      id: `d:${q.key}:${i}`,
      scope: 'd',
      stat: q.stat,
      target: q.tiers[i],
      reward: DAILY_REWARDS[i],
      title: q.text(q.tiers[i])
    }));
}

export function weeklyQuests(week) {
  const rand = rng(hash('w:' + week));
  return shuffled(WEEKLY_POOL, rand)
    .slice(0, WEEKLY_COUNT)
    .map(q => ({
      id: `w:${q.key}`,
      scope: 'w',
      stat: q.stat,
      target: q.target,
      reward: q.reward,
      title: q.text(q.target)
    }));
}

const emptyStats = () => Object.fromEntries([...SUM_STATS, ...MAX_STATS].map(k => [k, 0]));

export function freshQuests(now = new Date()) {
  return { day: dayKey(now), d: emptyStats(), dc: [], week: weekKey(now), w: emptyStats(), wc: [] };
}

function cleanStats(raw) {
  const out = emptyStats();
  if (raw && typeof raw === 'object') for (const k of Object.keys(out)) out[k] = whole(raw[k]);
  return out;
}

function cleanIds(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(id => typeof id === 'string' && /^[dw]:[A-Za-z]{1,12}(:\d)?$/.test(id)))].slice(0, 12);
}

export function rollQuests(q, now = new Date()) {
  const day = dayKey(now);
  const week = weekKey(now);
  if (q.day === day && q.week === week) return q;
  return {
    day,
    d: q.day === day ? q.d : emptyStats(),
    dc: q.day === day ? q.dc : [],
    week,
    w: q.week === week ? q.w : emptyStats(),
    wc: q.week === week ? q.wc : []
  };
}

export function cleanQuests(raw, now = new Date()) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const q = {
    day: typeof data.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.day) ? data.day : '',
    d: cleanStats(data.d),
    dc: cleanIds(data.dc),
    week: typeof data.week === 'string' && /^\d{4}-W\d{2}$/.test(data.week) ? data.week : '',
    w: cleanStats(data.w),
    wc: cleanIds(data.wc)
  };
  return rollQuests(q, now);
}

export function applyRun(quests, run, now = new Date()) {
  const q = rollQuests(quests, now);
  const { sum, max } = runStats(run);
  const take = stats => {
    const s = { ...stats };
    for (const k of SUM_STATS) s[k] = whole(s[k] + whole(sum[k]));
    for (const k of MAX_STATS) s[k] = Math.max(s[k], whole(max[k]));
    return s;
  };
  return { ...q, d: take(q.d), w: take(q.w) };
}

function combineStats(a, b, sum) {
  const out = emptyStats();
  for (const k of SUM_STATS) out[k] = sum ? whole(a[k] + b[k]) : Math.max(a[k], b[k]);
  for (const k of MAX_STATS) out[k] = Math.max(a[k], b[k]);
  return out;
}

const union = (a, b) => [...new Set([...a, ...b])];

export function mergeQuests(a, b, now = new Date()) {
  const x = rollQuests(a, now);
  const y = rollQuests(b, now);
  return {
    day: x.day,
    d: combineStats(x.d, y.d, true),
    dc: union(x.dc, y.dc),
    week: x.week,
    w: combineStats(x.w, y.w, true),
    wc: union(x.wc, y.wc)
  };
}

export function reconcileQuests(a, b, now = new Date()) {
  const x = rollQuests(a, now);
  const y = rollQuests(b, now);
  return {
    day: x.day,
    d: combineStats(x.d, y.d, false),
    dc: union(x.dc, y.dc),
    week: x.week,
    w: combineStats(x.w, y.w, false),
    wc: union(x.wc, y.wc)
  };
}

export function allQuests(q) {
  return [...dailyQuests(q.day), ...weeklyQuests(q.week)];
}

export function progressOf(q, quest) {
  return (quest.scope === 'd' ? q.d : q.w)[quest.stat] || 0;
}

export function isClaimed(q, quest) {
  return (quest.scope === 'd' ? q.dc : q.wc).includes(quest.id);
}

export function isReady(q, quest) {
  return !isClaimed(q, quest) && progressOf(q, quest) >= quest.target;
}

export function markClaimed(q, quest) {
  return quest.scope === 'd' ? { ...q, dc: union(q.dc, [quest.id]) } : { ...q, wc: union(q.wc, [quest.id]) };
}

export function readyCount(q) {
  return allQuests(q).filter(quest => isReady(q, quest)).length;
}