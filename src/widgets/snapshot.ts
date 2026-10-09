import { missionTasks, todayFor, type HomeHref } from '@/data/home';
import { addDays, dayKey, liveStreak } from '@/lib/progress';
import type { AcademicPath } from '@/academic';
import type { DayLog } from '@/store/user';

/**
 * What Professor Ollie's home-screen widget shows, worked out from the student's own progress. Pure: no React, no storage, no
 * native code. The streak is the app's own (`liveStreak`) and the daily quests are the app's own (`missionTasks`), so the widget can
 * never disagree with Home. Everything the widget prints is decided here and handed over as plain text, because the widget itself
 * runs in a tiny isolated runtime that cannot import anything from the app.
 */

/** Ollie's poses on the widget: keys of `images` in `@/assets`, and the file names copied for the widget. */
export type WidgetPose = 'mascot' | 'reading' | 'celebrate' | 'streak';

export type WidgetMood = 'signedOut' | 'fresh' | 'comeBack' | 'inProgress' | 'done';

export interface WeekDot {
  /** One-letter weekday label. */
  d: string;
  /** The student studied that day. */
  on: boolean;
  today: boolean;
}

export interface OllieWidgetProps {
  mood: WidgetMood;
  pose: WidgetPose;
  greeting: string;
  subtitle: string;
  /** The card's title. */
  headline: string;
  /** Ollie's one friendly sentence. */
  message: string;
  /** Whether today's goal is finished, in words. */
  status: string;
  /** The button's label. */
  cta: string;
  /** Where the widget opens the app (`boshplus://…`). */
  url: string;
  streak: number;
  doneToday: boolean;
  week: WeekDot[];
  /** The lesson the student is up to, when the student has lessons. */
  lessonTitle?: string;
  /** File URL of Ollie's picture, filled in when the snapshot is sent to the widget. */
  image?: string;
}

/** The streak at which Ollie starts to celebrate consistency. */
export const LONG_STREAK = 7;

/** Everything the widget needs from the app, read once and handed over as plain data. */
export interface WidgetInput {
  signedIn: boolean;
  name: string;
  path: AcademicPath | null;
  streak: number;
  longestStreak: number;
  lastActive: string | null;
  daily: Record<string, DayLog>;
  /** The student's daily question goal. */
  goal: number;
  /** Whether the student's path has lessons yet. */
  hasLessons: boolean;
  /** The lesson (or paper) the student is up to. */
  resume: { title: string; href: HomeHref } | null;
}

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** The `boshplus://` link for an app route. These are the app's own routes: `/lesson?id=…`, `/quiz`, `/learn`. */
export function deepLink(href: HomeHref | null | undefined): string {
  if (!href) return 'boshplus://learn';
  const query = Object.entries(href.params ?? {})
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `boshplus:/${href.pathname}${query ? `?${query}` : ''}`;
}

/** The last seven days up to and including `today`, oldest first. Only a day with a logged quiz or lesson counts as studied. */
export function weekDots(daily: Record<string, DayLog>, lastActive: string | null, today: string): WeekDot[] {
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(today, i - 6);
    const [y, m, d] = key.split('-').map(Number);
    return { d: WEEKDAY[new Date(y, m - 1, d).getDay()], on: key === today ? lastActive === today : daily[key] !== undefined, today: key === today };
  });
}

const firstName = (name: string) => {
  const first = name.trim().split(/\s+/)[0];
  return first && first !== 'Student' ? first : 'scholar';
};

const SIGNED_OUT: OllieWidgetProps = {
  mood: 'signedOut',
  pose: 'mascot',
  greeting: 'Hey, scholar!',
  subtitle: 'Ollie is ready when you are.',
  headline: 'Meet Professor Ollie',
  message: 'Open BoshPlus to start learning.',
  status: 'Open the app to begin',
  cta: 'Open BoshPlus',
  url: 'boshplus://',
  streak: 0,
  doneToday: false,
  week: [],
};

/** What the widget shows when nobody is signed in: nothing about any student. */
export const signedOutProps = (): OllieWidgetProps => ({ ...SIGNED_OUT });

