import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

import { getActiveCourse } from '@/content';
import { liveStreak } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useUserStore, type DayLog } from '@/store/user';
import { deepLink, signedOutProps, weekDays, widgetPropsAt, widgetTimeline, type WidgetInput } from '@/widgets/snapshot';
import { readWidgetInput, syncWidget, type WidgetDeps } from '@/widgets/sync';
import { widgetTokens } from '@/widgets/tokens';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0);
const LESSON = { title: 'Quadratic Equations', href: { pathname: '/lesson' as const, params: { id: 'lesson-7' } } };

const input = (over: Partial<WidgetInput> = {}): WidgetInput => ({
  signedIn: true,
  name: 'Amina Bello',
  path: 'GCE_AL',
  totalXp: 0,
  streak: 0,
  longestStreak: 0,
  lastActive: null,
  daily: {},
  goal: 10,
  hasLessons: true,
  resume: LESSON,
  ...over,
});
const day = (over: Partial<DayLog> = {}): DayLog => ({ xp: 0, questions: 0, lessons: 0, paths: {}, ...over });
const withPath = (questions: number, lessons: number, xp = questions * 10): DayLog => day({ xp, questions, lessons, paths: { GCE_AL: { questions, lessons } } });

// 9 October 2026 is a Friday: the week runs Monday 5th to Sunday 11th.
const FRI = '2026-10-09';

describe('widget deep links use the app’s own routes', () => {
  it('turns an app route into a boshplus:// link', () => {
    expect(deepLink({ pathname: '/lesson', params: { id: 'lesson-7' } })).toBe('boshplus://lesson?id=lesson-7');
    expect(deepLink({ pathname: '/quiz', params: { paper: 'p 1' } })).toBe('boshplus://quiz?paper=p%201');
    expect(deepLink({ pathname: '/learn' })).toBe('boshplus://learn');
    expect(deepLink(null)).toBe('boshplus://learn');
  });

  it('gives each tap target its own destination: streak and week open progress, Ollie opens the tutor, the widget opens the mission', () => {
    const p = widgetPropsAt(input({ streak: 7, lastActive: '2026-10-08' }), at(2026, 10, 9, 9));
    expect(p).toMatchObject({ streakUrl: 'boshplus://profile', activityUrl: 'boshplus://profile', tutorUrl: 'boshplus://tutor', url: 'boshplus://lesson?id=lesson-7' });
  });
});

describe('the week strip', () => {
  it('is the calendar week, Monday first: days studied, today, days still to come', () => {
    const daily = { '2026-10-05': day(), '2026-10-07': day(), '2026-10-08': day() };
    const w = weekDays(daily, '2026-10-08', FRI);
    expect(w.map((d) => d.d).join('')).toBe('MTWTFSS');
    expect(w.map((d) => d.done)).toEqual([true, false, true, true, false, false, false]);
    expect(w.map((d) => d.today)).toEqual([false, false, false, false, true, false, false]);
    expect(w.map((d) => d.future)).toEqual([false, false, false, false, false, true, true]);
    expect(w[0].label).toBe('Monday, studied');
    expect(w[4].label).toBe('Friday, today, not yet');
    expect(w[5].label).toBe('Saturday, to come');
  });

  it('marks today as studied only when the last activity was today', () => {
    expect(weekDays({}, '2026-10-08', FRI)[4].done).toBe(false);
    expect(weekDays({}, FRI, FRI)[4].done).toBe(true);
  });

  it('starts on Monday even when today is a Sunday or a Monday', () => {
    const sunday = weekDays({}, null, '2026-10-11');
    expect(sunday.map((d) => d.today)).toEqual([false, false, false, false, false, false, true]);
    const monday = weekDays({}, null, '2026-10-05');
    expect(monday.map((d) => d.today)).toEqual([true, false, false, false, false, false, false]);
    expect(monday.slice(1).every((d) => d.future)).toBe(true);
  });
});

