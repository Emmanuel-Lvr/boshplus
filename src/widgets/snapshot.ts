import { missionTasks, todayFor, type HomeHref } from '@/data/home';
import { addDays, dayKey, levelFor, liveStreak, xpAtLevel, xpToNext } from '@/lib/progress';
import type { AcademicPath } from '@/academic';
import type { DayLog } from '@/store/user';

/**
 * What Professor Ollie's home-screen widget shows, worked out from the student's own progress. Pure: no React, no storage, no
 * native code. The streak is the app's own (`liveStreak`) and the daily quests are the app's own (`missionTasks`), so the widget can
 * never disagree with Home. Everything the widget prints is decided here and handed over as plain text, because the widget itself
 * runs in a tiny isolated runtime that cannot import anything from the app.
 *
 * The look follows the user's Stitch board "Professor Ollie Gamified Home-Screen Widgets & Live Activities": a tinted card per mood
 * (lavender quest, green victory, orange flame-at-risk, purple fresh start), a quest card with a progress ring, a week of gem
 * chips and a tactile button. That board also shows game mechanics BoshPlus does not have (a 2x XP boost, a streak freeze, loot
 * chests, a spin wheel, a timed boss arena). Those are not shown, because a widget must never promise something the app cannot
 * do: each is replaced by the nearest thing that is real (the lesson's own XP, the XP left to the next level, Bonus Practice).
 */

/** Ollie's full-body pose on the widget: a key of `images` in `@/assets`, picked by mood (the same poses Home uses). */
export type WidgetPose = 'mascot' | 'reading' | 'streak' | 'sleepy' | 'trophy';

export type WidgetMood = 'signedOut' | 'fresh' | 'comeBack' | 'atRisk' | 'inProgress' | 'done';

/** The card's tint: lavender (the default), green (goal done), orange (a streak that needs today) and neutral (a fresh start). */
export type WidgetTone = 'lavender' | 'green' | 'orange' | 'neutral';

/** The streak pill: orange flame, green tick (goal done), solid orange "RISK", or quiet grey (no streak yet). */
export type StreakStyle = 'flame' | 'check' | 'risk' | 'muted';

export interface WeekDot {
  /** One-letter weekday label. */
  d: string;
  /** The student studied that day. */
  on: boolean;
  today: boolean;
}

export interface OllieWidgetProps {
  mood: WidgetMood;
  tone: WidgetTone;
  pose: WidgetPose;
  /** Medium widget, top line (upper case). */
  eyebrow: string;
  /** Medium widget, second line. */
  subtitle: string;
  streak: number;
  /** The streak pill's words: "12 Days", "✓ 12-Day Streak" or, for a student with no streak, "Start". Empty hides the pill. */
  streakLabel: string;
  streakStyle: StreakStyle;
  /** The white card on the medium widget. */
  cardLabel: string;
  cardTitle: string;
  cardNote: string;
  /** Progress ring (0–100) shown on the card; without it the card shows `cardEmoji`. */
  ring?: number;
  cardEmoji?: string;
  /** When the week strip is not shown (goal done), this line takes its place. */
  statusText?: string;
  /** The medium button: its label, an optional gold "+50 XP" chip (the lesson's own XP) and the glyph at its end. */
  cta: string;
  ctaXp?: string;
  ctaTail: string;
  /** Where the widget opens the app (`boshplus://…`). */
  url: string;
  /** The small widget's three lines: what it is, what to do, and the button. */
  smallEyebrow: string;
  smallTitle: string;
  smallCta: string;
  doneToday: boolean;
  week: WeekDot[];
  /** The lock-screen gadgets: a title, a line and (when there is a lesson) its progress, 0–1. */
  accessoryTitle: string;
  accessoryLine: string;
  accessoryFraction?: number;
  /** File URL of Ollie's picture, filled in when the snapshot is sent to the widget. */
  image?: string;
}

/** The streak at which Ollie starts to celebrate consistency. */
export const LONG_STREAK = 7;

/** From this hour on, a streak that has not been kept today is "in danger" (it ends at midnight, so this is true, not a scare). */
export const EVENING_HOUR = 17;

