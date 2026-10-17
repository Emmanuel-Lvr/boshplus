/**
 * How two copies of a student's data become one. A student may use several phones, and a phone may be offline for days,
 * so two copies of the same document can both have changed. The server only refuses stale saves (see sync_put); the
 * app merges, with these rules. They are pure functions (no stores, no network) so they can be tested exhaustively.
 *
 * The rules are chosen so that a merge never loses what a student earned:
 *   - progress only grows: finished lessons, best scores and best paper results take the higher side, and XP and the
 *     per-day counts are kept per device so what two phones did apart is added up (see `mergeXp`, `mergeDay`);
 *   - collections (mistakes, chats) use a three-way merge against the last copy both sides agreed on (`base`), so a
 *     mistake fixed on one phone is not brought back by another that has not heard yet, while new items from either side
 *     are kept;
 *   - plain settings use "whoever changed it since the last sync wins", and a phone signing in to an existing account
 *     takes the account's values rather than its own defaults.
 */

import { LEGACY_XP_KEY } from '@/lib/progress';
import { mergeCelebrated } from '@/lib/goal-celebration';
import { mergeMilestoneRecords } from '@/lib/streak-milestones';

type Json = Record<string, unknown>;
type Dict<T> = Record<string, T>;

/** JSON with sorted keys, so two documents with the same content compare equal whatever order they were built in. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const o = value as Json;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export const same = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);

/**
 * Picks one of two values the same way whichever order they are given in (the one that sorts higher). Two phones that
 * merge the same pair of copies from opposite sides must end up with the same result, or they would overwrite each
 * other for ever; every tie in this file is broken with this.
 */
const tieBreak = <T>(a: T, b: T): T => (canonical(a) >= canonical(b) ? a : b);

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const obj = <T>(v: unknown): Dict<T> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Dict<T>) : {});
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/* ------------------------------------------------------------------ progress: it only grows */

export interface Ratio {
  correct: number;
  total: number;
}

/** The better of two results (higher share right; with a tie the one out of more questions). */
export function betterRatio(a: Ratio | undefined, b: Ratio | undefined): Ratio | undefined {
  if (!a) return b;
  if (!b) return a;
  const ra = a.total ? a.correct / a.total : 0;
  const rb = b.total ? b.correct / b.total : 0;
  if (ra !== rb) return ra > rb ? a : b;
  return a.total >= b.total ? a : b;
}

function mergeBest(a: unknown, b: unknown): Dict<Ratio> {
  const out: Dict<Ratio> = {};
  for (const key of new Set([...Object.keys(obj(a)), ...Object.keys(obj(b))])) {
    const best = betterRatio(obj<Ratio>(a)[key], obj<Ratio>(b)[key]);
    if (best) out[key] = { correct: num(best.correct), total: num(best.total) };
  }
  return out;
}

interface PathStats {
  answered: number;
  correct: number;
}
interface PathDay {
  questions: number;
  lessons: number;
}
interface Day extends PathDay {
  xp: number;
  paths?: Dict<PathDay>;
  /** The same counts by device; the fields above are their sum. */
  by?: Dict<Day>;
}

/** A day's counts as one flat list of counters: `xp`, `q` (questions), `l` (lessons), and `q:<path>` / `l:<path>`. */
type Flat = Dict<number>;

function flatten(d: Partial<Day> | undefined): Flat {
  const f: Flat = {};
  if (!d || typeof d !== 'object') return f;
  const add = (key: string, value: unknown) => {
    const n = num(value);
    if (n > 0) f[key] = n;
  };
  add('xp', d.xp);
  add('q', d.questions);
  add('l', d.lessons);
  for (const [path, v] of Object.entries(obj<PathDay>(d.paths))) {
    add(`q:${path}`, v?.questions);
    add(`l:${path}`, v?.lessons);
  }
  return f;
}

