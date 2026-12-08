/**
 * Which of Home's big moments to play when Home comes into view (the canvas "BoshPlus Home animations"):
 * the streak lighting up, quests finishing, the day being done, a level up and the exam countdown dropping a day.
 * Each moment plays once, for something the student has not seen on Home yet. The very first time (a new install, an app
 * update, a new account on the phone) only takes note of where things stand: nothing is celebrated that did not just happen.
 */

export interface MomentsSeen {
  /** The day the per-day fields below are about. */
  day: string | null;
  /** The streak chip was already shown lit (today is safe). */
  safe: boolean;
  /** Quests already shown as done today. */
  done: string[];
  /** The chip label each open quest showed last ("Start", "5 / 15"), to roll from when it turns Done. */
  labels: Record<string, string>;
  /** Today's XP as Home last showed it. */
  xp: number;
  /** The "Day done" card was already shown. */
  dayDone: boolean;
  /** The level Home last showed; null before Home was ever seen. */
  level: number | null;
  /** Days to the exam as Home last showed them (null without an exam date). */
  examDays: number | null;
  /** The day the This Week flames last lit up. */
  weekOn: string | null;
}

export const NO_MOMENTS_SEEN: MomentsSeen = { day: null, safe: false, done: [], labels: {}, xp: 0, dayDone: false, level: null, examDays: null, weekOn: null };

export interface HomeNow {
  today: string;
  safe: boolean;
  streak: number;
  quests: readonly { id: string; done: boolean; label: string }[];
  xp: number;
  dayDone: boolean;
  level: number;
  examDays: number | null;
}

export interface HomeMoments {
  streak: boolean;
  /** Quests that turned done since Home last showed them, with the chip label they had. */
  quests: { id: string; from: string }[];
  /** Today's XP to count up from (when quests finished). */
  xpFrom: number;
  dayDone: boolean;
  level: { from: number; to: number } | null;
  exam: { from: number; to: number } | null;
  /** The This Week flames have not lit up today yet (they play once the card is on screen). */
  week: boolean;
}

export const NO_MOMENTS: HomeMoments = { streak: false, quests: [], xpFrom: 0, dayDone: false, level: null, exam: null, week: false };

/** What is new on Home since `seen`. */
export function momentsFor(seen: MomentsSeen, now: HomeNow): HomeMoments {
  // Never seen Home: take note only.
  if (seen.level === null) return NO_MOMENTS;
  const sameDay = seen.day === now.today;
  const shownDone = sameDay ? seen.done : [];
  const labels = sameDay ? seen.labels : {};
  const quests = now.quests.filter((q) => q.done && !shownDone.includes(q.id)).map((q) => ({ id: q.id, from: labels[q.id] ?? '' }));
  const xpFrom = Math.min(now.xp, sameDay ? seen.xp : 0);
  return {
    streak: now.safe && now.streak > 0 && !(sameDay && seen.safe),
    quests,
    xpFrom,
    dayDone: now.dayDone && !(sameDay && seen.dayDone),
    level: now.level > seen.level ? { from: seen.level, to: now.level } : null,
    // Only a countdown going down by itself: a new or moved exam date is not a day passing.
    exam: now.examDays !== null && seen.examDays !== null && now.examDays >= 1 && now.examDays < seen.examDays && seen.examDays - now.examDays <= 31 ? { from: seen.examDays, to: now.examDays } : null,
    week: seen.weekOn !== now.today,
  };
}

/** What Home has now shown (the This Week flames are noted separately, once they have played). */
export function seenAfter(seen: MomentsSeen, now: HomeNow): MomentsSeen {
  const labels: Record<string, string> = {};
  for (const q of now.quests) if (!q.done) labels[q.id] = q.label;
  return {
    day: now.today,
    safe: now.safe,
    done: now.quests.filter((q) => q.done).map((q) => q.id),
    labels,
    xp: now.xp,
    dayDone: now.dayDone,
    level: now.level,
    examDays: now.examDays,
    // The first time ever, the flames count as seen today too, so nothing lights up on a first look.
    weekOn: seen.level === null ? now.today : seen.weekOn,
  };
}

/** When each moment starts, in ms after Home comes into view, one after another so they never talk over each other. */
export interface MomentPlan {
  exam: number | null;
  quests: number | null;
  streak: number | null;
  dayDone: number | null;
  level: number | null;
}

export const MOMENT_LENGTH = { exam: 2700, quests: 1600, streak: 1700, dayDone: 1900, level: 3000 } as const;

export function planMoments(m: HomeMoments, start = 450): MomentPlan {
  let at = start;
  const next = (on: boolean, length: number): number | null => {
    if (!on) return null;
    const here = at;
    at += length;
    return here;
  };
  return {
    exam: next(m.exam !== null, MOMENT_LENGTH.exam),
    quests: next(m.quests.length > 0, MOMENT_LENGTH.quests),
    streak: next(m.streak, MOMENT_LENGTH.streak),
    dayDone: next(m.dayDone, MOMENT_LENGTH.dayDone),
    level: next(m.level !== null, MOMENT_LENGTH.level),
  };
}
