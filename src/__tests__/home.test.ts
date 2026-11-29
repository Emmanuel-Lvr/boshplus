import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';

import { getActiveCourse } from '@/content';
import { dailyChallengeFor, examDaysLeft, firstSentence, heroFor, hrefKey, levelTitle, missionTasks, nextStepFor, recommendationsFor, resetLabel, resumeFor, streakNote, type HomeHref } from '@/data/home';
import type { PastPaper } from '@/data/past-questions';
import { translate } from '@/i18n';
import { useAiPapers } from '@/store/ai-papers';

const fr = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate('fr', key, vars);

// Wednesday 7 October 2026, mid-afternoon.
const NOW = new Date(2026, 9, 7, 15, 0, 0);

const none = missionTasks(undefined, false, true);
const allDone = missionTasks({ xp: 80, questions: 10, lessons: 1 }, true, true, { streak: 3 });
const midway = missionTasks({ xp: 30, questions: 4, lessons: 0 }, true, true, { streak: 2 });

describe('missionTasks', () => {
  it('lists a lesson, ten questions and the streak, and skips the lesson on a path without lessons', () => {
    expect(none.map((t) => t.id)).toEqual(['lesson', 'questions', 'streak']);
    expect(missionTasks(undefined, false, false).map((t) => t.id)).toEqual(['questions', 'streak']);
  });

  it('gives every quest an icon, and draws only the streak quest in flame colours', () => {
    expect(none.every((t) => t.icon.length > 0)).toBe(true);
    expect(none.filter((t) => t.flame).map((t) => t.id)).toEqual(['streak']);
  });

  it('names the lesson the student is up to, and says what each quest is', () => {
    const tasks = missionTasks(undefined, false, true, { lessonDetail: 'Quadratics · ~12 min' });
    expect(tasks[0].detail).toBe('Quadratics · ~12 min');
    expect(tasks.every((t) => t.detail.length > 0)).toBe(true);
  });

  it('marks quests done from what was actually done today', () => {
    expect(allDone.every((t) => t.status.kind === 'done')).toBe(true);
    expect(midway.map((t) => t.status.kind)).toEqual(['progress', 'progress', 'done']);
    expect(midway[1].status).toEqual({ kind: 'progress', current: 4, total: 10 });
  });

  it("follows the student's daily goal: the title, the count and the half-way cheer all use it", () => {
    const tasks = missionTasks({ xp: 0, questions: 14, lessons: 0 }, true, false, { goal: 30 });
    expect(tasks[0]).toMatchObject({ title: 'Answer 30 practice questions', detail: '16 to go', status: { kind: 'progress', current: 14, total: 30 } });
    expect(missionTasks({ xp: 0, questions: 16, lessons: 0 }, true, false, { goal: 30 })[0].detail).toBe('Almost there! Only 14 left');
    expect(missionTasks({ xp: 0, questions: 45, lessons: 0 }, true, false, { goal: 30 })[0].status).toEqual({ kind: 'done', statusLabel: 'Done' });
  });

  it('says how many questions are left, and cheers once the student is past half way', () => {
    expect(missionTasks({ xp: 0, questions: 0, lessons: 0 }, false, false)[0].detail).toContain('Mixed practice');
    expect(missionTasks({ xp: 10, questions: 3, lessons: 0 }, true, false)[0].detail).toBe('7 to go');
    expect(missionTasks({ xp: 10, questions: 7, lessons: 0 }, true, false)[0].detail).toBe('Almost there! Only 3 left');
  });

  it('names the streak the last quest protects, and says so once it is protected', () => {
    expect(missionTasks(undefined, false, true, { streak: 12 }).at(-1)).toMatchObject({ title: 'Protect 12-day flame', status: { kind: 'progress' } });
    expect(missionTasks(undefined, false, true, { streak: 0 }).at(-1)?.title).toBe('Start a streak');
    expect(allDone.at(-1)).toMatchObject({ detail: 'Flame protected today!', status: { kind: 'done', statusLabel: 'Locked in' } });
  });
});

