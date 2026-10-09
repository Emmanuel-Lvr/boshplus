import { missionTasks, todayFor, type HomeHref } from '@/data/home';
import { addDays, dayKey, levelFor, liveStreak } from '@/lib/progress';
import type { AcademicPath } from '@/academic';
import type { DayLog } from '@/store/user';

/**
 * What Professor Ollie's home-screen widgets show, worked out from the student's own progress. Pure: no React, no storage, no native
 * code. The streak is the app's own (`liveStreak`) and the daily quests are the app's own (`missionTasks`), so the widgets can never
 * disagree with Home. Everything the widgets print is decided here and handed over as plain text and numbers, because the widget
 * itself runs in a tiny isolated runtime that cannot import anything from the app. Nothing here is invented: where the app has no
 * figure (nobody signed in, no daily goal) the field is simply absent and the widget leaves that block out.
 */

/** Ollie's poses on the widgets: the app's own artwork, one file per pose (see `assets/widgets/`). */
export type WidgetPose = 'cheering' | 'studying' | 'thinking' | 'celebrating' | 'sleeping' | 'encouraging' | 'streak' | 'trophy' | 'peeking';

export type WidgetMood = 'signedOut' | 'fresh' | 'lapsed' | 'comeBack' | 'atRisk' | 'inProgress' | 'done' | 'personalBest';

/** One day of the Monday-to-Sunday week strip. */
export interface WeekDay {
  /** One-letter weekday label. */
  d: string;
  /** The student studied that day (a quiz or lesson was finished). */
  done: boolean;
  today: boolean;
  /** A day still to come this week. */
  future: boolean;
  /** For screen readers: "Monday, studied". */
  label: string;
}

export interface Mission {
  /** "Complete 10 questions today". */
  title: string;
  /** Questions answered today, and the student's daily goal. */
  done: number;
  goal: number;
  /** "6/10 questions completed". */
  status: string;
  /** 0–1. */
  fraction: number;
}

export interface OllieWidgetProps {
  mood: WidgetMood;
  pose: WidgetPose;
  /** The live streak (0 when there is none) and its word ("day" / "days"). */
  streak: number;
  streakWord: string;
  hasStreak: boolean;
  /** Medium and large headline, and the small widget's short phrase. */
  headline: string;
  smallPhrase: string;
  /** One short dynamic message, and a second one for the large widget's bottom card. */
  message: string;
  footer: string;
  /** Monday to Sunday. Empty when nobody is signed in. */
  week: WeekDay[];
  doneToday: boolean;
  /** Today's mission, from the student's real question count. Absent when there is no data. */
  mission?: Mission;
  level?: number;
  xpToday?: number;
  /** Where each tap target opens the app (`boshplus://…`). The widget as a whole opens `url`. */
  url: string;
  streakUrl: string;
  tutorUrl: string;
  activityUrl: string;
  /** File URLs of Ollie's picture and the logo, filled in when the snapshot is sent to the widget. */
  image?: string;
  logo?: string;
}

/** The streak at which Ollie starts to celebrate consistency. */
export const LONG_STREAK = 7;

/** From this hour on, a streak that has not been kept today is "in danger" (it ends at midnight, so this is true, not a scare). */
export const EVENING_HOUR = 17;

/** A "personal best" needs a few earlier days to beat, so day one is never a record. */
const MIN_DAYS_FOR_BEST = 3;

/** Everything the widgets need from the app, read once and handed over as plain data. */
export interface WidgetInput {
  signedIn: boolean;
  name: string;
  path: AcademicPath | null;
  totalXp: number;
  streak: number;
  longestStreak: number;
  lastActive: string | null;
  daily: Record<string, DayLog>;
  /** The student's daily question goal. */
  goal: number;
  /** Whether the student's path has lessons yet. */
  hasLessons: boolean;
  /** The lesson (or paper) the student is up to. */
  resume: ResumeInput | null;
}

export interface ResumeInput {
  title: string;
  href: HomeHref;
}

const WEEKDAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAY_LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const HOME = 'boshplus://';
const PROFILE = 'boshplus://profile';
const TUTOR = 'boshplus://tutor';

