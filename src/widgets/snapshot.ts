import { missionTasks, todayFor, type HomeHref } from '@/data/home';
import { isStreakMilestone, STREAK_MILESTONE_STEP } from '@/lib/streak-milestones';
import { addDays, dayKey, levelFor, liveStreak, xpAtLevel, xpToNext } from '@/lib/progress';
import type { SFSymbol } from 'sf-symbols-typescript';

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
export type WidgetPose = 'mascot' | 'reading' | 'streak' | 'sleepy' | 'trophy' | 'celebrate';

export type WidgetMood = 'signedOut' | 'fresh' | 'comeBack' | 'atRisk' | 'inProgress' | 'done';

/** The card's tint: lavender (the default), green (goal done), orange (a streak that needs today) and neutral (a fresh start). */
export type WidgetTone = 'lavender' | 'green' | 'orange' | 'neutral';

/**
 * The picture behind the home-screen card: a full scene with Ollie, one per moment of the day (see docs/widget-image-prompts.md).
 * done = studied today, ready = has a streak and not yet today, miss = evening and not yet today, new = no streak yet, back = had a
 * streak and lost it, milestone = a streak length worth a cheer.
 */
export type WidgetScene = 'done' | 'ready' | 'miss' | 'new' | 'back' | 'milestone';

/** The streak pill: orange flame, green tick (goal done), solid orange "RISK", or quiet grey (no streak yet). */
export type StreakStyle = 'flame' | 'check' | 'risk' | 'muted';

export interface WeekDot {
  /** One-letter weekday label (M T W T F S S). */
  d: string;
  /** The student studied that day. */
  on: boolean;
  today: boolean;
}

/** One of today's missions: the lesson, the practice questions, or keeping the streak. */
export interface MissionDot {
  id: 'lesson' | 'questions' | 'streak';
  done: boolean;
  /** How far along it is, 0–1 (the questions answered out of the goal; the others are 0 or 1). */
  fraction: number;
}

/** The status pill's colour: frosted glass (nothing to report yet), green (safe), orange (at risk), yellow (a milestone). */
export type PillTone = 'glass' | 'green' | 'orange' | 'yellow';

/** The large card's button colour: blue (the next step), orange (save the streak), yellow (bonus practice). */
export type CtaTone = 'blue' | 'orange' | 'yellow';

/** One of today's missions as a row on the large card: "Lesson: Quadratic equations · START". */
export interface MissionRow {
  id: MissionDot['id'];
  icon: SFSymbol;
  label: string;
  /** Short and upper case: DONE, START, TO DO, AT RISK, or the questions answered ("3/10"). */
  state: string;
  done: boolean;
}