describe('heroFor', () => {
  const base = { streak: 0, longestStreak: 0, activeToday: false, hasLessons: true, tasks: none };

  it('welcomes a student who has never studied, with a lesson or a quiz depending on the path', () => {
    expect(heroFor(base)).toMatchObject({ mood: 'new', pose: 'reading', badge: 'Welcome', message: expect.stringContaining('first lesson') });
    expect(heroFor({ ...base, hasLessons: false }).message).toContain('practice quiz');
  });

  it('warns a student whose streak is alive but nothing is done today, and says how long it is', () => {
    expect(heroFor({ ...base, streak: 5, longestStreak: 5 })).toMatchObject({ mood: 'atRisk', pose: 'sleepy', badge: 'Streak at risk', message: expect.stringContaining('5-day streak') });
  });

  it('welcomes back a student whose streak has already broken', () => {
    expect(heroFor({ ...base, streak: 0, longestStreak: 9 })).toMatchObject({ mood: 'lapsed', badge: 'Welcome back' });
  });

  it('encourages a student part-way through the quests, counting what is left in the right number', () => {
    expect(heroFor({ ...base, streak: 2, longestStreak: 2, activeToday: true, tasks: midway })).toMatchObject({ mood: 'going', pose: 'streak', message: expect.stringContaining('2 quests left') });
    const oneLeft = missionTasks({ xp: 10, questions: 10, lessons: 0 }, true, true);
    expect(heroFor({ ...base, streak: 2, longestStreak: 2, activeToday: true, tasks: oneLeft }).message).toContain('1 quest left');
  });

  it('celebrates finished quests and looks ahead to tomorrow', () => {
    expect(heroFor({ ...base, streak: 3, longestStreak: 3, activeToday: true, tasks: allDone })).toMatchObject({ mood: 'done', pose: 'trophy', message: expect.stringContaining('4-day streak') });
  });

  it('does not treat a first session today as a first visit', () => {
    expect(heroFor({ ...base, streak: 1, longestStreak: 1, activeToday: true, tasks: midway }).mood).toBe('going');
  });
});

describe('dailyChallengeFor', () => {
  const profile = { path: 'GCE_AL' as const, subjects: ['al-math'] };

  it('is one round of ten questions worth up to 100 XP, and says so', () => {
    expect(dailyChallengeFor(profile)).toMatchObject({ title: '10 Questions · Mixed Practice', xp: 100 });
  });

  it("says each round counts toward the day's goal only when the goal is more than one round", () => {
    expect(dailyChallengeFor(profile, 10).description).not.toContain('counts toward');
    expect(dailyChallengeFor(profile, 30).description).toContain("Every round counts toward today’s 30 questions.");
  });
});

describe('levelTitle', () => {
  it('climbs through the ranks as the level rises, and never falls off either end', () => {
    expect(levelTitle(1).title).toBe('Rookie');
    expect(levelTitle(2).title).toBe('Rookie');
    expect(levelTitle(3).title).toBe('Learner');
    expect(levelTitle(8).title).toBe('Knight');
    expect(levelTitle(18).title).toBe('Master');
    expect(levelTitle(500).title).toBe('Legend');
    expect(levelTitle(0).title).toBe('Rookie');
  });
});

describe('streakNote', () => {
  it('says what the streak needs, not just how long it is', () => {
    expect(streakNote(0, false)).toBe('Start today');
    expect(streakNote(6, false)).toBe('Keep it alive');
    expect(streakNote(1, true)).toBe('Nice start!');
    expect(streakNote(12, true)).toBe('Blazing!');
  });
});

describe('resetLabel', () => {
  it('shows hours and minutes until the quests reset, and just minutes in the last hour', () => {
    expect(resetLabel(4 * 3600 + 32 * 60 + 8)).toBe('4h 32m');
    expect(resetLabel(59 * 60 + 59)).toBe('59m');
    expect(resetLabel(0)).toBe('0m');
  });
});

describe('examDaysLeft', () => {
  it('counts the days to a target exam, and is null when none is set or it has passed', () => {
    expect(examDaysLeft('2026-10-17', NOW)).toBe(10);
    expect(examDaysLeft(undefined, NOW)).toBeNull();
    expect(examDaysLeft('2026-10-01', NOW)).toBeNull();
    expect(examDaysLeft('2026-10-07', NOW)).toBeNull();
  });
});

describe('firstSentence', () => {
  it('keeps just the first sentence of a longer text', () => {
    expect(firstSentence('Look for the largest square. Then rationalise the denominator.')).toBe('Look for the largest square.');
    expect(firstSentence('  Is it done? Yes.  ')).toBe('Is it done?');
  });

  it('does not split on the dot inside a number or a formula', () => {
    expect(firstSentence('Use 3.5 as the guess when f(a) = 0. Then stop.')).toBe('Use 3.5 as the guess when f(a) = 0.');
  });

  it('cuts a very long sentence at a word, never in the middle of one', () => {
    const long = `${'word '.repeat(60)}end.`;
    const out = firstSentence(long, 50);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(51);
    expect(out.slice(0, -1).trim().split(' ').every((w) => w === 'word')).toBe(true);
  });

  it('returns a short text as it is, and an empty text as empty', () => {
    expect(firstSentence('Short.')).toBe('Short.');
    expect(firstSentence('')).toBe('');
  });
});

