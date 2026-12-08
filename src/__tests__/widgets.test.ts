import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { getActiveCourse } from '@/content';
import { liveStreak } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useUserStore, type DayLog } from '@/store/user';
import { cardPixels, fitToCard } from '@/widgets/images';
import { deepLink, signedOutProps, weekDots, widgetPropsAt, widgetTimeline, type WidgetInput } from '@/widgets/snapshot';
import { nativeWidgetDeps, readWidgetInput, startWidgets, syncWidget, type WidgetDeps } from '@/widgets/sync';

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
      eyebrow: 'GOOD MORNING, AMINA!',
      eyebrowIcon: 'sunrise.fill',
      subtitle: 'Unit 2 • Lesson 3',
      streakLabel: '12 Days',
      streakStyle: 'flame',
      streakCaption: 'BEST STREAK',
      missionsDone: 0,
      missionsTotal: 3,
      cardLabel: 'CURRENT QUEST',
      cardTitle: 'Quadratic Equations',
      cardNote: 'A quadratic has at most two roots.',
      cta: 'Continue Quest',
      ctaXp: '+40 XP',
      ctaIcon: 'play.fill',
      url: 'boshplus://lesson?id=lesson-7',
      smallCta: 'Play Lesson',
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
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08', totalXp: 80 }), at(2026, 10, 9, 9)).smallEyebrow).toBe('LEVEL UP READY!');
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08', totalXp: 10 }), at(2026, 10, 9, 9)).smallEyebrow).toBe('QUICK LESSON?');
  });

  it('the small widget names the lesson, its length and its XP', () => {
    expect(widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).smallTitle).toBe('Quadratic Equations: 4-min lesson for +40 XP');
  });

  it('FLAME AT RISK (orange) in the evening: kind, and true, because the streak ends at midnight', () => {
    const p = widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 18));
    expect(p).toMatchObject({ mood: 'atRisk', tone: 'orange', eyebrow: 'FLAME AT RISK!', streakStyle: 'risk', cta: 'Save Streak', ctaIcon: 'flame.fill', smallEyebrow: 'FLAME AT RISK!', smallTitle: 'Save your 12-day flame. 6 hours left.', smallCta: 'Save Streak', url: 'boshplus://quiz' });
    expect(p).toMatchObject({ cardNote: '6 hours left today', cardNoteIcon: 'clock.fill', streakCaption: 'AT RISK' });
    expect(widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 21)).cardNote).toBe('3 hours left today');
    expect(widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), new Date(2026, 9, 9, 23, 0, 5))).toMatchObject({ cardNote: 'Less than an hour left!', eyebrow: 'LAST CALL FOR YOUR FLAME!' });
    expect(liveStreak(12, '2026-10-08', FRI)).toBe(12);
    expect(liveStreak(12, '2026-10-08', '2026-10-10')).toBe(0);
    expect(`${p.subtitle} ${p.smallTitle}`).not.toMatch(/shame|fail|lose/i);
  });

  it('studied today but the mission is open: still the quest card, on the lesson', () => {
    const p = widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(3, 0) } }), at(2026, 10, 9, 19));
    expect(p).toMatchObject({ mood: 'inProgress', tone: 'lavender', smallEyebrow: 'KEEP IT GOING!', url: 'boshplus://lesson?id=lesson-7' });
  });

  it('lesson done, questions left: the quest becomes today’s questions and opens the quiz', () => {
    const p = widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(2, 1) } }), at(2026, 10, 9));
    expect(p).toMatchObject({ mood: 'inProgress', cardLabel: 'TODAY’S QUEST', cardTitle: '8 questions left today', cta: 'Answer Questions', url: 'boshplus://quiz', smallTitle: '8 practice questions left today', smallCta: 'Quick Quiz', missionsDone: 2, missionsTotal: 3 });
    expect(p.ctaXp).toBeUndefined();
  });

  it('VICTORY ROYALE (green): the real XP banked, the real XP to the next level, and no streak freeze or loot', () => {
    // 150 XP in is level 2 (it starts at 100) and needs 150 for level 3: 100 left.
    const p = widgetPropsAt(input({ streak: 12, lastActive: FRI, totalXp: 150, daily: { [FRI]: withPath(10, 1, 250) } }), at(2026, 10, 9));
    expect(p).toMatchObject({
      mood: 'done',
      tone: 'green',
      eyebrow: 'VICTORY ROYALE!',
      subtitle: 'All 3 Daily Missions Crushed!',
      streakLabel: '✓ 12-Day Streak Secured',
      streakStyle: 'check',
      streakCaption: 'SAFE TODAY',
      missionsDone: 3,
      missionsTotal: 3,
      cardLabel: '+250 XP BANKED TODAY',
      cardTitle: 'Great work, Amina! Ollie salutes you!',
      cardNote: 'Only 100 XP until Level 3!',
      cardIcon: 'trophy.fill',
      statusText: 'Streak secured for today',
      cta: 'Bonus Practice',
      ctaIcon: 'bolt.fill',
      url: 'boshplus://practice',
      smallEyebrow: 'STREAK SAFE!',
      smallTitle: '12 Days secured. 3 more for 15!',
      smallCta: 'Daily Hub',
      doneToday: true,
    });
    expect(JSON.stringify(p)).not.toMatch(/freeze|chest|loot|spin|2x|boss|gem/i);
  });

  it('fresh start (purple): no streak, never "Day 1" and never a scolding', () => {
    const fresh = widgetPropsAt(input(), at(2026, 10, 9));
    expect(fresh).toMatchObject({ mood: 'fresh', tone: 'neutral', streak: 0, streakLabel: 'Start', streakStyle: 'muted', cta: 'Begin Journey', ctaIcon: 'sparkles', smallEyebrow: 'START FRESH!', smallTitle: 'Every expert starts somewhere.' });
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
    expect(widgetPropsAt(input({ streak: 1, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).eyebrow).toBe('GOOD MORNING, AMINA!');
    expect(widgetPropsAt(input({ name: 'Student', streak: 1, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).eyebrow).toBe('GOOD MORNING, SCHOLAR!');
  });

  it('says "1 Day" for a one-day streak', () => {
    expect(widgetPropsAt(input({ streak: 1, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).streakLabel).toBe('1 Day');
  });
});

describe('the widget uses real icons, never emoji', () => {
  it('has no emoji in any text of any state', () => {
    const states = [
      widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)),
      widgetPropsAt(input({ streak: 12, lastActive: '2026-10-08' }), at(2026, 10, 9, 18)),
      widgetPropsAt(input({ streak: 12, lastActive: FRI, daily: { [FRI]: withPath(10, 1) } }), at(2026, 10, 9)),
      widgetPropsAt(input(), at(2026, 10, 9)),
      signedOutProps(),
    ];
    for (const p of states) expect(JSON.stringify(p)).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('the three missions', () => {
  it('lists the lesson, the questions and the streak, with how far each one is', () => {
    const p = widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(4, 0) } }), at(2026, 10, 9, 14));
    expect(p.missions).toEqual([
      { id: 'lesson', done: false, fraction: 0 },
      { id: 'questions', done: false, fraction: 0.4 },
      { id: 'streak', done: true, fraction: 1 },
    ]);
    expect(p).toMatchObject({ missionsDone: 1, missionsTotal: 3 });
  });
  it('is all done on the victory card, has no lesson for a path without lessons, and is empty when signed out', () => {
    expect(widgetPropsAt(input({ streak: 12, lastActive: FRI, daily: { [FRI]: withPath(10, 1) } }), at(2026, 10, 9)).missions.every((m) => m.done)).toBe(true);
    expect(widgetPropsAt(input({ hasLessons: false, streak: 2, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).missions.map((m) => m.id)).toEqual(['questions', 'streak']);
    expect(signedOutProps().missions).toEqual([]);
  });
});

describe('the week strip', () => {
  it('is the calendar week, M T W T F S S, with today marked and only real activity shown', () => {
    // 9 October 2026 is a Friday: Monday is the 5th.
    const daily = { '2026-10-05': day(), '2026-10-07': day(), '2026-10-03': day() };
    const dots = weekDots(daily, '2026-10-09', '2026-10-09');
    expect(dots.map((d) => d.d).join('')).toBe('MTWTFSS');
    expect(dots.map((d) => d.on)).toEqual([true, false, true, false, true, false, false]);
    expect(dots.map((d) => d.today)).toEqual([false, false, false, false, true, false, false]);
  });
  it('does not show today as studied when the last activity was yesterday, and never shows days to come', () => {
    const dots = weekDots({ '2026-10-10': day() }, '2026-10-08', '2026-10-09');
    expect(dots[4].on).toBe(false);
    expect(dots[5].on).toBe(false);
  });
  it('never contradicts the streak: days inside it count as studied even when their log is gone', () => {
    // A 4-day streak ending today (Friday) covers Tuesday to Friday, but only Friday has a log.
    const dots = weekDots({}, '2026-10-09', '2026-10-09', 4);
    expect(dots.map((d) => d.on)).toEqual([false, true, true, true, true, false, false]);
    // Without a streak, only the logs count.
    expect(weekDots({}, '2026-10-09', '2026-10-09').map((d) => d.on)).toEqual([false, false, false, false, true, false, false]);
  });
  it('starts a new week on Monday, and on a Sunday still ends the same week', () => {
    expect(weekDots({ '2026-10-11': day() }, '2026-10-12', '2026-10-12').map((d) => d.today)).toEqual([true, false, false, false, false, false, false]);
    expect(weekDots({}, null, '2026-10-11').map((d) => d.today)).toEqual([false, false, false, false, false, false, true]);
  });
});

describe('the schedule moves on by itself when the student does nothing', () => {
  it('goes through the turning points and the midnights: a streak survives one missed day, then lapses', () => {
    const entries = widgetTimeline(input({ streak: 5, longestStreak: 5, lastActive: '2026-10-09', daily: { '2026-10-09': withPath(10, 1) } }), at(2026, 10, 9, 20));
    const names = entries.map((e) => `${e.date.getDate()} ${String(e.date.getHours()).padStart(2, '0')}h ${e.props.mood}`);
    // The evening hours of a finished day look the same, so they are left out; the new day and its morning are not.
    expect(names.slice(0, 5)).toEqual(['9 20h done', '10 00h comeBack', '10 05h comeBack', '10 12h comeBack', '10 17h atRisk']);
    expect(names).toContain('11 00h fresh');
    const byDay = (d: number) => entries.filter((e) => e.date.getDate() === d).map((e) => e.props.streak);
    expect(byDay(10).every((n) => n === 5)).toBe(true);
    expect(byDay(11).every((n) => n === 0)).toBe(true);
    expect(entries.every((e, i) => i === 0 || e.date > entries[i - 1].date)).toBe(true);
    expect(entries.every((e, i) => i === 0 || JSON.stringify(e.props) !== JSON.stringify(entries[i - 1].props))).toBe(true);
  });

  it('counts the evening down hour by hour, so "N hours left" is never stale, and turns the greeting over through the day', () => {
    const entries = widgetTimeline(input({ streak: 3, lastActive: '2026-10-08' }), at(2026, 10, 9, 9));
    const today = entries.filter((e) => e.date.getDate() === 9);
    expect(today.map((e) => `${e.date.getHours()}h ${e.props.mood}`)).toEqual(['9h comeBack', '12h comeBack', '17h atRisk', '18h atRisk', '19h atRisk', '20h atRisk', '21h atRisk', '22h atRisk', '23h atRisk']);
    expect(today.slice(0, 3).map((e) => e.props.eyebrow)).toEqual(['GOOD MORNING, AMINA!', 'GOOD AFTERNOON, AMINA!', 'FLAME AT RISK!']);
    expect(today.slice(2).map((e) => e.props.cardNote)).toEqual(['7 hours left today', '6 hours left today', '5 hours left today', '4 hours left today', '3 hours left today', '2 hours left today', 'Less than an hour left!']);
    // At any minute inside an hour the countdown a fresh sync would give is the one the schedule already shows.
    for (const [h, m] of [[17, 1], [18, 59], [20, 30], [22, 59]]) {
      const live = widgetPropsAt(input({ streak: 3, lastActive: '2026-10-08' }), new Date(2026, 9, 9, h, m)).cardNote;
      const scheduled = [...today].reverse().find((e) => e.date <= new Date(2026, 9, 9, h, m))!.props.cardNote;
      expect(scheduled).toBe(live);
    }
  });
});

describe('moments the widget used to miss', () => {
  it('welcomes back a student whose streak lapsed, naming their real best, and never scolds', () => {
    const p = widgetPropsAt(input({ streak: 9, longestStreak: 21, lastActive: '2026-10-05' }), at(2026, 10, 9, 9));
    expect(p).toMatchObject({ mood: 'fresh', streak: 0, eyebrow: 'WELCOME BACK, AMINA!', cardNote: 'Your best streak is 21 days. Beat it!', cta: 'Restart Streak', smallEyebrow: 'WELCOME BACK!', smallTitle: 'Your best was 21 days. Start a new one!' });
    expect(JSON.stringify(p)).not.toMatch(/shame|fail|lost|lose|broke/i);
    expect(widgetPropsAt(input({ streak: 1, longestStreak: 1, lastActive: '2026-10-05' }), at(2026, 10, 9, 9)).smallTitle).toBe('Your best was 1 day. Start a new one!');
    // A brand-new student has no best to beat.
    expect(widgetPropsAt(input(), at(2026, 10, 9, 9)).cardNote).not.toMatch(/best/);
  });

  it('cheers a milestone the moment the streak reaches it, not only when the whole goal is done', () => {
    // Studied a little today: the streak is now 10, a milestone (every five days, as in the app), with the goal still open.
    const p = widgetPropsAt(input({ streak: 10, longestStreak: 10, lastActive: FRI, daily: { [FRI]: withPath(2, 0) } }), at(2026, 10, 9, 15));
    expect(p).toMatchObject({ mood: 'inProgress', eyebrow: 'MILESTONE REACHED!', smallEyebrow: 'MILESTONE!' });
    // Yesterday’s 10 is not today’s milestone yet.
    expect(widgetPropsAt(input({ streak: 10, longestStreak: 10, lastActive: '2026-10-08' }), at(2026, 10, 9, 9)).eyebrow).toBe('GOOD MORNING, AMINA!');
    // 7 is no longer a milestone: the widget and the app’s celebration agree.
    expect(widgetPropsAt(input({ streak: 7, longestStreak: 7, lastActive: FRI, daily: { [FRI]: withPath(2, 0) } }), at(2026, 10, 9, 15)).eyebrow).not.toBe('MILESTONE REACHED!');
  });

  it('asks for no lesson from a student who has finished every lesson', () => {
    const finished = { title: 'Maths complete', href: { pathname: '/learn' as const }, progress: 100, minutes: 0, complete: true };
    const p = widgetPropsAt(input({ streak: 4, lastActive: '2026-10-08', resume: finished }), at(2026, 10, 9, 9));
    expect(p.missions.map((m) => m.id)).toEqual(['questions', 'streak']);
    expect(p).toMatchObject({ cardTitle: '10 questions left today', cta: 'Answer Questions', url: 'boshplus://quiz' });
    expect(JSON.stringify(p)).not.toContain('Maths complete');
    // ...and they can reach the victory card by answering the questions.
    expect(widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(10, 0) }, resume: finished }), at(2026, 10, 9, 12)).mood).toBe('done');
  });
});