export interface OllieWidgetProps {
  mood: WidgetMood;
  tone: WidgetTone;
  pose: WidgetPose;
  /** Medium widget, top line (upper case), with the SF Symbol drawn before it. */
  eyebrow: string;
  eyebrowIcon: SFSymbol;
  /** Medium widget, second line. */
  subtitle: string;
  streak: number;
  /** The streak pill's words: "12 Days", "✓ 12-Day Streak" or, for a student with no streak, "Start". Empty hides the pill. */
  streakLabel: string;
  streakStyle: StreakStyle;
  /** The words under the streak number: "DAY STREAK", "BEST STREAK", "SAFE TODAY", "AT RISK"; the short one is for the small widget. */
  streakCaption: string;
  streakCaptionShort: string;
  /** The white card on the medium widget. */
  cardLabel: string;
  cardTitle: string;
  cardNote: string;
  cardNoteIcon?: SFSymbol;
  /** Today's missions done and in all (the lesson, the questions, the streak): drawn as a ring. Zero in all shows `cardIcon` instead. */
  missionsDone: number;
  missionsTotal: number;
  missions: MissionDot[];
  cardIcon?: SFSymbol;
  /** When the week strip is not shown (goal done), this line takes its place. */
  statusText?: string;
  /** The medium button: its label, an optional gold "+50 XP" chip (the lesson's own XP) and the icon at its end. */
  cta: string;
  ctaXp?: string;
  ctaIcon: SFSymbol;
  /** Where the widget opens the app (`boshplus://…`). */
  url: string;
  /** The small widget's three lines: what it is, what to do, and the button. */
  smallEyebrow: string;
  smallEyebrowIcon: SFSymbol;
  smallTitle: string;
  smallCta: string;
  smallCtaIcon?: SFSymbol;
  doneToday: boolean;
  week: WeekDot[];
  /** The lock-screen gadgets: a title, a line and (when there is a lesson) its progress, 0–1. */
  accessoryTitle: string;
  accessoryLine: string;
  accessoryFraction?: number;
  /** File URL of Ollie's picture, filled in when the snapshot is sent to the widget. */
  image?: string;
  /** The scene behind the home-screen card, and the words on it: "51 days", one line from Ollie, and an optional second line. */
  scene: WidgetScene;
  headline: string;
  /** The small card's shorter headline (just the number). */
  headlineShort: string;
  message: string;
  note?: string;
  /** File URLs of the scene's pictures for each card size, filled in when the snapshot is sent to the widget. */
  sceneSmall?: string;
  sceneMedium?: string;
  /** The pill at the top of the card: where the streak stands ("SAFE TODAY", "6 HOURS LEFT", "MILESTONE"...). */
  pill: string;
  pillIcon: SFSymbol;
  pillTone: PillTone;
  /** The small card's line under the number ("DAY STREAK", "SAFE TODAY"...), and the round badge beside the number, if any. */
  caption: string;
  badgeIcon?: SFSymbol;
  /** The large card: today's missions as rows, and its one button (the widget opens `url`, which is where this button leads). */
  missionRows: MissionRow[];
  largeCta: string;
  largeCtaIcon: SFSymbol;
  largeCtaTone: CtaTone;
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
  /** Days a streak freeze covered, so the widget agrees with the app about whether the streak is alive. */
  frozenDays?: readonly string[];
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
  /** Every lesson of the course is finished: there is no lesson left to do, so the widget does not ask for one. */
  complete?: boolean;
  /** "Unit 2 • Lesson 7", and the lesson's own XP and number (all absent for a paper). */
  unit?: string;
  xp?: number;
  number?: number;
}

const WEEKDAY = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** The `boshplus://` link for an app route. These are the app's own routes: `/lesson?id=…`, `/quiz`, `/learn`, `/practice`. */
export function deepLink(href: HomeHref | null | undefined): string {
  if (!href) return 'boshplus://learn';
  const query = Object.entries(href.params ?? {})
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `boshplus:/${href.pathname}${query ? `?${query}` : ''}`;
}

/**
 * The calendar week, Monday to Sunday, with today marked. A past day counts as studied when it has a logged quiz or lesson, or when it
 * lies inside the student's streak (the streak is the app's proof that they studied then, so the strip can never contradict it, even
 * when an old day's log is gone). Today counts once studied. Days still to come never do.
 */
export function weekDots(daily: Record<string, DayLog>, lastActive: string | null, today: string, streak = 0): WeekDot[] {
  const [ty, tm, td] = today.split('-').map(Number);
  const sinceMonday = (new Date(ty, tm - 1, td).getDay() + 6) % 7;
  const monday = addDays(today, -sinceMonday);
  const streakStart = lastActive && streak > 0 ? addDays(lastActive, -(streak - 1)) : null;
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(monday, i);
    const inStreak = !!streakStart && !!lastActive && key >= streakStart && key <= lastActive;
    return { d: WEEKDAY[i], on: key === today ? lastActive === today : key < today && (daily[key] !== undefined || inStreak), today: key === today };
  });
}