/** The `boshplus://` link for an app route. These are the app's own routes: `/lesson?id=…`, `/quiz`, `/learn`, `/practice`. */
export function deepLink(href: HomeHref | null | undefined): string {
  if (!href) return 'boshplus://learn';
  const query = Object.entries(href.params ?? {})
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `boshplus:/${href.pathname}${query ? `?${query}` : ''}`;
}

/**
 * This calendar week, Monday first, as it stands on `today`: days already studied, today, days still to come. A day counts as
 * studied only when a quiz or lesson was logged on it (the same rule as the streak).
 */
export function weekDays(daily: Record<string, DayLog>, lastActive: string | null, today: string): WeekDay[] {
  const [y, m, d] = today.split('-').map(Number);
  const sinceMonday = (new Date(y, m - 1, d).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(today, i - sinceMonday);
    const isToday = key === today;
    const done = isToday ? lastActive === today : daily[key] !== undefined;
    const future = key > today;
    return {
      d: WEEKDAY_LETTER[i],
      done,
      today: isToday,
      future,
      label: `${WEEKDAY_LONG[i]}${isToday ? ', today' : ''}, ${done ? 'studied' : future ? 'to come' : isToday ? 'not yet' : 'not studied'}`,
    };
  });
}

/** A stable pick from a list for a given day: the message changes day to day, never on every redraw. */
function pick<T>(items: readonly T[], today: string, offset = 0): T {
  const n = today.split('-').reduce((sum, part) => sum + Number(part), 0);
  return items[(n + offset) % items.length];
}

const MESSAGES = {
  notDone: ['One lesson keeps your streak alive.', 'You’re building something great!', 'Your future self says thanks!', 'Ready for today’s challenge?'],
  atRisk: ['One lesson keeps your streak alive.', 'A quick session is all it takes.'],
  done: ['You’re building something great!', 'A little progress today = a big result tomorrow!', 'Your future self says thanks!'],
  fresh: ['Every expert starts somewhere.', 'Your first lesson takes just a few minutes.'],
  lapsed: ['A fresh start is a great start.', 'Every expert starts somewhere.'],
  best: ['That’s your best day yet. Keep that energy!', 'A new best! Your hard work shows.'],
} as const;

const SIGNED_OUT: OllieWidgetProps = {
  mood: 'signedOut',
  pose: 'peeking',
  streak: 0,
  streakWord: 'days',
  hasStreak: false,
  headline: 'Meet Professor Ollie',
  smallPhrase: 'Open BoshPlus',
  message: 'Open BoshPlus to start learning.',
  footer: 'Your study companion is ready when you are.',
  week: [],
  doneToday: false,
  url: HOME,
  streakUrl: HOME,
  tutorUrl: HOME,
  activityUrl: HOME,
};

/** What the widgets show when nobody is signed in: nothing about any student. */
export const signedOutProps = (): OllieWidgetProps => ({ ...SIGNED_OUT });