describe('what the widgets say', () => {
  it('shows nothing about any student when nobody is signed in or there is no profile yet', () => {
    const p = widgetPropsAt(input({ signedIn: false, streak: 12, lastActive: FRI, name: 'Amina', totalXp: 900 }), at(2026, 10, 9));
    expect(p).toEqual(signedOutProps());
    expect(p).toMatchObject({ mood: 'signedOut', pose: 'peeking', streak: 0, hasStreak: false, url: 'boshplus://', week: [] });
    expect(p.mission).toBeUndefined();
    expect(p.level).toBeUndefined();
    expect(JSON.stringify(p)).not.toContain('Amina');
    expect(widgetPropsAt(input({ path: null, streak: 5, lastActive: FRI }), at(2026, 10, 9)).mood).toBe('signedOut');
  });

  it('a streak not yet kept today (morning): Ollie encourages the student back, with the real streak', () => {
    const p = widgetPropsAt(input({ streak: 7, longestStreak: 7, lastActive: '2026-10-08' }), at(2026, 10, 9, 9));
    expect(p).toMatchObject({ mood: 'comeBack', pose: 'encouraging', streak: 7, streakWord: 'days', hasStreak: true, headline: 'Keep going, Scholar!', smallPhrase: 'Your streak awaits', doneToday: false });
  });

  it('the same streak in the evening: Ollie has a lightbulb idea, kindly, and it is true that the streak ends at midnight', () => {
    const p = widgetPropsAt(input({ streak: 7, lastActive: '2026-10-08' }), at(2026, 10, 9, 18));
    expect(p).toMatchObject({ mood: 'atRisk', pose: 'thinking', smallPhrase: 'One lesson keeps it alive', url: 'boshplus://quiz' });
    expect(liveStreak(7, '2026-10-08', FRI)).toBe(7);
    expect(liveStreak(7, '2026-10-08', '2026-10-10')).toBe(0);
    expect(`${p.headline} ${p.message} ${p.footer}`).not.toMatch(/lose|lost|fail|shame|miss/i);
  });

  it('studied today but the mission is open: Ollie studies, and the widget opens the lesson', () => {
    const p = widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(3, 0) } }), at(2026, 10, 9, 19));
    expect(p).toMatchObject({ mood: 'inProgress', pose: 'studying', smallPhrase: 'Keep it going!', url: 'boshplus://lesson?id=lesson-7' });
  });

  it('lesson done, questions left: the widget opens the quiz', () => {
    expect(widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(2, 1) } }), at(2026, 10, 9)).url).toBe('boshplus://quiz');
  });

  it('goal complete: Ollie celebrates, the streak is secured, and the widget opens practice', () => {
    const p = widgetPropsAt(input({ streak: 12, lastActive: FRI, daily: { [FRI]: withPath(10, 1) } }), at(2026, 10, 9));
    expect(p).toMatchObject({ mood: 'done', pose: 'celebrating', headline: 'Streak secured, Scholar!', smallPhrase: 'Streak secured!', doneToday: true, url: 'boshplus://practice' });
  });

  it('a record day (more XP than any earlier day, once there are a few to compare with) is a personal best', () => {
    const earlier = { '2026-10-05': withPath(5, 0, 50), '2026-10-06': withPath(6, 0, 60), '2026-10-07': withPath(5, 0, 80) };
    const best = widgetPropsAt(input({ streak: 5, lastActive: FRI, daily: { ...earlier, [FRI]: withPath(10, 1, 120) } }), at(2026, 10, 9));
    expect(best).toMatchObject({ mood: 'personalBest', pose: 'trophy', headline: 'New personal best!', xpToday: 120 });
    // Not a record: an earlier day was bigger.
    const notBest = widgetPropsAt(input({ streak: 5, lastActive: FRI, daily: { ...earlier, [FRI]: withPath(10, 1, 70) } }), at(2026, 10, 9));
    expect(notBest.mood).toBe('done');
    // Not a record on day one: there is nothing yet to beat.
    expect(widgetPropsAt(input({ streak: 1, lastActive: FRI, daily: { [FRI]: withPath(10, 1, 200) } }), at(2026, 10, 9)).mood).toBe('done');
  });

  it('no streak: a gentle start, never a pretend number', () => {
    const fresh = widgetPropsAt(input(), at(2026, 10, 9));
    expect(fresh).toMatchObject({ mood: 'fresh', pose: 'cheering', streak: 0, hasStreak: false, smallPhrase: 'Start your streak!' });
    // A streak that lapsed: Ollie rests, and the number is the app's own live streak, which is 0.
    expect(widgetPropsAt(input({ streak: 9, longestStreak: 9, lastActive: '2026-10-05' }), at(2026, 10, 9))).toMatchObject({ mood: 'lapsed', pose: 'sleeping', streak: 0, hasStreak: false, smallPhrase: 'Light a new flame!' });
    // And it stays gentle in the evening: there is no streak to lose.
    expect(widgetPropsAt(input(), at(2026, 10, 9, 20)).mood).toBe('fresh');
  });

  it('says "day" for a one-day streak and "days" for the rest', () => {
    expect(widgetPropsAt(input({ streak: 1, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).streakWord).toBe('day');
    expect(widgetPropsAt(input({ streak: 2, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).streakWord).toBe('days');
  });

  it('keeps the same message all day and changes it from day to day', () => {
    const a = widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 8)).message;
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 15)).message).toBe(a);
    const seen = new Set([9, 10, 11, 12].map((d) => widgetPropsAt(input({ streak: 3, lastActive: `2026-10-0${d - 1}`.replace('2026-10-010', '2026-10-09') }), at(2026, 10, d, 9)).message));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('the footer is a different line from the message', () => {
    const p = widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 9));
    expect(p.footer).not.toBe(p.message);
  });
});