function unflatten(f: Flat): Day {
  const day: Day = { xp: f.xp ?? 0, questions: f.q ?? 0, lessons: f.l ?? 0 };
  const paths: Dict<PathDay> = {};
  for (const [key, value] of Object.entries(f)) {
    const m = key.match(/^([ql]):(.+)$/);
    if (!m) continue;
    (paths[m[2]] ??= { questions: 0, lessons: 0 })[m[1] === 'q' ? 'questions' : 'lessons'] = value;
  }
  if (Object.keys(paths).length) day.paths = paths;
  return day;
}

/**
 * One day from two copies. Every counter is kept per device and each device only adds to its own, so the larger entry per
 * device is the true one and the day's total is their sum: two phones used on the same day both count, and merging a copy
 * with itself changes nothing. A total with nothing behind it (an older app, or a day from before the split) is the shared
 * "legacy" share, merged by taking the larger.
 */
function mergeDay(x: Day | undefined, y: Day | undefined): Day {
  const devices: Dict<Flat> = {};
  for (const side of [x, y]) {
    for (const [device, contribution] of Object.entries(obj<Day>(side?.by))) {
      const into = (devices[device] ??= {});
      for (const [key, value] of Object.entries(flatten(contribution))) into[key] = Math.max(into[key] ?? 0, value);
    }
  }
  const floor: Flat = {};
  for (const side of [flatten(x), flatten(y)]) for (const [key, value] of Object.entries(side)) floor[key] = Math.max(floor[key] ?? 0, value);

  const total: Flat = {};
  const legacy = (devices[LEGACY_XP_KEY] ??= {});
  for (const key of new Set([...Object.keys(floor), ...Object.values(devices).flatMap((d) => Object.keys(d))])) {
    const others = Object.entries(devices).reduce((sum, [device, f]) => (device === LEGACY_XP_KEY ? sum : sum + (f[key] ?? 0)), 0);
    // The total can be ahead of what the devices account for (an older app saved it): the difference is legacy.
    const share = Math.max(legacy[key] ?? 0, (floor[key] ?? 0) - others, 0);
    if (share > 0) legacy[key] = share;
    else delete legacy[key];
    if (others + share > 0) total[key] = others + share;
  }
  const by = Object.fromEntries(Object.entries(devices).filter(([, f]) => Object.keys(f).length > 0).map(([device, f]) => [device, unflatten(f)]));
  return { ...unflatten(total), ...(Object.keys(by).length ? { by } : {}) };
}

function mergeDaily(a: unknown, b: unknown): Dict<Day> {
  const out: Dict<Day> = {};
  for (const key of new Set([...Object.keys(obj(a)), ...Object.keys(obj(b))])) out[key] = mergeDay(obj<Day>(a)[key], obj<Day>(b)[key]);
  // Same window the app keeps: the last 30 days up to the newest day either side has.
  const days = Object.keys(out).sort();
  const newest = days.at(-1);
  if (!newest) return out;
  const cutoff = new Date(new Date(`${newest}T00:00:00Z`).getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(out).filter(([k]) => k >= cutoff));
}

/**
 * XP from two copies. Each phone only ever adds to its own entry in the ledger, so the larger entry per device is the true one and
 * the total is their sum: two phones that earned XP while apart both count, and merging a copy with itself (or with a copy it
 * has already been merged into) changes nothing. A total with no ledger behind it (an older app, or XP from before the ledger)
 * is kept in the shared "legacy" entry, which is merged by taking the larger.
 */
export function mergeXp(a: Json, b: Json): { ledger: Dict<number>; total: number } {
  const ledger: Dict<number> = {};
  for (const side of [obj<unknown>(a.xpLedger), obj<unknown>(b.xpLedger)]) {
    for (const [device, value] of Object.entries(side)) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
      ledger[device] = Math.max(ledger[device] ?? 0, value);
    }
  }
  const others = Object.entries(ledger).reduce((sum, [device, xp]) => (device === LEGACY_XP_KEY ? sum : sum + xp), 0);
  // The total can be ahead of the ledger (an older app saved it): the difference is legacy XP.
  const legacy = Math.max(ledger[LEGACY_XP_KEY] ?? 0, Math.max(num(a.totalXp), num(b.totalXp)) - others, 0);
  if (legacy > 0) ledger[LEGACY_XP_KEY] = legacy;
  return { ledger, total: others + legacy };
}