/** The widgets' content for the moment `at`: the streak, week and mission as they stand on that day. */
export function widgetPropsAt(input: WidgetInput, at: Date): OllieWidgetProps {
  if (!input.signedIn || !input.path) return signedOutProps();

  const today = dayKey(at);
  const streak = liveStreak(input.streak, input.lastActive, today);
  const activeToday = input.lastActive === today;
  const week = weekDays(input.daily, input.lastActive, today);
  const dayLog = todayFor(input.daily[today], input.path);

  const tasks = missionTasks(dayLog, activeToday, input.hasLessons, { streak, goal: input.goal });
  const open = (id: string) => tasks.find((t) => t.id === id)?.status.kind !== 'done';
  const lessonLeft = input.hasLessons && tasks.some((t) => t.id === 'lesson') && open('lesson');
  const questionsLeft = open('questions');
  const goalDone = tasks.every((t) => t.status.kind === 'done');

  // Today's mission is the day's questions: the real count against the student's own goal.
  const answered = Math.min(dayLog?.questions ?? 0, input.goal);
  const mission: Mission | undefined =
    input.goal > 0 ? { title: `Complete ${input.goal} questions today`, done: answered, goal: input.goal, status: `${answered}/${input.goal} questions completed`, fraction: answered / input.goal } : undefined;

  // The most useful place to land: the lesson the student is up to, then the day's questions, then the lesson map.
  const resumeUrl = deepLink(input.resume?.href);
  const url = lessonLeft ? resumeUrl : questionsLeft ? 'boshplus://quiz' : resumeUrl;

  // A record day: more XP than any earlier day in the last 30, once there are a few days to compare with.
  const xpToday = dayLog?.xp ?? 0;
  const earlier = Object.entries(input.daily).filter(([key, log]) => key !== today && log.xp > 0);
  const best = earlier.reduce((max, [, log]) => Math.max(max, log.xp), 0);
  const record = goalDone && xpToday > 0 && earlier.length >= MIN_DAYS_FOR_BEST && xpToday > best;

  const base = {
    streak,
    streakWord: streak === 1 ? 'day' : 'days',
    hasStreak: streak > 0,
    week,
    doneToday: goalDone,
    mission,
    level: levelFor(input.totalXp),
    xpToday: xpToday > 0 ? xpToday : undefined,
    url,
    streakUrl: PROFILE,
    tutorUrl: TUTOR,
    activityUrl: PROFILE,
  };
  const note = (pool: readonly string[], offset = 0) => pick(pool, today, offset);

  if (goalDone) {
    return record
      ? { ...base, mood: 'personalBest', pose: 'trophy', headline: 'New personal best!', smallPhrase: 'New personal best!', message: note(MESSAGES.best), footer: note(MESSAGES.done, 1), url: 'boshplus://practice' }
      : { ...base, mood: 'done', pose: 'celebrating', headline: 'Streak secured, Scholar!', smallPhrase: 'Streak secured!', message: note(MESSAGES.done), footer: note(MESSAGES.done, 1), url: 'boshplus://practice' };
  }
  if (activeToday) {
    return { ...base, mood: 'inProgress', pose: 'studying', headline: 'Keep going, Scholar!', smallPhrase: 'Keep it going!', message: note(MESSAGES.notDone), footer: note(MESSAGES.notDone, 1) };
  }
  if (streak > 0) {
    // A streak not yet kept today, in the evening: it really does end at midnight, so say so kindly.
    return at.getHours() >= EVENING_HOUR
      ? { ...base, mood: 'atRisk', pose: 'thinking', headline: 'Keep the flame going!', smallPhrase: 'One lesson keeps it alive', message: note(MESSAGES.atRisk), footer: note(MESSAGES.atRisk, 1), url: questionsLeft ? 'boshplus://quiz' : url }
      : { ...base, mood: 'comeBack', pose: 'encouraging', headline: 'Keep going, Scholar!', smallPhrase: 'Your streak awaits', message: note(MESSAGES.notDone), footer: note(MESSAGES.notDone, 1) };
  }
  // No live streak: a gentle start, never a scolding and never a pretend number.
  return input.longestStreak > 0
    ? { ...base, mood: 'lapsed', pose: 'sleeping', headline: 'Ready for a fresh start?', smallPhrase: 'Light a new flame!', message: note(MESSAGES.lapsed), footer: note(MESSAGES.lapsed, 1) }
    : { ...base, mood: 'fresh', pose: 'cheering', headline: 'Ready for today’s challenge?', smallPhrase: 'Start your streak!', message: note(MESSAGES.fresh), footer: note(MESSAGES.fresh, 1) };
}

export interface TimelineEntry {
  date: Date;
  props: OllieWidgetProps;
}

/**
 * The widgets' schedule: how they look now, and how they will look at each of the next few midnights and evenings if the student
 * does nothing. The system swaps the entries in by itself, so a day that ends, a week that moves on, a streak that lapses and the
 * evening nudge all show at the right time even when the app is not opened. Opening the app and studying replaces the schedule.
 */
export function widgetTimeline(input: WidgetInput, now: Date, days = 3): TimelineEntry[] {
  const times: Date[] = [now];
  for (let i = 0; i <= days; i += 1) {
    const evening = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, EVENING_HOUR, 0, 5);
    if (evening > now) times.push(evening);
    if (i > 0) times.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, 0, 5));
  }
  return times.sort((a, b) => a.getTime() - b.getTime()).map((date) => ({ date, props: widgetPropsAt(input, date) }));
}
