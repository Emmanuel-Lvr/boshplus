/**
 * How two copies of a student's data become one. A student may use several phones, and a phone may be offline for days,
 * so two copies of the same document can both have changed. The server only refuses stale saves (see sync_put); the
 * app merges, with these rules. They are pure functions (no stores, no network) so they can be tested exhaustively.
 *
 * The rules are chosen so that a merge never loses what a student earned:
 *   - progress only grows: XP, finished lessons, best scores and best paper results take the higher side;
 *   - collections (mistakes, chats) use a three-way merge against the last copy both sides agreed on (`base`), so a
 *     mistake fixed on one phone is not brought back by another that has not heard yet, while new items from either side
 *     are kept;
 *   - plain settings use "whoever changed it since the last sync wins", and a phone signing in to an existing account
 *     takes the account's values rather than its own defaults.
 */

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
}

const maxDay = (a: Partial<PathDay> | undefined, b: Partial<PathDay> | undefined): PathDay => ({ questions: Math.max(num(a?.questions), num(b?.questions)), lessons: Math.max(num(a?.lessons), num(b?.lessons)) });

function mergeDaily(a: unknown, b: unknown): Dict<Day> {
  const out: Dict<Day> = {};
  for (const key of new Set([...Object.keys(obj(a)), ...Object.keys(obj(b))])) {
    const x = obj<Day>(a)[key];
    const y = obj<Day>(b)[key];
    const day: Day = { xp: Math.max(num(x?.xp), num(y?.xp)), ...maxDay(x, y) };
    const paths = new Set([...Object.keys(obj(x?.paths)), ...Object.keys(obj(y?.paths))]);
    if (paths.size) day.paths = Object.fromEntries([...paths].map((p) => [p, maxDay(obj<PathDay>(x?.paths)[p], obj<PathDay>(y?.paths)[p])]));
    out[key] = day;
  }
  // Same window the app keeps: the last 30 days up to the newest day either side has.
  const days = Object.keys(out).sort();
  const newest = days.at(-1);
  if (!newest) return out;
  const cutoff = new Date(new Date(`${newest}T00:00:00Z`).getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(out).filter(([k]) => k >= cutoff));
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

  return {
    totalXp: Math.max(num(a.totalXp), num(b.totalXp)),
    streak,
    longestStreak: Math.max(num(a.longestStreak), num(b.longestStreak)),
    lastActive,
    pathStats,
    lessonsDone,
    scores: mergeBest(a.scores, b.scores),
    daily: mergeDaily(a.daily, b.daily),
    papersBest: mergeBest(a.papersBest, b.papersBest),
  };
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