describe('the mission and the level are the student’s real figures', () => {
  it('shows questions answered today against the student’s own goal', () => {
    const p = widgetPropsAt(input({ streak: 3, lastActive: FRI, daily: { [FRI]: withPath(6, 0) } }), at(2026, 10, 9));
    expect(p.mission).toEqual({ title: 'Complete 10 questions today', done: 6, goal: 10, status: '6/10 questions completed', fraction: 0.6 });
  });

  it('counts only the active path’s questions, and never goes past the goal', () => {
    const other = day({ xp: 500, questions: 40, paths: { HND: { questions: 40, lessons: 0 } } });
    expect(widgetPropsAt(input({ streak: 3, lastActive: FRI, daily: { [FRI]: other } }), at(2026, 10, 9)).mission?.done).toBe(0);
    expect(widgetPropsAt(input({ streak: 3, lastActive: FRI, daily: { [FRI]: withPath(25, 1) } }), at(2026, 10, 9)).mission?.done).toBe(10);
  });

  it('shows 0 of the goal before the student has started, and no mission at all when there is no goal', () => {
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).mission).toMatchObject({ done: 0, status: '0/10 questions completed', fraction: 0 });
    expect(widgetPropsAt(input({ goal: 0 }), at(2026, 10, 9)).mission).toBeUndefined();
  });

  it('shows the level from the student’s total XP, and the day’s XP only when there is some', () => {
    expect(widgetPropsAt(input({ totalXp: 0 }), at(2026, 10, 9)).level).toBe(1);
    expect(widgetPropsAt(input({ totalXp: 350 }), at(2026, 10, 9)).level).toBe(3);
    expect(widgetPropsAt(input({ streak: 1, lastActive: FRI, daily: { [FRI]: withPath(3, 0) } }), at(2026, 10, 9)).xpToday).toBe(30);
    expect(widgetPropsAt(input(), at(2026, 10, 9)).xpToday).toBeUndefined();
  });
});