describe('streak logic', () => {
  it('shows the streak as safe as soon as the student has studied today, before the whole goal is done', () => {
    const p = widgetPropsAt(input({ streak: 4, lastActive: FRI, daily: { [FRI]: withPath(3, 0) } }), at(2026, 10, 9, 19));
    expect(p).toMatchObject({ mood: 'inProgress', streakStyle: 'check', streakCaption: 'SAFE TODAY', streakCaptionShort: 'SAFE' });
  });

  it('calls it the best streak only when it really is the longest, and not for a short one', () => {
    const at9 = at(2026, 10, 9, 9);
    expect(widgetPropsAt(input({ streak: 5, longestStreak: 5, lastActive: '2026-10-08' }), at9).streakCaption).toBe('BEST STREAK');
    expect(widgetPropsAt(input({ streak: 5, longestStreak: 21, lastActive: '2026-10-08' }), at9).streakCaption).toBe('DAY STREAK');
    expect(widgetPropsAt(input({ streak: 2, longestStreak: 2, lastActive: '2026-10-08' }), at9).streakCaption).toBe('DAY STREAK');
  });

  it('celebrates a milestone, and names a nearby one on the small widget', () => {
    const done = (streak: number) => widgetPropsAt(input({ streak, longestStreak: streak, lastActive: FRI, daily: { [FRI]: withPath(10, 1) } }), at(2026, 10, 9));
    expect(done(15)).toMatchObject({ pose: 'celebrate', eyebrow: 'MILESTONE REACHED!', smallEyebrow: 'MILESTONE!', smallTitle: '15 days in a row. Well done!' });
    expect(done(12)).toMatchObject({ pose: 'trophy', smallTitle: '12 Days secured. 3 more for 15!' });
    expect(done(16).smallTitle).toBe('16 Days secured. 4 more for 20!');
    expect(done(40).smallTitle).toBe('40 days in a row. Well done!');
    expect(done(41).smallTitle).toBe('41 Days secured. 4 more for 45!');
  });

  it('greets by the time of day', () => {
    const at5 = (h: number) => widgetPropsAt(input({ streak: 2, lastActive: FRI, daily: { [FRI]: withPath(3, 0) } }), at(2026, 10, 9, h));
    expect([2, 8, 14, 19].map((h) => at5(h).eyebrowIcon)).toEqual(['moon.stars.fill', 'sunrise.fill', 'sun.max.fill', 'moon.fill']);
    expect(at5(2).eyebrow).toBe('NIGHT OWL, AMINA!');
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
    const prepareScene = jest.fn<WidgetDeps['prepareScene']>(async (size, scene, dir) => `${dir}${size}-${scene}.jpg`);
    const d: WidgetDeps = { update, directory: 'file:///group/ExpoWidgets/', prepareScene, now: () => at(2026, 10, 9), ...over };
    return { d, update, prepareScene };
  };

  it('sends every entry with its scene pictures, and copies each scene once in each size', async () => {
    const { d, update, prepareScene } = deps();
    await syncWidget(d);
    const sent = update.mock.calls[0][0];
    expect(sent.length).toBeGreaterThan(3);
    expect(sent[0].props.sceneSmall).toBe(`file:///group/ExpoWidgets/small-${sent[0].props.scene}.jpg`);
    expect(sent[0].props.sceneMedium).toBe(`file:///group/ExpoWidgets/medium-${sent[0].props.scene}.jpg`);
    expect(sent[0].props.streak).toBe(2);
    const scenes = [...new Set(sent.map((e) => e.props.scene))].sort();
    expect(prepareScene.mock.calls.filter((c) => c[0] === 'small').map((c) => c[1]).sort()).toEqual(scenes);
    expect(prepareScene.mock.calls.filter((c) => c[0] === 'medium').map((c) => c[1]).sort()).toEqual(scenes);
  });

  it('still updates, without a picture, when the phone cannot share files with the widget', async () => {
    const { d, update, prepareScene } = deps({ directory: '' });
    await syncWidget(d);
    expect(prepareScene).not.toHaveBeenCalled();
    expect(update.mock.calls[0][0][0].props.sceneSmall).toBeUndefined();
  });

  it('does not send the same schedule twice (each send makes iOS redraw, and redraws are limited), but sends a real change', async () => {
    let clock = at(2026, 10, 9);
    const { d, update } = deps({ now: () => clock });
    await syncWidget(d);
    clock = new Date(clock.getTime() + 60_000); // a minute later: the app comes back to the front with nothing new
    await syncWidget(d);
    expect(update).toHaveBeenCalledTimes(1);
    useUserStore.setState({ streak: 3 });
    await syncWidget(d);
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[1][0][0].props.streak).toBe(3);
  });

  it('never throws when the native side fails', async () => {
    const { d } = deps({ update: () => { throw new Error('boom'); } });
    await expect(syncWidget(d)).resolves.toBeUndefined();
  });
});