/** Progress documents: XP, streaks, finished lessons, scores and best paper results. Never lowers anything. */
export function mergeProgress(a: Json, b: Json): Json {
  const aActive = typeof a.lastActive === 'string' ? a.lastActive : null;
  const bActive = typeof b.lastActive === 'string' ? b.lastActive : null;
  // The streak belongs to whichever side was active more recently; on the same day, the longer one.
  const lastActive = aActive && bActive ? (aActive >= bActive ? aActive : bActive) : (aActive ?? bActive);
  const streak = aActive === bActive ? Math.max(num(a.streak), num(b.streak)) : (aActive ?? '') > (bActive ?? '') ? num(a.streak) : num(b.streak);

  const pathStats: Dict<PathStats> = {};
  for (const path of new Set([...Object.keys(obj(a.pathStats)), ...Object.keys(obj(b.pathStats))])) {
    const x = obj<PathStats>(a.pathStats)[path];
    const y = obj<PathStats>(b.pathStats)[path];
    // The side that has seen more questions, whole, so "correct" never exceeds "answered" (on a tie, the one with more right).
    const key = (v?: PathStats) => [num(v?.answered), num(v?.correct)];
    const [xa, xc] = key(x);
    const [ya, yc] = key(y);
    const pick = xa !== ya ? (xa > ya ? x : y) : xc >= yc ? x : y;
    pathStats[path] = { answered: num(pick?.answered), correct: num(pick?.correct) };
  }

  // Sorted, so the same two lists give the same result whichever side is "a".
  const lessonsDone = [...new Set([...list<string>(a.lessonsDone), ...list<string>(b.lessonsDone)].filter((id) => typeof id === 'string'))].sort();

  const xp = mergeXp(a, b);
  return {
    totalXp: xp.total,
    xpLedger: xp.ledger,
    streak,
    longestStreak: Math.max(num(a.longestStreak), num(b.longestStreak)),
    lastActive,
    // Streak freezes only ever grow: the most earned on either phone, and every day either one covered.
    freezesEarned: Math.max(num(a.freezesEarned), num(b.freezesEarned)),
    frozenDays: [...new Set([...list<string>(a.frozenDays), ...list<string>(b.frozenDays)].filter((d) => typeof d === 'string'))].sort().slice(-400),
    // Which streak milestones have been celebrated, so a second phone does not celebrate the same one again.
    streakMilestone: mergeMilestoneRecords(a.streakMilestone, b.streakMilestone),
    pathStats,
    lessonsDone,
    scores: mergeBest(a.scores, b.scores),
    daily: mergeDaily(a.daily, b.daily),
    papersBest: mergeBest(a.papersBest, b.papersBest),
  };
}

/* ------------------------------------------------------------------ the review schedule */

/** What the review schedule remembers about one card (the same shape the revision store keeps). */
export interface CardStateLike {
  due: string;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  born: string;
  last: string;
}

/** Most cards kept in the account, so the document stays well inside the server's size limit. The least recently reviewed go first. */
export const MAX_REVISION_CARDS = 1800;

/**
 * One card seen on two phones: the copy that was reviewed more recently knows more (it was answered with what the other phone had
 * answered before). On the same day, the one with more answers in a row. Lapses only ever count up, and the card was "born" on the
 * earlier day.
 */
export function mergeCardState(a: CardStateLike, b: CardStateLike): CardStateLike {
  const winner = a.last !== b.last ? (a.last > b.last ? a : b) : a.reps !== b.reps ? (a.reps > b.reps ? a : b) : tieBreak(a, b);
  return { ...winner, born: a.born <= b.born ? a.born : b.born, lapses: Math.max(num(a.lapses), num(b.lapses)) };
}