const firstName = (name: string) => {
  const first = name.trim().split(/\s+/)[0];
  return first && first !== 'Student' ? first : 'scholar';
};

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`);

const SIGNED_OUT: OllieWidgetProps = {
  scene: 'new',
  headline: 'BoshPlus',
  headlineShort: 'Hi!',
  message: 'A little study every day adds up.',
  mood: 'signedOut',
  tone: 'lavender',
  pose: 'mascot',
  eyebrow: 'HEY, SCHOLAR!',
  eyebrowIcon: 'hand.wave.fill',
  subtitle: 'Ollie is ready when you are',
  streak: 0,
  streakLabel: '',
  streakStyle: 'muted',
  streakCaption: '',
  streakCaptionShort: '',
  missionsDone: 0,
  missionsTotal: 0,
  missions: [],
  cardLabel: 'MEET PROFESSOR OLLIE',
  cardTitle: 'Open BoshPlus to start learning.',
  cardNote: '',
  cardIcon: 'graduationcap.fill',
  cta: 'Open BoshPlus',
  ctaIcon: 'arrow.right',
  url: 'boshplus://',
  smallEyebrow: 'HI THERE!',
  smallEyebrowIcon: 'hand.wave.fill',
  smallTitle: 'Open BoshPlus to start learning.',
  smallCta: 'Open BoshPlus',
  doneToday: false,
  week: [],
  accessoryTitle: 'BoshPlus',
  accessoryLine: 'Open to start learning',
  pill: 'HI THERE',
  pillIcon: 'hand.wave.fill',
  pillTone: 'glass',
  caption: 'OPEN BOSHPLUS',
  missionRows: [],
  largeCta: 'Open BoshPlus',
  largeCtaIcon: 'arrow.right',
  largeCtaTone: 'blue',
};

/** What the widget shows when nobody is signed in: nothing about any student. */
export const signedOutProps = (): OllieWidgetProps => ({ ...SIGNED_OUT });

/** Streak lengths worth a cheer: every five days, the same as the app's celebration screen (see src/lib/streak-milestones.ts). */
export const nextMilestone = (streak: number) => (Math.floor(Math.max(streak, 0) / STREAK_MILESTONE_STEP) + 1) * STREAK_MILESTONE_STEP;

/** A time-of-day greeting for the student, with the icon that goes with it. */
export function greetingFor(hour: number, name: string): { text: string; icon: SFSymbol } {
  if (hour < 5) return { text: `NIGHT OWL, ${name}!`, icon: 'moon.stars.fill' };
  if (hour < 12) return { text: `GOOD MORNING, ${name}!`, icon: 'sunrise.fill' };
  if (hour < 17) return { text: `GOOD AFTERNOON, ${name}!`, icon: 'sun.max.fill' };
  return { text: `GOOD EVENING, ${name}!`, icon: 'moon.fill' };
}

/** Whole hours until the day (and a streak that has not been kept) ends at midnight, rounded up. */
export const hoursLeftToday = (at: Date) => Math.ceil((new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime() - at.getTime()) / 3_600_000);

const CAPTIONS: Record<StreakStyle, [string, string]> = { check: ['SAFE TODAY', 'SAFE'], risk: ['AT RISK', 'AT RISK'], muted: ['START TODAY', 'START'], flame: ['DAY STREAK', 'STREAK'] };

/** The widget's content for the moment `at`: the streak, goal and week as they stand on that day. */
export function widgetPropsAt(input: WidgetInput, at: Date): OllieWidgetProps {
  const props = cardPropsAt(input, at);
  if (!input.signedIn || !input.path) return signedOutProps();
  return { ...props, ...sceneFor(input, at, props) };
}

/** The words sceneFor adds to the card. */
type SceneWords = Pick<OllieWidgetProps, 'scene' | 'headline' | 'headlineShort' | 'message' | 'note' | 'pill' | 'pillIcon' | 'pillTone' | 'caption' | 'badgeIcon' | 'largeCta' | 'largeCtaIcon' | 'largeCtaTone'>;

/**
 * The scene and the few words on the home-screen card: the streak in days, a pill that says where it stands, and one short, friendly
 * line from Ollie. Never a scolding word: an evening without study is "Miss you already!", a lost streak is a welcome back. A student
 * with no streak is never shown "Day 1" or a zero.
 */
export function sceneFor(input: WidgetInput, at: Date, props: CardProps): SceneWords {
  const streak = props.streak;
  const days = `${streak} ${streak === 1 ? 'day' : 'days'}`;
  const activeToday = input.lastActive === dayKey(at);
  // The large card's button names what the widget opens (`props.url`), so the two always agree.
  const next = props.missions.some((m) => m.id === 'lesson' && !m.done)
    ? { largeCta: 'Start lesson', largeCtaIcon: 'arrow.right' as const }
    : props.missions.some((m) => m.id === 'questions' && !m.done)
      ? { largeCta: 'Answer questions', largeCtaIcon: 'bolt.fill' as const }
      : { largeCta: 'Next lesson', largeCtaIcon: 'arrow.right' as const };
  const blue = { ...next, largeCtaTone: 'blue' as const };
  if (streak === 0) {
    const best = input.longestStreak;
    // The headline is always the student's own streak, even at 0: the line under it says what to do about it.
    const bestWords = `${best} ${best === 1 ? 'DAY' : 'DAYS'}`;
    return best > 0
      ? { scene: 'back', headline: days, headlineShort: '0', message: `Your best was ${best} ${best === 1 ? 'day' : 'days'}. Beat it!`, pill: `BEST ${bestWords}`, pillIcon: 'trophy.fill', pillTone: 'glass', caption: `BEST ${bestWords}`, ...blue }
      : { scene: 'new', headline: days, headlineShort: '0', message: 'One quick lesson starts your streak.', pill: 'FIRST STREAK', pillIcon: 'sparkles', pillTone: 'glass', caption: 'YOUR FIRST STREAK', ...blue };
  }
  const bonus = { largeCta: 'Bonus practice', largeCtaIcon: 'sparkles' as const, largeCtaTone: 'yellow' as const };
  if (activeToday && isStreakMilestone(streak)) {
    return { scene: 'milestone', headline: days, headlineShort: String(streak), message: `${streak} days in a row. Amazing!`, pill: 'MILESTONE', pillIcon: 'medal.fill', pillTone: 'yellow', caption: 'NEW MILESTONE', badgeIcon: 'medal.fill', ...(props.doneToday ? bonus : blue) };
  }
  if (activeToday) {
    return props.doneToday
      ? { scene: 'done', headline: days, headlineShort: String(streak), message: 'All done for today. Rest easy!', pill: 'GOAL DONE', pillIcon: 'checkmark.circle.fill', pillTone: 'green', caption: 'GOAL DONE', badgeIcon: 'checkmark', ...bonus }
      : { scene: 'done', headline: days, headlineShort: String(streak), message: 'Streak safe today. Keep going?', pill: 'SAFE TODAY', pillIcon: 'checkmark.circle.fill', pillTone: 'green', caption: 'SAFE TODAY', badgeIcon: 'checkmark', ...blue };
  }
  if (props.mood === 'atRisk') {
    const h = hoursLeftToday(at);
    const left = h <= 1 ? 'UNDER 1 HOUR' : `${h} HOURS LEFT`;
    return { scene: 'miss', headline: days, headlineShort: String(streak), message: 'Miss you already! One quick set saves it.', note: props.cardNote || undefined, pill: left, pillIcon: 'hourglass', pillTone: 'orange', caption: left, badgeIcon: 'hourglass', largeCta: 'Save my streak', largeCtaIcon: 'bolt.fill', largeCtaTone: 'orange' };
  }
  return { scene: 'ready', headline: days, headlineShort: String(streak), message: at.getHours() < 12 ? 'Ready for today’s lesson?' : 'One quick lesson keeps it going.', pill: 'NOT YET TODAY', pillIcon: 'clock.fill', pillTone: 'glass', caption: 'DAY STREAK', ...blue };
}

/** The card without its scene words (`sceneFor` adds them). */
type CardProps = Omit<OllieWidgetProps, keyof SceneWords> & Partial<SceneWords>;

function cardPropsAt(input: WidgetInput, at: Date): CardProps {
  if (!input.signedIn || !input.path) return signedOutProps();

  const today = dayKey(at);
  const streak = liveStreak(input.streak, input.lastActive, today, input.frozenDays);
  const activeToday = input.lastActive === today;
  const week = weekDots(input.daily, input.lastActive, today, input.streak);
  const dayLog = todayFor(input.daily[today], input.path);

  // A student who has finished every lesson has none left to do, so the day's missions are the questions and the streak.
  const hasLessons = input.hasLessons && !input.resume?.complete;
  const tasks = missionTasks(dayLog, activeToday, hasLessons, { streak, goal: input.goal });
  const open = (id: string) => tasks.find((t) => t.id === id)?.status.kind !== 'done';
  const lessonLeft = hasLessons && tasks.some((t) => t.id === 'lesson') && open('lesson');
  const questionsLeft = open('questions');
  const goalDone = tasks.every((t) => t.status.kind === 'done');
  const missionsDone = tasks.filter((t) => t.status.kind === 'done').length;
  const resume = input.resume;
  const lessonTitle = hasLessons ? resume?.title : undefined;
  // How many of today's questions are still to answer: the real count, not "a few".
  const qStatus = tasks.find((t) => t.id === 'questions')?.status;
  const qLeft = qStatus?.kind === 'progress' ? qStatus.total - qStatus.current : 0;

  // The most useful place to land: the lesson the student is up to, then the day's questions, then the lesson map.
  const resumeUrl = deepLink(resume?.href);
  const url = lessonLeft ? resumeUrl : questionsLeft ? 'boshplus://quiz' : resumeUrl;
  const dayWord = streak === 1 ? 'Day' : 'Days';
  const first = firstName(input.name);
  const name = first.toUpperCase();
  const hello = greetingFor(at.getHours(), name);

  // How far the student is from the next level: the real figure behind the design's "XP until promotion".
  const level = levelFor(input.totalXp);
  const xpToLevel = xpToNext(level) - (input.totalXp - xpAtLevel(level));
  const lessonXp = lessonTitle ? resume?.xp : undefined;

  const isBest = streak >= 3 && streak >= input.longestStreak;
  const captions = (style: StreakStyle) => ({ streakCaption: style === 'flame' && isBest ? 'BEST STREAK' : CAPTIONS[style][0], streakCaptionShort: style === 'flame' && isBest ? 'BEST' : CAPTIONS[style][1] });
  const missions: MissionDot[] = tasks.map((t) => ({
    id: t.id,
    done: t.status.kind === 'done',
    fraction: t.status.kind === 'done' ? 1 : t.status.kind === 'progress' && t.status.total > 0 ? Math.min(1, t.status.current / t.status.total) : 0,
  }));
  // The large card's rows: the same three missions, in words.
  const atRiskNow = streak > 0 && !activeToday && at.getHours() >= EVENING_HOUR;
  const missionRows: MissionRow[] = tasks.map((t) => {
    const done = t.status.kind === 'done';
    // Once today's lesson is done, `resume` already points at the NEXT lesson, so the row does not name it.
    if (t.id === 'lesson') return { id: t.id, icon: 'book.fill', label: !done && lessonTitle ? `Lesson: ${lessonTitle}` : 'Today’s lesson', state: done ? 'DONE' : 'START', done };
    if (t.id === 'questions') {
      const total = t.status.kind === 'progress' ? t.status.total : input.goal;
      const current = t.status.kind === 'progress' ? t.status.current : 0;
      return { id: t.id, icon: 'bolt.fill', label: `Answer ${total} ${total === 1 ? 'question' : 'questions'}`, state: done ? 'DONE' : `${current}/${total}`, done };
    }
    return { id: t.id, icon: 'flame.fill', label: streak > 0 ? 'Keep your streak' : 'Start your streak', state: done ? 'DONE' : atRiskNow ? 'AT RISK' : 'TO DO', done };
  });
  const base = { streak, doneToday: goalDone, week, missionsDone, missionsTotal: tasks.length, missions, missionRows };

  // Done: the green victory card. A streak length worth a cheer gets the celebrating Ollie, and a nearby one is named.
  if (goalDone) {
    const xp = dayLog?.xp ?? 0;
    const milestone = isStreakMilestone(streak);
    const next = nextMilestone(streak);
    const toNext = next ? next - streak : undefined;
    return {
      ...base,
      ...captions('check'),
      mood: 'done',
      tone: 'green',
      pose: milestone ? 'celebrate' : 'trophy',
      eyebrow: milestone ? 'MILESTONE REACHED!' : 'VICTORY ROYALE!',
      eyebrowIcon: milestone ? 'medal.fill' : 'party.popper.fill',
      subtitle: `All ${tasks.length} Daily Missions Crushed!`,
      streakLabel: `✓ ${streak}-Day Streak Secured`,
      streakStyle: 'check',
      cardLabel: xp > 0 ? `+${xp} XP BANKED TODAY` : 'TODAY’S GOAL IS DONE',
      cardTitle: milestone ? `${streak} days strong, ${first === 'scholar' ? 'Scholar' : first}!` : `Great work, ${first === 'scholar' ? 'Scholar' : first}! Ollie salutes you!`,
      cardNote: `Only ${xpToLevel} XP until Level ${level + 1}!`,
      cardNoteIcon: 'trophy.fill',
      cardIcon: 'trophy.fill',
      statusText: 'Streak secured for today',
      cta: 'Bonus Practice',
      ctaIcon: 'bolt.fill',
      url: 'boshplus://practice',
      smallEyebrow: milestone ? 'MILESTONE!' : 'STREAK SAFE!',
      smallEyebrowIcon: milestone ? 'medal.fill' : 'sparkles',
      smallTitle: milestone ? `${streak} days in a row. Well done!` : toNext !== undefined && toNext <= 7 ? `${streak} ${dayWord} secured. ${toNext} more for ${next}!` : `${streak} ${dayWord} secured today. Nice work!`,
      smallCta: 'Daily Hub',
      smallCtaIcon: 'house.fill',
      accessoryTitle: 'Ollie Quest',
      accessoryLine: 'Goal done ✓',
    };
  }

  // What is left to do, for the quest card and the small widget.
  const progress = resume?.progress;
  const lessonLine = resume?.number ? `Lesson ${resume.number}${progress !== undefined ? ` • ${progress}%` : ''}` : progress !== undefined ? `${progress}% of course` : 'Quest ready';
  const quest = lessonLeft && lessonTitle
    ? {
        label: 'CURRENT QUEST',
        title: lessonTitle,
        note: resume?.tip ? clip(resume.tip, 52) : 'Ollie is cheering you on.',
        small: `${clip(lessonTitle, 30)}${resume?.minutes ? `: ${resume.minutes}-min lesson` : ''}${lessonXp ? ` for +${lessonXp} XP` : ''}`,
      }
    : questionsLeft
      ? {
          label: 'TODAY’S QUEST',
          title: `${qLeft} ${qLeft === 1 ? 'question' : 'questions'} left today`,
          note: activeToday ? 'Nice start! Keep the momentum.' : 'A quick round keeps you moving.',
          small: `${qLeft} practice ${qLeft === 1 ? 'question' : 'questions'} left today`,
        }
      : { label: 'NEXT QUEST', title: resume?.title ?? 'Pick a lesson', note: 'Ollie has something new for you.', small: resume?.title ?? 'Pick a lesson' };
  const questBits = {
    cardLabel: quest.label,
    cardTitle: quest.title,
    cardNote: quest.note,
    cardNoteIcon: 'lightbulb.fill' as const,
    smallTitle: quest.small,
    accessoryTitle: 'Ollie Quest',
    accessoryLine: lessonLeft ? lessonLine : questionsLeft ? `${qLeft} questions left` : lessonLine,
    accessoryFraction: lessonLeft && progress !== undefined ? progress / 100 : undefined,
  };
  const subtitle = (lessonLeft && resume?.unit) || (hasLessons ? 'Ollie has a quest for you' : input.track || 'Ollie has a quest for you');
  const xpChip = lessonLeft && lessonXp ? `+${lessonXp} XP` : undefined;

  // A student with no live streak: a fresh, no-pressure start. Nothing pretends they are on "Day 1". One who had a streak before and
  // let it go is welcomed back with their real best to beat, never scolded.
  if (streak === 0) {
    const best = input.longestStreak;
    const lapsed = best > 0;
    // The headline is always the student's own streak, even at 0: the line under it says what to do about it.
    const bestWords = `${best} ${best === 1 ? 'day' : 'days'}`;
    return {
      ...base,
      ...questBits,
      ...captions('muted'),
      mood: 'fresh',
      tone: 'neutral',
      pose: 'reading',
      eyebrow: lapsed ? `WELCOME BACK, ${name}!` : hello.text,
      eyebrowIcon: lapsed ? 'arrow.uturn.backward.circle.fill' : hello.icon,
      subtitle: 'Ollie has a quest for you',
      streakLabel: 'Start',
      streakStyle: 'muted',
      ...(lapsed ? { cardNote: `Your best streak is ${bestWords}. Beat it!`, cardNoteIcon: 'trophy.fill' as const } : {}),
      cta: lapsed ? 'Restart Streak' : 'Begin Journey',
      ctaXp: xpChip,
      ctaIcon: lapsed ? 'flame.fill' : 'sparkles',
      url,
      smallEyebrow: lapsed ? 'WELCOME BACK!' : 'START FRESH!',
      smallEyebrowIcon: lapsed ? 'arrow.uturn.backward.circle.fill' : 'leaf.fill',
      smallCta: lapsed ? 'Restart Streak' : 'Begin Journey',
      smallCtaIcon: lapsed ? 'flame.fill' : 'sparkles',
      smallTitle: lapsed ? `Your best was ${bestWords}. Start a new one!` : 'Every expert starts somewhere.',
    };
  }

  // A streak the student has not kept yet today, in the evening: it really does end at midnight, so say how long is left, kindly.
  if (!activeToday && at.getHours() >= EVENING_HOUR) {
    const h = hoursLeftToday(at);
    const left = h <= 1 ? 'Less than an hour left!' : `${h} hours left today`;
    return {
      ...base,
      ...questBits,
      ...captions('risk'),
      mood: 'atRisk',
      tone: 'orange',
      pose: 'sleepy',
      eyebrow: h <= 1 ? 'LAST CALL FOR YOUR FLAME!' : 'FLAME AT RISK!',
      eyebrowIcon: 'exclamationmark.triangle.fill',
      subtitle: 'A quick session keeps it going',
      streakLabel: `${streak} ${dayWord}`,
      streakStyle: 'risk',
      cardNote: left,
      cardNoteIcon: 'clock.fill',
      cta: 'Save Streak',
      ctaIcon: 'flame.fill',
      url: questionsLeft ? 'boshplus://quiz' : url,
      smallEyebrow: 'FLAME AT RISK!',
      smallEyebrowIcon: 'exclamationmark.triangle.fill',
      smallTitle: `Save your ${streak}-day flame. ${h <= 1 ? 'Under an hour left!' : `${h} hours left.`}`,
      smallCta: 'Save Streak',
      smallCtaIcon: 'flame.fill',
    };
  }

  // Everyone else with a streak: the lavender quest card. Once the student has studied today the streak is safe, and it says so.
  const levelUp = lessonLeft && !!lessonXp && lessonXp >= xpToLevel;
  const style: StreakStyle = activeToday ? 'check' : 'flame';
  // A streak that has just reached a milestone is cheered the moment it happens, not only once the whole goal is done.
  const milestoneNow = activeToday && isStreakMilestone(streak);
  return {
    ...base,
    ...questBits,
    ...captions(style),
    mood: activeToday ? 'inProgress' : 'comeBack',
    tone: 'lavender',
    pose: activeToday ? 'streak' : 'mascot',
    eyebrow: milestoneNow ? 'MILESTONE REACHED!' : hello.text,
    eyebrowIcon: milestoneNow ? 'medal.fill' : hello.icon,
    subtitle,
    streakLabel: `${streak} ${dayWord}`,
    streakStyle: style,
    cta: lessonLeft ? 'Continue Quest' : questionsLeft ? 'Answer Questions' : 'Next Quest',
    ctaXp: xpChip,
    ctaIcon: lessonLeft ? 'play.fill' : 'bolt.fill',
    url,
    smallEyebrow: milestoneNow ? 'MILESTONE!' : levelUp ? 'LEVEL UP READY!' : activeToday ? 'KEEP IT GOING!' : 'QUICK LESSON?',
    smallEyebrowIcon: milestoneNow ? 'medal.fill' : 'bolt.fill',
    smallCta: lessonLeft ? 'Play Lesson' : questionsLeft ? 'Quick Quiz' : 'Continue',
    smallCtaIcon: 'play.fill',
  };
}

export interface TimelineEntry {
  date: Date;
  props: OllieWidgetProps;
}

/**
 * The hours of the day at which the widget changes by itself: the greeting turns over at 5, 12 and 17, and the flame's countdown moves
 * on every hour from 17 to 23. An entry at each full hour keeps "N hours left" exactly right (the hours are counted up, so the number
 * is true for the whole hour until the next entry).
 */
const TURNING_HOURS = [5, 12, 17, 18, 19, 20, 21, 22, 23];

/**
 * The widget's schedule: how it looks now, and how it will look at each of the next few midnights and turning points if the
 * student does nothing. The system swaps the entries in by itself, so a day that ends, a week that moves on, a streak that lapses,
 * the greeting and the evening countdown all show at the right time even when the app is not opened. Opening the app and studying
 * replaces the schedule. An entry that would look exactly like the one before it is left out, so the schedule stays small.
 */
export function widgetTimeline(input: WidgetInput, now: Date, days = 3): TimelineEntry[] {
  const times: Date[] = [now];
  for (let i = 0; i <= days; i += 1) {
    for (const hour of TURNING_HOURS) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, 0, 5);
      if (at > now) times.push(at);
    }
    if (i > 0) times.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, 0, 5));
  }
  const entries: TimelineEntry[] = [];
  let previous = '';
  for (const date of times.sort((a, b) => a.getTime() - b.getTime())) {
    const props = widgetPropsAt(input, date);
    const text = JSON.stringify(props);
    if (text === previous) continue;
    previous = text;
    entries.push({ date, props });
  }
  return entries;
}