describe('the schedule moves on by itself when the student does nothing', () => {
  it('goes through the evening nudge and the midnights: a streak survives one missed day, then lapses', () => {
    const entries = widgetTimeline(input({ streak: 5, longestStreak: 5, lastActive: FRI, daily: { [FRI]: withPath(10, 1) } }), at(2026, 10, 9, 20));
    expect(entries.map((e) => `${e.date.getDate()} ${String(e.date.getHours()).padStart(2, '0')}h ${e.props.mood}`)).toEqual([
      '9 20h done',
      '10 00h comeBack',
      '10 17h atRisk',
      '11 00h lapsed',
      '11 17h lapsed',
      '12 00h lapsed',
      '12 17h lapsed',
    ]);
    expect(entries.map((e) => e.props.streak)).toEqual([5, 5, 5, 0, 0, 0, 0]);
    expect(entries.every((e, i) => i === 0 || e.date > entries[i - 1].date)).toBe(true);
  });

  it('puts today’s evening in the schedule when it is still to come, and moves the week on at midnight', () => {
    const entries = widgetTimeline(input({ streak: 3, longestStreak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 9));
    expect(entries.slice(0, 3).map((e) => e.props.mood)).toEqual(['comeBack', 'atRisk', 'lapsed']);
    expect(entries[1].date.getHours()).toBe(17);
    // Friday's strip has Friday as today; Saturday's has Saturday.
    expect(entries[0].props.week.findIndex((d) => d.today)).toBe(4);
    expect(entries[2].props.week.findIndex((d) => d.today)).toBe(5);
  });
});

describe('the colours in the tokens are the colours in the widget', () => {
  const source = readFileSync(join(__dirname, '../widgets/OllieWidget.tsx'), 'utf8').toUpperCase();
  it.each(Object.entries(widgetTokens.color))('%s %s appears in OllieWidget.tsx', (_name, hex) => {
    expect(source).toContain(hex.toUpperCase());
  });
  it('uses only the brand palette for its solid colours', () => {
    const palette = new Set(Object.values(widgetTokens.color).map((c) => c.toUpperCase()));
    const used = new Set(source.match(/#[0-9A-F]{6}(?![0-9A-F])/g) ?? []);
    const stray = [...used].filter((c) => !palette.has(c));
    expect(stray).toEqual([]);
  });
});

describe('the widget reads the app’s own streak', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useUserStore.setState({ name: 'Amina', streak: 0, longestStreak: 0, lastActive: null, daily: {}, lessonsDone: [], totalXp: 0, scores: {}, pathStats: {} });
    useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] }, epoch: 1 });
    useSessionStore.setState({ signedIn: true });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const widgetNow = () => widgetPropsAt(readWidgetInput(), new Date());

  it('opening the app does nothing; one qualifying activity starts the streak; more the same day add nothing', () => {
    jest.setSystemTime(at(2026, 10, 9));
    expect(widgetNow().streak).toBe(0);
    const course = getActiveCourse('GCE_AL', ['al-math'])!;
    const lessonId = course.units[0].lessons[0].id;
    useUserStore.getState().completeLesson(lessonId, 20, 'GCE_AL');
    expect(widgetNow().streak).toBe(1);
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 30, answered: 3, correct: 3, source: 'quiz' });
    useUserStore.getState().completeLesson(lessonId, 20, 'GCE_AL');
    expect(widgetNow().streak).toBe(1);
    expect(useUserStore.getState().streak).toBe(1);

    jest.setSystemTime(at(2026, 10, 10));
    expect(widgetNow().streak).toBe(liveStreak(1, '2026-10-09', '2026-10-10'));
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 10, answered: 1, correct: 1, source: 'quiz' });
    expect(widgetNow()).toMatchObject({ streak: 2, doneToday: false, mood: 'inProgress' });
  });

  it('the next lesson it opens is the one the app would open', () => {
    jest.setSystemTime(at(2026, 10, 9));
    const course = getActiveCourse('GCE_AL', ['al-math'])!;
    const first = course.units[0].lessons[0];
    expect(widgetNow().url).toBe(`boshplus://lesson?id=${first.id}`);
    useUserStore.getState().completeLesson(first.id, 20, 'GCE_AL');
    expect(widgetNow().url).not.toBe(`boshplus://lesson?id=${first.id}`);
  });

  it('signing out hides the student at once', () => {
    jest.setSystemTime(at(2026, 10, 9));
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 10, answered: 1, correct: 1, source: 'quiz' });
    expect(widgetNow().streak).toBe(1);
    useSessionStore.setState({ signedIn: false });
    expect(widgetNow()).toEqual(signedOutProps());
  });
});

describe('sending the schedule to the widget', () => {
  beforeEach(() => {
    useUserStore.setState({ name: 'Amina', streak: 2, longestStreak: 2, lastActive: '2026-10-08', daily: {}, lessonsDone: [] });
    useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] }, epoch: 1 });
    useSessionStore.setState({ signedIn: true });
  });

  const deps = (over: Partial<WidgetDeps> = {}) => {
    const update = jest.fn<WidgetDeps['update']>();
    const prepareImage = jest.fn<WidgetDeps['prepareImage']>(async (pose, dir) => `${dir}${pose}.png`);
    const d: WidgetDeps = { update, directory: 'file:///group/ExpoWidgets/', prepareImage, now: () => at(2026, 10, 9), ...over };
    return { d, update, prepareImage };
  };

  it('sends every entry with Ollie’s picture and the logo, and copies each picture once', async () => {
    const { d, update, prepareImage } = deps();
    await syncWidget(d);
    const sent = update.mock.calls[0][0];
    expect(sent.length).toBeGreaterThan(3);
    expect(sent[0].props.logo).toBe('file:///group/ExpoWidgets/logo.png');
    expect(sent[0].props.image).toBe('file:///group/ExpoWidgets/encouraging.png');
    expect(sent[0].props.streak).toBe(2);
    expect(prepareImage.mock.calls.map((c) => c[0]).sort()).toEqual([...new Set([...sent.map((e) => e.props.pose), 'logo'])].sort());
  });

  it('still updates, without a picture, when the phone cannot share files with the widget', async () => {
    const { d, update, prepareImage } = deps({ directory: '' });
    await syncWidget(d);
    expect(prepareImage).not.toHaveBeenCalled();
    expect(update.mock.calls[0][0][0].props.image).toBeUndefined();
  });

  it('never throws when the native side fails', async () => {
    const { d } = deps({ update: () => { throw new Error('boom'); } });
    await expect(syncWidget(d)).resolves.toBeUndefined();
  });
});