/** Review schedules: a card on either phone is kept, and a card on both takes the more recently reviewed copy. Never loses a review. */
export function mergeRevision(a: Json, b: Json): Json {
  const left = obj<CardStateLike>(a.cards);
  const right = obj<CardStateLike>(b.cards);
  const merged: Dict<CardStateLike> = {};
  for (const id of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const x = left[id];
    const y = right[id];
    merged[id] = x && y ? mergeCardState(x, y) : (x ?? y);
  }
  const ids = Object.keys(merged);
  if (ids.length <= MAX_REVISION_CARDS) return { cards: merged };
  // Over the limit: keep the most recently reviewed (ties by id, so both phones keep the same ones).
  const keep = ids.sort((p, q) => (merged[q].last > merged[p].last ? 1 : merged[q].last < merged[p].last ? -1 : p < q ? -1 : 1)).slice(0, MAX_REVISION_CARDS);
  return { cards: Object.fromEntries(keep.map((id) => [id, merged[id]])) };
}

/* ------------------------------------------------------------------ the study log */

/** Days of study time kept in the account (the same limit as on the phone). */
export const MAX_STUDY_DAYS = 400;

/** The later of two `[value, at]` pairs; on the same instant the one that sorts higher, so both phones pick alike. */
const later = <T extends { at: number }>(a: T, b: T): T => (a.at !== b.at ? (a.at > b.at ? a : b) : tieBreak(a, b));

/**
 * Study time is kept per phone and day as `[seconds, savedAt]`, so two phones that studied on the same day add up. Between two
 * copies of the SAME phone's entry the later save wins (that is what lets a cleared day stay cleared); notes and the weekly goal
 * are whole values where the later change wins. Nothing here ever invents or loses a phone's time.
 */
export function mergeStudyLog(a: Json, b: Json): Json {
  const left = obj<Json>(a.days);
  const right = obj<Json>(b.days);
  const days: Dict<Json> = {};
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const x = left[key];
    const y = right[key];
    if (!x || !y) {
      days[key] = (x ?? y) as Json;
      continue;
    }
    const byX = obj<[number, number]>(x.by);
    const byY = obj<[number, number]>(y.by);
    const by: Dict<[number, number]> = {};
    for (const id of new Set([...Object.keys(byX), ...Object.keys(byY)])) {
      const p = byX[id];
      const q = byY[id];
      by[id] = p && q ? (p[1] !== q[1] ? (p[1] > q[1] ? p : q) : tieBreak(p, q)) : (p ?? q);
    }
    const noteX = { note: typeof x.note === 'string' ? x.note : undefined, at: num(x.noteAt) };
    const noteY = { note: typeof y.note === 'string' ? y.note : undefined, at: num(y.noteAt) };
    const note = noteX.note === undefined ? noteY : noteY.note === undefined ? noteX : later(noteX, noteY);
    days[key] = { by, ...(note.note === undefined ? {} : { note: note.note, noteAt: note.at }) };
  }
  const keys = Object.keys(days).sort();
  const kept = keys.length <= MAX_STUDY_DAYS ? days : Object.fromEntries(keys.slice(-MAX_STUDY_DAYS).map((k) => [k, days[k]]));
  const goalA = { goal: num(a.weeklyGoal), at: num(a.goalAt) };
  const goalB = { goal: num(b.weeklyGoal), at: num(b.goalAt) };
  // A copy that never set a goal (at 0) only gives way; two copies that did take the later one.
  const goal = goalA.at === 0 && goalB.at === 0 ? tieBreak(goalA, goalB) : later(goalA, goalB);
  return { days: kept, weeklyGoal: goal.goal, goalAt: goal.at, celebrated: mergeCelebrated(a.celebrated, b.celebrated) };
}

/* ------------------------------------------------------------------ plain values: whoever changed it wins */

/**
 * Field by field. With no `base` (this phone has never synced this account) the account's values win and the phone only
 * adds fields the account does not have. Afterwards, a field this phone changed since the last sync keeps this phone's
 * value, and any other field takes the account's.
 */
export function mergeFields(base: Json | undefined, local: Json, remote: Json | undefined): Json {
  if (!remote) return local;
  const out: Json = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    if (!base) out[key] = key in remote ? remote[key] : local[key];
    else out[key] = !same(local[key], base[key]) ? local[key] : key in remote ? remote[key] : local[key];
  }
  return out;
}

/* ------------------------------------------------------------------ collections: three-way */