describe('a build without the native widget module', () => {
  it('carries on quietly: no widget deps, nothing started, nothing thrown (Expo Go, or a build made before the widget)', () => {
    expect(nativeWidgetDeps()).toBeNull();
    expect(() => startWidgets()()).not.toThrow();
  });
});

describe('the scene behind the home-screen card', () => {
  const sceneAt = (over: Partial<WidgetInput>, hour = 10) => widgetPropsAt(input(over), at(2026, 10, 9, hour));

  it('shows "ready" with the streak in days before the student has studied today', () => {
    const p = sceneAt({ streak: 12, lastActive: '2026-10-08' }, 9);
    expect(p).toMatchObject({ scene: 'ready', headline: '12 days', headlineShort: '12', message: "Ready for today’s lesson?" });
  });

  it('shows "miss" in the evening with Ollie missing the student, never a scolding word', () => {
    const p = sceneAt({ streak: 12, lastActive: '2026-10-08' }, 20);
    expect(p).toMatchObject({ scene: 'miss', headline: '12 days', message: 'Miss you already! One quick set saves it.' });
    expect(p.note).toMatch(/left/);
  });

  it('shows "done" once the student has studied today, and "milestone" on a streak length worth a cheer', () => {
    expect(sceneAt({ streak: 12, lastActive: FRI, daily: { [FRI]: withPath(3, 1) } })).toMatchObject({ scene: 'done', headline: '12 days' });
    expect(sceneAt({ streak: 10, lastActive: FRI, daily: { [FRI]: withPath(3, 1) } })).toMatchObject({ scene: 'milestone', headline: '10 days', message: '10 days in a row. Amazing!' });
  });

  it('welcomes back a student who lost a streak, and starts a new student fresh', () => {
    // Signed in, the headline is always the student’s streak, 0 included.
    expect(sceneAt({ streak: 0, longestStreak: 21, lastActive: '2026-09-01' })).toMatchObject({ scene: 'back', headline: '0 days', headlineShort: '0', message: 'Your best was 21 days. Beat it!' });
    expect(sceneAt({ streak: 0, longestStreak: 0, lastActive: null })).toMatchObject({ scene: 'new', headline: '0 days', headlineShort: '0' });
  });

  it('says "1 day", and has a scene when signed out', () => {
    expect(sceneAt({ streak: 1, lastActive: '2026-10-08' }, 9).headline).toBe('1 day');
    expect(widgetPropsAt(input({ signedIn: false }), at(2026, 10, 9)).scene).toBe('new');
  });
});