/** The widget's content for the moment `at`: the streak, goal and week as they stand on that day. */
export function widgetPropsAt(input: WidgetInput, at: Date): OllieWidgetProps {
  if (!input.signedIn || !input.path) return signedOutProps();

  const today = dayKey(at);
  const streak = liveStreak(input.streak, input.lastActive, today);
  const activeToday = input.lastActive === today;
  const week = weekDots(input.daily, input.lastActive, today);

  const tasks = missionTasks(todayFor(input.daily[today], input.path), activeToday, input.hasLessons, { streak, goal: input.goal });
  const open = (id: string) => tasks.find((t) => t.id === id)?.status.kind !== 'done';
  const lessonLeft = input.hasLessons && tasks.some((t) => t.id === 'lesson') && open('lesson');
  const questionsLeft = open('questions');
  const goalDone = tasks.every((t) => t.status.kind === 'done');
  const lessonTitle = input.hasLessons ? input.resume?.title : undefined;

  // The most useful place to land: the lesson the student is up to, then the day's questions, then the lesson map.
  const resumeUrl = deepLink(input.resume?.href);
  const url = lessonLeft ? resumeUrl : questionsLeft ? 'boshplus://quiz' : resumeUrl;
  const long = streak >= LONG_STREAK;
  const base = { greeting: `Hey, ${firstName(input.name)}!`, streak, doneToday: goalDone, week, lessonTitle };

  if (goalDone) {
    return {
      ...base,
      mood: 'done',
      pose: 'celebrate',
      subtitle: 'Ollie is so proud of you.',
      headline: long ? `${streak}-day streak!` : 'Goal complete!',
      message: long ? `${streak} days of learning! Look at you go!` : "Amazing work, scholar! You're on a roll!",
      status: 'Goal complete',
      cta: 'Learn Something New',
      url: resumeUrl,
    };
  }
  if (activeToday) {
    return {
      ...base,
      mood: 'inProgress',
      pose: long ? 'streak' : 'reading',
      subtitle: 'Ollie has a mission for you.',
      headline: long ? `${streak}-day streak!` : 'Quest in progress',
      message: lessonLeft && lessonTitle ? `Let's finish ${lessonTitle}!` : 'Nice start! A few questions to go.',
      status: 'Goal in progress',
      cta: 'Continue Quest',
      url,
    };
  }
  if (streak > 0) {
    return {
      ...base,
      mood: 'comeBack',
      pose: 'mascot',
      subtitle: 'Ollie has a mission for you.',
      headline: long ? `${streak}-day streak!` : "Today's quest",
      message: long ? `${streak} days strong! Quick lesson today?` : 'Psst! Ready for a quick lesson?',
      status: 'Goal waiting for you',
      cta: 'Continue Your Streak',
      url,
    };
  }
  return {
    ...base,
    mood: 'fresh',
    pose: 'reading',
    subtitle: 'Ollie has a mission for you.',
    headline: 'A fresh start',
    message: 'Every expert starts somewhere. Ready?',
    status: 'Goal waiting for you',
    cta: 'Start Learning',
    url,
  };
}

export interface TimelineEntry {
  date: Date;
  props: OllieWidgetProps;
}

/** The first local midnight after `from`. */
function nextMidnight(from: Date): Date {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1, 0, 0, 5);
}

/**
 * The widget's schedule: how it looks now, and how it will look after each of the next few midnights if the student does nothing.
 * The system swaps the entries in by itself, so a day that ends, a week that moves on and a streak that lapses show correctly
 * even when the app is not opened. Opening the app and studying replaces the whole schedule.
 */
export function widgetTimeline(input: WidgetInput, now: Date, days = 3): TimelineEntry[] {
  const entries: TimelineEntry[] = [{ date: now, props: widgetPropsAt(input, now) }];
  let at = now;
  for (let i = 0; i < days; i += 1) {
    at = nextMidnight(at);
    entries.push({ date: at, props: widgetPropsAt(input, at) });
  }
  return entries;
}