/**
 * Merges two keyed collections against the copy they last agreed on.
 *  - on both sides: `mergeItem` combines them;
 *  - new on one side: kept;
 *  - removed on one side: removed, unless the other side changed it meanwhile (an edit beats a delete);
 *  - with no `base`, nothing counts as removed: everything from both sides is kept.
 */
export function mergeCollection<T>(base: Dict<T> | undefined, local: Dict<T>, remote: Dict<T>, mergeItem: (a: T, b: T) => T): Dict<T> {
  const out: Dict<T> = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[key];
    const r = remote[key];
    const b = base?.[key];
    if (l !== undefined && r !== undefined) out[key] = mergeItem(l, r);
    else if (l !== undefined) {
      // Gone from the account: removed there, unless this phone has changed it since.
      if (b !== undefined && same(l, b)) continue;
      out[key] = l;
    } else if (r !== undefined) {
      // Gone from this phone: removed here, unless the account has changed it since.
      if (b !== undefined && same(r, b)) continue;
      out[key] = r;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ mistakes */

export interface MistakeLike {
  key: string;
  paperId: string;
  questionId: string;
  lastPicked: number;
  wrongCount: number;
  addedAt: number;
  /** The question itself, for AI-written ones. Whichever side has it keeps it. */
  question?: unknown;
  subjectId?: string;
  label?: string;
}

export function mergeMistake(a: MistakeLike, b: MistakeLike): MistakeLike {
  // The side that has seen it go wrong more often knows the latest wrong answer.
  const latest = a.wrongCount !== b.wrongCount ? (a.wrongCount > b.wrongCount ? a : b) : tieBreak(a, b);
  // A copy made before questions were saved whole must not erase the saved question from a newer one. When the winning copy
  // has none, only the other side can.
  const saved = latest.question !== undefined ? latest : [a, b].find((m) => m.question !== undefined);
  return { ...latest, ...(saved ? { question: saved.question, subjectId: saved.subjectId, label: saved.label } : {}), wrongCount: Math.max(a.wrongCount, b.wrongCount), addedAt: Math.min(a.addedAt, b.addedAt) };
}

export function mergeMistakes(base: Json | undefined, local: Json, remote: Json | undefined): Json {
  const items = mergeCollection<MistakeLike>(base ? obj<MistakeLike>(base.items) : undefined, obj<MistakeLike>(local.items), obj<MistakeLike>(remote?.items), mergeMistake);
  return { items };
}

/* ------------------------------------------------------------------ chats */

export interface MessageLike {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: number;
  error?: boolean;
  rating?: 'up' | 'down';
  followUps?: string[];
}

export interface ChatLike {
  id: string;
  path: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: MessageLike[];
}

const KEEP_MESSAGES = 40;

export function mergeChat(a: ChatLike, b: ChatLike): ChatLike {
  const byId = new Map<string, MessageLike>();
  for (const m of [...list<MessageLike>(a.messages), ...list<MessageLike>(b.messages)]) {
    const had = byId.get(m.id);
    if (!had) {
      byId.set(m.id, m);
      continue;
    }
    // The same message on both sides: keep one copy, and keep a rating either side gave it.
    const rating = [had.rating, m.rating].filter(Boolean).sort().at(-1);
    byId.set(m.id, { ...tieBreak(had, m), ...(rating ? { rating } : {}) });
  }
  const messages = [...byId.values()].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1)).slice(-KEEP_MESSAGES);
  const newer = a.updatedAt !== b.updatedAt ? (a.updatedAt > b.updatedAt ? a : b) : tieBreak(a, b);
  const other = newer === a ? b : a;
  return { ...newer, title: newer.title || other.title, createdAt: Math.min(a.createdAt, b.createdAt), updatedAt: Math.max(a.updatedAt, b.updatedAt), messages };
}

export function mergeChats(base: Json | undefined, local: Json, remote: Json | undefined): Json {
  const chats = mergeCollection<ChatLike>(base ? obj<ChatLike>(base.chats) : undefined, obj<ChatLike>(local.chats), obj<ChatLike>(remote?.chats), mergeChat);
  return { chats };
}