describe('resumeFor', () => {
  it("gives Ollie's tip as the lesson's own key idea, without the markdown", () => {
    const course = getActiveCourse('GCE_AL', ['al-math']);
    expect(course).toBeDefined();
    const resume = resumeFor(course!, []);
    expect(resume.href).toMatchObject({ pathname: '/lesson' });
    expect(resume.tip).toBeTruthy();
    expect(resume.tip).not.toContain('**');
    expect(resume.tip!.length).toBeLessThanOrEqual(131);
  });
});

/** A practice paper the AI has written, as the store keeps it. */
const aiPaper = (subjectId: string, number: number): PastPaper => ({
  id: `ai-${subjectId}-${number}`,
  academicPath: 'GCE_AL',
  subjectId,
  subject: subjectId,
  year: 2026,
  paper: number,
  label: `Practice Paper ${number}`,
  title: 'AI-written · exam style',
  durationMin: 30,
  difficulty: 'Medium',
  free: number === 1,
  ai: true,
  createdAt: number,
  questions: [],
});

describe('recommendationsFor', () => {
  const path = 'GCE_AL' as const;
  const base = { path, doneIds: [], scores: {}, subjectIds: ['al-math', 'al-physics'], best: {} };

  beforeEach(() => {
    useAiPapers.setState({ papers: { a: aiPaper('al-math', 1), b: aiPaper('al-physics', 1), c: aiPaper('al-math', 2) } });
  });
  afterEach(() => {
    useAiPapers.setState({ papers: {} });
  });

  it('offers only free, not-yet-attempted practice papers of the student’s subjects, with the paper’s own label', () => {
    const papers = recommendationsFor(base).filter((r) => r.id.startsWith('paper-'));
    expect(papers.map((r) => r.title).sort()).toEqual(['Practice Paper 1', 'Practice Paper 1']);
    expect(papers.every((r) => r.tag === 'Practice paper')).toBe(true);
    expect(recommendationsFor({ ...base, best: { 'ai-al-math-1': { correct: 3, total: 5 } } }).filter((r) => r.id.startsWith('paper-'))).toHaveLength(1);
  });

  it('has nothing to offer from papers until some have been written', () => {
    useAiPapers.setState({ papers: {} });
    expect(recommendationsFor(base)).toEqual([]);
  });

  it('never lists the generic mixed-practice quiz: the Daily Boss Quiz card is that', () => {
    expect(recommendationsFor(base).some((r) => r.id === 'practice')).toBe(false);
  });

  it('leaves out whatever Home already offers somewhere else', () => {
    const all = recommendationsFor(base);
    expect(all.length).toBeGreaterThan(0);
    const taken = all[0].href;
    const rest = recommendationsFor({ ...base, exclude: [taken] });
    expect(rest.map((r) => hrefKey(r.href))).not.toContain(hrefKey(taken));
    expect(rest).toHaveLength(all.length - 1);
  });

  it('puts fixing mistakes first, as a weak spot, sized to one review batch', () => {
    expect(recommendationsFor(base).some((r) => r.id === 'mistakes')).toBe(false);
    const one = recommendationsFor({ ...base, mistakeCount: 1 })[0];
    expect(one).toMatchObject({ id: 'mistakes', weak: true, title: 'Fix your 1 mistake', href: { pathname: '/quiz', params: { mode: 'mistakes' } } });
    const many = recommendationsFor({ ...base, mistakeCount: 40 })[0];
    expect(many).toMatchObject({ title: 'Fix your 40 mistakes', xp: 100 });
  });
});

describe('hrefKey', () => {
  it('treats two links to the same screen as equal however their params are ordered', () => {
    const a: HomeHref = { pathname: '/quiz', params: { paper: 'p1', mode: 'x' } };
    const b: HomeHref = { pathname: '/quiz', params: { mode: 'x', paper: 'p1' } };
    expect(hrefKey(a)).toBe(hrefKey(b));
    expect(hrefKey({ pathname: '/quiz' })).not.toBe(hrefKey(a));
    expect(hrefKey({ pathname: '/lesson', params: { id: '1' } })).not.toBe(hrefKey({ pathname: '/quiz', params: { id: '1' } }));
  });
});