describe('fitting the scene pictures to the card', () => {
  it('sizes each card for the phone, never smaller than iOS draws it', () => {
    // iPhone SE (375 pt, 2x): small 148 pt, medium 321x148 pt. iPhone 16 (393 pt, 3x): 158 / 338x158. Pro Max (440 pt, 3x): 170 / 364x170.
    expect(cardPixels('small', 375, 2)).toEqual({ width: 316, height: 316 });
    expect(cardPixels('medium', 375, 2)).toEqual({ width: 660, height: 316 });
    expect(cardPixels('small', 393, 3).width).toBeGreaterThanOrEqual(158 * 3);
    expect(cardPixels('medium', 393, 3).width).toBeGreaterThanOrEqual(338 * 3);
    expect(cardPixels('small', 440, 3)).toEqual({ width: 528, height: 528 });
    expect(cardPixels('medium', 440, 3)).toEqual({ width: 1140, height: 528 });
    // An iPad’s screen is wide, but its cards are not.
    expect(cardPixels('medium', 1024, 2)).toEqual({ width: 760, height: 352 });
  });

  it("keeps the middle of the picture, cut to the card’s shape, and shrinks it to the card", () => {
    // A medium picture (1092x614) on an iPhone SE: the top and bottom go, as the widget’s "fill" would cut them anyway.
    const se = fitToCard({ width: 1092, height: 614 }, { width: 660, height: 316 });
    expect(se.crop).toEqual({ originX: 0, originY: 45, width: 1092, height: 523 });
    expect(se.resize).toEqual({ width: 660, height: 316 });
    // A small square picture on a small square card: nothing cut, only shrunk.
    expect(fitToCard({ width: 540, height: 540 }, { width: 316, height: 316 })).toEqual({ crop: { originX: 0, originY: 0, width: 540, height: 540 }, resize: { width: 316, height: 316 } });
  });

  it('never makes a picture bigger than it is', () => {
    // Pro Max medium card (1140x528) from the 1092-wide picture: cut to the card’s shape, kept at the picture’s own width.
    const max = fitToCard({ width: 1092, height: 614 }, { width: 1140, height: 528 });
    expect(max.resize.width).toBe(1092);
    expect(max.resize.height).toBe(max.crop.height);
    expect(max.crop.width / max.crop.height).toBeCloseTo(1140 / 528, 1);
  });
});
