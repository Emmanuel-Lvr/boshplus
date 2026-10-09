import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { getActiveCourse } from '@/content';
import { liveStreak } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useUserStore, type DayLog } from '@/store/user';
import { deepLink, signedOutProps, weekDots, widgetPropsAt, widgetTimeline, type WidgetInput } from '@/widgets/snapshot';
import { readWidgetInput, syncWidget, type WidgetDeps } from '@/widgets/sync';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0);
const LESSON = { title: 'Quadratic Equations', href: { pathname: '/lesson' as const, params: { id: 'lesson-7' } }, progress: 68, minutes: 4, tip: 'A quadratic has at most two roots.', unit: 'Unit 2 • Lesson 3', xp: 40, number: 3 };

const input = (over: Partial<WidgetInput> = {}): WidgetInput => ({
  signedIn: true,
  name: 'Amina Bello',
  path: 'GCE_AL',
  track: 'GCE A/L',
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
// 9 October 2026 is a Friday.
const FRI = '2026-10-09';
const withPath = (questions: number, lessons: number, xp = questions * 10): DayLog => day({ xp, questions, lessons, paths: { GCE_AL: { questions, lessons } } });

describe('widget deep links use the app’s own routes', () => {
  it('turns an app route into a boshplus:// link', () => {
    expect(deepLink({ pathname: '/lesson', params: { id: 'lesson-7' } })).toBe('boshplus://lesson?id=lesson-7');
    expect(deepLink({ pathname: '/quiz', params: { paper: 'p 1' } })).toBe('boshplus://quiz?paper=p%201');
    expect(deepLink({ pathname: '/learn' })).toBe('boshplus://learn');
    expect(deepLink(null)).toBe('boshplus://learn');
  });
});

describe('what the widget says (the states of the Stitch board)', () => {
  it('shows nothing about any student when nobody is signed in or there is no profile yet', () => {
    const p = widgetPropsAt(input({ signedIn: false, streak: 12, lastActive: FRI, name: 'Amina', totalXp: 900 }), at(2026, 10, 9));
    expect(p).toEqual(signedOutProps());
    expect(JSON.stringify(p)).not.toContain('AMINA');
    expect(p).toMatchObject({ streak: 0, url: 'boshplus://', week: [], accessoryTitle: 'BoshPlus' });
    expect(widgetPropsAt(input({ path: null, streak: 5, lastActive: FRI }), at(2026, 10, 9)).mood).toBe('signedOut');
  });

  it('QUEST ON (lavender): the real unit and lesson, course progress, Ollie’s tip and the lesson’s own XP on the button', () => {
    const p = widgetPropsAt(input({ streak: 12, longestStreak: 12, lastActive: '2026-10-08', totalXp: 0 }), at(2026, 10, 9, 9));
    expect(p).toMatchObject({
      mood: 'comeBack',
      tone: 'lavender',
      eyebrow: 'QUEST ON, AMINA! ⚔️',
      subtitle: 'Unit 2 • Lesson 3',
      streakLabel: '12 Days',
      streakStyle: 'flame',
      cardLabel: '👑 CURRENT QUEST • 68% OF COURSE',
      cardTitle: 'Quadratic Equations 📜',
      cardNote: '🦉 A quadratic has at most two roots.',
      ring: 68,
      cta: 'Continue Quest',
      ctaXp: '+40 XP',
      ctaTail: '▶',
      url: 'boshplus://lesson?id=lesson-7',
      smallCta: 'Play Lesson ▶',
      doneToday: false,
    });
  });

  it('shows no XP chip when the lesson has no XP, and the track instead of a unit for a path with no lessons', () => {
    const noXp = widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08', resume: { ...LESSON, xp: undefined } }), at(2026, 10, 9, 9));
    expect(noXp.ctaXp).toBeUndefined();
    const papers = widgetPropsAt(input({ hasLessons: false, streak: 3, lastActive: '2026-10-08', resume: { title: 'Maths · 2024', href: { pathname: '/quiz', params: { paper: 'p1' } }, progress: 0, minutes: 90 } }), at(2026, 10, 9, 9));
    expect(papers.subtitle).toBe('GCE A/L');
    expect(papers.ctaXp).toBeUndefined();
    expect(JSON.stringify(papers)).not.toContain('Maths · 2024');
  });

  it('LEVEL UP READY only when the lesson’s XP really reaches the next level', () => {
    // Level 1 needs 100 XP: 80 XP in is 20 short, and the lesson pays 40.
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08', totalXp: 80 }), at(2026, 10, 9, 9)).smallEyebrow).toBe('⚡ LEVEL UP READY!');
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08', totalXp: 10 }), at(2026, 10, 9, 9)).smallEyebrow).toBe('⚡ QUICK LESSON?');
  });

  it('the small widget names the lesson, its length and its XP', () => {
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).smallTitle).toBe('Quadratic Equations: 4-min lesson for +40 XP');
  });

  it('FLAME AT RISK (orange) in the evening: kind, and true, because the streak ends at midnight', () => {
    const p = widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 18));
    expect(p).toMatchObject({ mood: 'atRisk', tone: 'orange', eyebrow: 'FLAME AT RISK! ⚠️', streakStyle: 'risk', cta: 'Save Streak', ctaTail: '🔥', smallEyebrow: '⚠️ FLAME AT RISK!', smallTitle: 'Save your 12-day flame with one quick lesson!', smallCta: 'Save Streak 🔥', url: 'boshplus://quiz' });
    expect(liveStreak(12, '2026-10-08', FRI)).toBe(12);
    expect(liveStreak(12, '2026-10-08', '2026-10-10')).toBe(0);
    expect(`${p.subtitle} ${p.smallTitle}`).not.toMatch(/shame|fail|lose/i);
  });

  it('studied today but the mission is open: still the quest card, on the lesson', () => {
    const p = widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(3, 0) } }), at(2026, 10, 9, 19));
    expect(p).toMatchObject({ mood: 'inProgress', tone: 'lavender', smallEyebrow: '⚡ KEEP IT GOING!', url: 'boshplus://lesson?id=lesson-7' });
  });

  it('lesson done, questions left: the quest becomes today’s questions and opens the quiz', () => {
    const p = widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(2, 1) } }), at(2026, 10, 9));
    expect(p).toMatchObject({ mood: 'inProgress', cardLabel: '⚡ TODAY’S QUEST', cardTitle: 'Answer today’s questions', url: 'boshplus://quiz', smallTitle: 'A few practice questions' });
    expect(p.ring).toBeUndefined();
    expect(p.ctaXp).toBeUndefined();
  });

  it('VICTORY ROYALE (green): the real XP banked, the real XP to the next level, and no streak freeze or loot', () => {
    // 150 XP in is level 2 (it starts at 100) and needs 150 for level 3: 100 left.
    const p = widgetPropsAt(input({ streak: 12, lastActive: FRI, totalXp: 150, daily: { [FRI]: withPath(10, 1, 250) } }), at(2026, 10, 9));
    expect(p).toMatchObject({
      mood: 'done',
      tone: 'green',
      eyebrow: 'VICTORY ROYALE! 🎉',
      subtitle: 'All 3 Daily Missions Crushed!',
      streakLabel: '✓ 12-Day Streak Secured',
      streakStyle: 'check',
      cardLabel: '🌟 +250 XP BANKED TODAY',
      cardTitle: 'Great work, Amina! Ollie salutes you!',
      cardNote: '🏆 Only 100 XP until Level 3!',
      cardEmoji: '🏆',
      statusText: 'Streak secured for today',
      cta: 'Bonus Practice',
      ctaTail: '⚡',
      url: 'boshplus://practice',
      smallEyebrow: '✨ STREAK SAFE!',
      smallTitle: '12 Days secured today. Nice work!',
      smallCta: 'Daily Hub 🚀',
      doneToday: true,
    });
    expect(JSON.stringify(p)).not.toMatch(/freeze|chest|loot|spin|2x|boss|gem/i);
  });

  it('fresh start (purple): no streak, never "Day 1" and never a scolding', () => {
    const fresh = widgetPropsAt(input(), at(2026, 10, 9));
    expect(fresh).toMatchObject({ mood: 'fresh', tone: 'neutral', streak: 0, streakLabel: 'Start', streakStyle: 'muted', cta: 'Begin Journey', ctaTail: '✨', smallEyebrow: 'START FRESH!', smallTitle: 'Every expert starts somewhere.' });
    expect(JSON.stringify(fresh)).not.toContain('Day 1');
    expect(widgetPropsAt(input({ streak: 9, longestStreak: 9, lastActive: '2026-10-05' }), at(2026, 10, 9))).toMatchObject({ mood: 'fresh', streak: 0 });
    expect(widgetPropsAt(input(), at(2026, 10, 9, 20)).mood).toBe('fresh');
  });

  it('never promises something the app cannot do: no boost, freeze, chest, wheel or arena in any state', () => {
    const states = [
      widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)),
      widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 18)),
      widgetPropsAt(input({ streak: 12, lastActive: FRI, daily: { [FRI]: withPath(10, 1) } }), at(2026, 10, 9)),
      widgetPropsAt(input(), at(2026, 10, 9)),
      signedOutProps(),
    ];
    for (const p of states) expect(JSON.stringify(p)).not.toMatch(/freeze|chest|loot|spin|2x|boss|arena|mystery|crate/i);
  });

  it('the lock-screen gadgets carry the real quest: lesson number and progress, and a bar for the progress', () => {
    const p = widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 9));
    expect(p).toMatchObject({ accessoryTitle: 'Ollie Quest', accessoryLine: 'Lesson 3 • 68%', accessoryFraction: 0.68 });
    expect(widgetPropsAt(input({ streak: 12, lastActive: FRI, daily: { [FRI]: withPath(10, 1) } }), at(2026, 10, 9)).accessoryLine).toBe('Goal done ✓');
    expect(widgetPropsAt(input({ streak: 3, lastActive: FRI, daily: { [FRI]: withPath(2, 1) } }), at(2026, 10, 9)).accessoryFraction).toBeUndefined();
  });

  it('greets by first name, and by "scholar" when the student has not given one', () => {
    expect(widgetPropsAt(input({ streak: 1, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).eyebrow).toBe('QUEST ON, AMINA! ⚔️');
    expect(widgetPropsAt(input({ name: 'Student', streak: 1, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).eyebrow).toBe('QUEST ON, SCHOLAR! ⚔️');
  });

  it('says "1 Day" for a one-day streak', () => {
    expect(widgetPropsAt(input({ streak: 1, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).streakLabel).toBe('1 Day');
  });
});

describe('the seven-day strip', () => {
  it('marks only days with real activity, today last', () => {
    const daily = { '2026-10-07': day(), '2026-10-09': day(), '2026-10-03': day() };
    const dots = weekDots(daily, '2026-10-09', '2026-10-09');
    expect(dots).toHaveLength(7);
    expect(dots.map((d) => d.on)).toEqual([true, false, false, false, true, false, true]);
    expect(dots[6].today).toBe(true);
  });
  it('does not show today as studied when the last activity was yesterday', () => {
    expect(weekDots({}, '2026-10-08', '2026-10-09')[6].on).toBe(false);
  });
});

describe('the schedule moves on by itself when the student does nothing', () => {
  it('goes through the evening nudge and the midnights: a streak survives one missed day, then lapses', () => {
    const entries = widgetTimeline(input({ streak: 5, longestStreak: 5, lastActive: '2026-10-09', daily: { '2026-10-09': withPath(10, 1) } }), at(2026, 10, 9, 20));
    expect(entries.map((e) => `${e.date.getDate()} ${String(e.date.getHours()).padStart(2, '0')}h ${e.props.mood}`)).toEqual([
      '9 20h done',
      '10 00h comeBack',
      '10 17h atRisk',
      '11 00h fresh',
      '11 17h fresh',
      '12 00h fresh',
      '12 17h fresh',
    ]);
    expect(entries.map((e) => e.props.streak)).toEqual([5, 5, 5, 0, 0, 0, 0]);
    expect(entries.every((e, i) => i === 0 || e.date > entries[i - 1].date)).toBe(true);
  });

  it('puts today’s evening in the schedule when it is still to come', () => {
    const entries = widgetTimeline(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 9));
    expect(entries.slice(0, 3).map((e) => e.props.mood)).toEqual(['comeBack', 'atRisk', 'fresh']);
    expect(entries[1].date.getHours()).toBe(17);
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
    const prepareImage = jest.fn<WidgetDeps['prepareImage']>(async (pose, dir) => `${dir}ollie-${pose}.png`);
    const d: WidgetDeps = { update, directory: 'file:///group/ExpoWidgets/', prepareImage, now: () => at(2026, 10, 9), ...over };
    return { d, update, prepareImage };
  };

  it('sends every entry with Ollie’s picture, and copies each pose once', async () => {
    const { d, update, prepareImage } = deps();
    await syncWidget(d);
    const sent = update.mock.calls[0][0];
    expect(sent.length).toBeGreaterThan(3);
    expect(sent[0].props.image).toBe('file:///group/ExpoWidgets/ollie-mascot.png');
    expect(sent[0].props.streak).toBe(2);
    expect(prepareImage.mock.calls.map((c) => c[0]).sort()).toEqual([...new Set(sent.map((e) => e.props.pose))].sort());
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