describe('nextStepFor', () => {
  const course = getActiveCourse('GCE_AL', ['al-math'])!;
  const lesson = resumeFor(course, []);
  const base = { lesson, lessonsDone: 0, goal: 20, answered: 0, pathShort: 'GCE A/L', plan: null, due: 0, mistakeCount: 0 };
  const quests = (questions: number, lessons: number) => missionTasks({ xp: 0, questions, lessons }, questions + lessons > 0, true, { streak: 4, goal: 20 });

  it('starts the first lesson for a new student, with its tip and its XP', () => {
    const step = nextStepFor({ ...base, tasks: quests(0, 0) });
    expect(step).toMatchObject({ kind: 'lesson', title: lesson.title, cta: 'Start lesson', href: lesson.href, progressLabel: 'First lesson' });
    expect(step.tip).toBe(lesson.tip);
    expect(step.reward).toMatch(/^\+\d+ XP$/);
  });

  it('continues the course once a lesson is behind the student', () => {
    expect(nextStepFor({ ...base, tasks: quests(0, 0), lessonsDone: 3 })).toMatchObject({ kind: 'lesson', cta: 'Continue lesson' });
  });

  it('moves on to the rest of the questions once the lesson quest is done, counting what is left', () => {
    const step = nextStepFor({ ...base, tasks: quests(8, 1), answered: 8 });
    expect(step).toMatchObject({ kind: 'questions', title: 'Answer 12 more questions', progress: 40, reward: 'Up to +120 XP', href: { pathname: '/quiz' } });
    expect(nextStepFor({ ...base, tasks: quests(19, 1), answered: 19 }).title).toBe('Answer 1 more question');
  });

  it('goes straight to the questions on a path with no lessons, or when the course is finished', () => {
    const noLessons = missionTasks(undefined, false, false, { goal: 20 });
    expect(nextStepFor({ ...base, lesson: null, tasks: noLessons }).kind).toBe('questions');
    expect(nextStepFor({ ...base, lesson: { ...lesson, minutesLeft: 0 }, tasks: quests(0, 0) }).kind).toBe('questions');
  });

  it('after the quests: due review cards, then mistakes, then more practice', () => {
    const done = quests(20, 1);
    expect(nextStepFor({ ...base, tasks: done, answered: 20, due: 3, mistakeCount: 2 })).toMatchObject({ kind: 'review', title: 'Review 3 cards', href: { pathname: '/revise' } });
    expect(nextStepFor({ ...base, tasks: done, answered: 20, mistakeCount: 1 })).toMatchObject({ kind: 'mistakes', title: 'Fix your 1 mistake', href: { pathname: '/quiz', params: { mode: 'mistakes' } } });
    expect(nextStepFor({ ...base, tasks: done, answered: 20 })).toMatchObject({ kind: 'practice', href: { pathname: '/(tabs)/practice' } });
  });

  it("puts the next item of today's study plan first, with the day's minutes as its progress", () => {
    const plan = { item: { kind: 'review' as const, subjectId: null, subject: null, minutes: 10 }, label: 'Review cards', href: { pathname: '/revise' }, studied: 15, target: 60 };
    expect(nextStepFor({ ...base, tasks: quests(0, 0), plan })).toMatchObject({ kind: 'plan', title: 'Review cards', progress: 25, progressLabel: '15 / 60 min today', href: { pathname: '/revise' } });
  });
});

describe('in French', () => {
  it('words the quests, Ollie and the next step in the language it is given, and English by default', () => {
    const tasks = missionTasks({ xp: 0, questions: 3, lessons: 0 }, true, true, { streak: 4, goal: 10, t: fr });
    expect(tasks.map((task) => task.title)).toEqual(['Termine 1 leçon', 'Réponds à 10 questions', 'Protège ta flamme de 4 jours']);
    expect(tasks[1].detail).toBe('Encore 7');
    expect(tasks[2].status).toEqual({ kind: 'done', statusLabel: 'C’est bon' });
    expect(heroFor({ streak: 4, longestStreak: 4, activeToday: true, hasLessons: true, tasks }, fr)).toMatchObject({ badge: 'Sur ta lancée', message: 'Bon début ! Encore 2 quêtes aujourd’hui.' });
    expect(streakNote(0, false, fr)).toBe('Commence aujourd’hui');
    expect(dailyChallengeFor({ path: 'GCE_AL', subjects: ['al-math'] }, 30, fr)).toMatchObject({ title: '10 questions · Entraînement varié', description: expect.stringContaining('tes 30 questions du jour') });
    const step = nextStepFor({ tasks, lesson: null, lessonsDone: 0, goal: 10, answered: 3, pathShort: 'GCE A/L', plan: null, due: 0, mistakeCount: 0 }, fr);
    expect(step).toMatchObject({ tag: 'Entraînement du jour · GCE A/L', title: 'Réponds à 7 questions de plus', reward: 'Jusqu’à +70 XP', cta: 'Répondre aux questions' });
    expect(missionTasks(undefined, false, false)[0].title).toBe('Answer 10 practice questions');
  });

  it('names the mistakes card and the lesson card in French', () => {
    expect(recommendationsFor({ path: 'GCE_AL', doneIds: [], scores: {}, subjectIds: [], best: {}, mistakeCount: 3, t: fr })[0]).toMatchObject({ subject: 'Erreurs', tag: 'Points faibles', title: 'Corrige tes 3 erreurs' });
    const course = getActiveCourse('GCE_AL', ['al-math'])!;
    expect(resumeFor(course, [], fr)).toMatchObject({ cta: 'Continuer', subtitle: expect.stringMatching(/ · Leçon 1 sur \d+$/) });
  });
});