/** Everything the widget needs from the app, read once and handed over as plain data. */
export interface WidgetInput {
  signedIn: boolean;
  name: string;
  path: AcademicPath | null;
  /** The student's exam track, short ("GCE A/L"): shown when there is no lesson to name. */
  track: string;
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
  /** How much of the course is finished, 0–100. */
  progress: number;
  minutes: number;
  /** Ollie's tip: the lesson's own key idea. */
  tip?: string;
  /** "Unit 2 • Lesson 7", and the lesson's own XP and number (all absent for a paper). */
  unit?: string;
  xp?: number;
  number?: number;
}

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** The `boshplus://` link for an app route. These are the app's own routes: `/lesson?id=…`, `/quiz`, `/learn`, `/practice`. */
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

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`);

const SIGNED_OUT: OllieWidgetProps = {
  mood: 'signedOut',
  tone: 'lavender',
  pose: 'mascot',
  eyebrow: 'HEY, SCHOLAR! 👋',
  subtitle: 'Ollie is ready when you are',
  streak: 0,
  streakLabel: '',
  streakStyle: 'muted',
  cardLabel: 'MEET PROFESSOR OLLIE',
  cardTitle: 'Open BoshPlus to start learning.',
  cardNote: '',
  cardEmoji: '🦉',
  cta: 'Open BoshPlus',
  ctaTail: '',
  url: 'boshplus://',
  smallEyebrow: 'HI THERE!',
  smallTitle: 'Open BoshPlus to start learning.',
  smallCta: 'Open BoshPlus',
  doneToday: false,
  week: [],
  accessoryTitle: 'BoshPlus',
  accessoryLine: 'Open to start learning',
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
  const dayLog = todayFor(input.daily[today], input.path);

  const tasks = missionTasks(dayLog, activeToday, input.hasLessons, { streak, goal: input.goal });
  const open = (id: string) => tasks.find((t) => t.id === id)?.status.kind !== 'done';
  const lessonLeft = input.hasLessons && tasks.some((t) => t.id === 'lesson') && open('lesson');
  const questionsLeft = open('questions');
  const goalDone = tasks.every((t) => t.status.kind === 'done');
  const resume = input.resume;
  const lessonTitle = input.hasLessons ? resume?.title : undefined;

  // The most useful place to land: the lesson the student is up to, then the day's questions, then the lesson map.
  const resumeUrl = deepLink(resume?.href);
  const url = lessonLeft ? resumeUrl : questionsLeft ? 'boshplus://quiz' : resumeUrl;
  const dayWord = streak === 1 ? 'Day' : 'Days';
  const first = firstName(input.name);
  const name = first.toUpperCase();

  // How far the student is from the next level: the real figure behind the design's "XP until promotion".
  const level = levelFor(input.totalXp);
  const xpToLevel = xpToNext(level) - (input.totalXp - xpAtLevel(level));
  const lessonXp = lessonTitle ? resume?.xp : undefined;

  const base = { streak, doneToday: goalDone, week };

  // Done: the green victory card.
  if (goalDone) {
    const xp = dayLog?.xp ?? 0;
    return {
      ...base,
      mood: 'done',
      tone: 'green',
      pose: 'trophy',
      eyebrow: 'VICTORY ROYALE! 🎉',
      subtitle: `All ${tasks.length} Daily Missions Crushed!`,
      streakLabel: `✓ ${streak}-Day Streak Secured`,
      streakStyle: 'check',
      cardLabel: xp > 0 ? `🌟 +${xp} XP BANKED TODAY` : '🌟 TODAY’S GOAL IS DONE',
      cardTitle: `Great work, ${first === 'scholar' ? 'Scholar' : first}! Ollie salutes you!`,
      cardNote: `🏆 Only ${xpToLevel} XP until Level ${level + 1}!`,
      cardEmoji: '🏆',
      statusText: 'Streak secured for today',
      cta: 'Bonus Practice',
      ctaTail: '⚡',
      url: 'boshplus://practice',
      smallEyebrow: '✨ STREAK SAFE!',
      smallTitle: `${streak} ${dayWord} secured today. Nice work!`,
      smallCta: 'Daily Hub 🚀',
      accessoryTitle: 'Ollie Quest',
      accessoryLine: 'Goal done ✓',
    };
  }

  // What is left to do, for the quest card and the small widget.
  const progress = resume?.progress;
  const lessonLine = resume?.number ? `Lesson ${resume.number}${progress !== undefined ? ` • ${progress}%` : ''}` : progress !== undefined ? `${progress}% of course` : 'Quest ready';
  const quest = lessonLeft && lessonTitle
    ? {
        label: '👑 CURRENT QUEST',
        title: `${lessonTitle} 📜`,
        note: resume?.tip ? `🦉 ${clip(resume.tip, 52)}` : '🦉 Ollie is cheering you on.',
        small: `${clip(lessonTitle, 30)}${resume?.minutes ? `: ${resume.minutes}-min lesson` : ''}${lessonXp ? ` for +${lessonXp} XP` : ''}`,
        ring: progress,
      }
    : questionsLeft
      ? { label: '⚡ TODAY’S QUEST', title: 'Answer today’s questions', note: activeToday ? '🦉 Nice start! A few more to go.' : '🦉 A quick round keeps you moving.', small: 'A few practice questions', ring: undefined }
      : { label: '👑 NEXT QUEST', title: resume?.title ?? 'Pick a lesson', note: '🦉 Ollie has something new for you.', small: resume?.title ?? 'Pick a lesson', ring: progress };
  const ringLabel = quest.ring !== undefined && lessonLeft ? ` • ${quest.ring}% OF COURSE` : '';
  const questBits = {
    cardLabel: `${quest.label}${ringLabel}`,
    cardTitle: quest.title,
    cardNote: quest.note,
    ring: quest.ring,
    smallTitle: quest.small,
    accessoryTitle: 'Ollie Quest',
    accessoryLine: lessonLeft ? lessonLine : questionsLeft ? 'Questions today' : lessonLine,
    accessoryFraction: lessonLeft && progress !== undefined ? progress / 100 : undefined,
  };
  const subtitle = (lessonLeft && resume?.unit) || (input.hasLessons ? 'Ollie has a quest for you' : input.track || 'Ollie has a quest for you');
  const xpChip = lessonLeft && lessonXp ? `+${lessonXp} XP` : undefined;

  // A student with no live streak: a fresh, no-pressure start. Nothing pretends they are on "Day 1".
  if (streak === 0) {
    return {
      ...base,
      ...questBits,
      mood: 'fresh',
      tone: 'neutral',
      pose: 'reading',
      eyebrow: `HEY, ${name}! 👋`,
      subtitle: 'Ollie has a quest for you',
      streakLabel: 'Start',
      streakStyle: 'muted',
      cta: 'Begin Journey',
      ctaXp: xpChip,
      ctaTail: '✨',
      url,
      smallEyebrow: 'START FRESH!',
      smallTitle: 'Every expert starts somewhere.',
      smallCta: 'Begin Journey ✨',
    };
  }

  // A streak the student has not kept yet today, in the evening: it really does end at midnight, so say so kindly.
  if (!activeToday && at.getHours() >= EVENING_HOUR) {
    return {
      ...base,
      ...questBits,
      mood: 'atRisk',
      tone: 'orange',
      pose: 'sleepy',
      eyebrow: 'FLAME AT RISK! ⚠️',
      subtitle: 'A quick session keeps it going',
      streakLabel: `${streak} ${dayWord}`,
      streakStyle: 'risk',
      cta: 'Save Streak',
      ctaTail: '🔥',
      url: questionsLeft ? 'boshplus://quiz' : url,
      smallEyebrow: '⚠️ FLAME AT RISK!',
      smallTitle: `Save your ${streak}-day flame with one quick lesson!`,
      smallCta: 'Save Streak 🔥',
    };
  }

  // Everyone else with a streak: the lavender quest card.
  const levelUp = lessonLeft && !!lessonXp && lessonXp >= xpToLevel;
  return {
    ...base,
    ...questBits,
    mood: activeToday ? 'inProgress' : 'comeBack',
    tone: 'lavender',
    pose: activeToday ? 'streak' : 'mascot',
    eyebrow: `QUEST ON, ${name}! ⚔️`,
    subtitle,
    streakLabel: `${streak} ${dayWord}`,
    streakStyle: 'flame',
    cta: 'Continue Quest',
    ctaXp: xpChip,
    ctaTail: '▶',
    url,
    smallEyebrow: levelUp ? '⚡ LEVEL UP READY!' : activeToday ? '⚡ KEEP IT GOING!' : '⚡ QUICK LESSON?',
    smallCta: lessonLeft ? 'Play Lesson ▶' : 'Continue ▶',
  };
}

export interface TimelineEntry {
  date: Date;
  props: OllieWidgetProps;
}

/**
 * The widget's schedule: how it looks now, and how it will look at each of the next few midnights and evenings if the student
 * does nothing. The system swaps the entries in by itself, so a day that ends, a week that moves on, a streak that lapses and
 * the evening nudge all show at the right time even when the app is not opened. Opening the app and studying replaces the schedule.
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
