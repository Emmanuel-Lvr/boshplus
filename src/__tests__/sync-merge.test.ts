import { describe, expect, it } from '@jest/globals';

import { betterRatio, canonical, MAX_REVISION_CARDS, mergeCardState, mergeChat, mergeChats, mergeCollection, mergeFields, mergeMistake, mergeMistakes, mergeProgress, mergeRevision, mergeStudyLog, mergeXp, same, type CardStateLike, type ChatLike, type MistakeLike } from '@/sync/merge';

/** A small seeded random generator, so the "random" tests give the same documents every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
  return { next, int: (n: number) => Math.floor(next() * n), pick: <T,>(items: T[]) => items[Math.floor(next() * items.length)] };
}

const DAYS = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'];
const LESSONS = ['l1', 'l2', 'l3', 'l4', 'l5'];

function randomProgress(r: ReturnType<typeof rng>) {
  const streak = r.int(8);
  const stat = () => {
    const answered = r.int(60);
    return { answered, correct: r.int(answered + 1) };
  };
  const ratio = () => {
    const total = 1 + r.int(10);
    return { correct: r.int(total + 1), total };
  };
  return {
    totalXp: r.int(500),
    streak,
    longestStreak: streak + r.int(4), // valid data: the longest streak is never shorter than the current one
    lastActive: r.pick([null, ...DAYS]),
    pathStats: Object.fromEntries(['GCE_AL', 'GCE_OL'].filter(() => r.next() > 0.3).map((p) => [p, stat()])),
    lessonsDone: LESSONS.filter(() => r.next() > 0.5),
    scores: Object.fromEntries(['lesson:l1', 'lesson:l2', 'unit:u1'].filter(() => r.next() > 0.4).map((k) => [k, ratio()])),
    daily: Object.fromEntries(DAYS.filter(() => r.next() > 0.4).map((d) => [d, { xp: r.int(100), questions: r.int(30), lessons: r.int(3) }])),
    papersBest: Object.fromEntries(['p1', 'p2', 'p3'].filter(() => r.next() > 0.4).map((k) => [k, ratio()])),
  };
}

describe('canonical / same', () => {
  it('ignores key order and undefined fields', () => {
    expect(same({ a: 1, b: { c: [1, 2], d: 3 } }, { b: { d: 3, c: [1, 2] }, a: 1, z: undefined })).toBe(true);
    expect(same({ a: 1 }, { a: 2 })).toBe(false);
    expect(same([1, 2], [2, 1])).toBe(false);
    expect(canonical(undefined)).toBe('null');
  });
});

describe('mergeProgress', () => {
  const a = { totalXp: 300, streak: 4, longestStreak: 6, lastActive: '2026-10-03', pathStats: { GCE_AL: { answered: 40, correct: 30 } }, lessonsDone: ['l1', 'l2'], scores: { 'lesson:l1': { correct: 3, total: 6 } }, daily: { '2026-10-03': { xp: 40, questions: 10, lessons: 1 } }, papersBest: { p1: { correct: 5, total: 10 } } };
  const b = { totalXp: 250, streak: 2, longestStreak: 9, lastActive: '2026-10-04', pathStats: { GCE_AL: { answered: 55, correct: 30 }, HND: { answered: 5, correct: 5 } }, lessonsDone: ['l2', 'l3'], scores: { 'lesson:l1': { correct: 5, total: 6 } }, daily: { '2026-10-03': { xp: 10, questions: 12, lessons: 0 }, '2026-10-04': { xp: 20, questions: 5, lessons: 0 } }, papersBest: { p1: { correct: 4, total: 10 }, p2: { correct: 9, total: 10 } } };

  it('never loses what either phone earned', () => {
    const m = mergeProgress(a, b) as unknown as { totalXp: number; longestStreak: number; lessonsDone: string[]; scores: Record<string, unknown>; papersBest: Record<string, unknown>; daily: Record<string, unknown> };
    expect(m.totalXp).toBe(300);
    expect(m.longestStreak).toBe(9);
    expect(m.lessonsDone).toEqual(['l1', 'l2', 'l3']);
    expect(m.scores['lesson:l1']).toEqual({ correct: 5, total: 6 });
    expect(m.papersBest).toEqual({ p1: { correct: 5, total: 10 }, p2: { correct: 9, total: 10 } });
    // The day both phones were active keeps the larger number of each thing.
    // Older documents have only totals: the larger of each counter is kept, as the shared "legacy" share of the day.
    expect(m.daily['2026-10-03']).toMatchObject({ xp: 40, questions: 12, lessons: 1, by: { legacy: { xp: 40, questions: 12, lessons: 1 } } });
    expect(m.daily['2026-10-04']).toMatchObject({ xp: 20, questions: 5, lessons: 0 });
  });

  it('takes the streak of whichever phone was active most recently, and the longer one on the same day', () => {
    expect(mergeProgress(a, b)).toMatchObject({ lastActive: '2026-10-04', streak: 2 });
    expect(mergeProgress({ ...a, lastActive: '2026-10-04', streak: 5 }, b)).toMatchObject({ lastActive: '2026-10-04', streak: 5 });
    expect(mergeProgress({ ...a, lastActive: null, streak: 0 }, b)).toMatchObject({ lastActive: '2026-10-04', streak: 2 });
  });

  it('keeps question statistics whole: the side that has answered more, so correct never exceeds answered', () => {
    const m = mergeProgress(a, b) as typeof a & { pathStats: Record<string, { answered: number; correct: number }> };
    expect(m.pathStats.GCE_AL).toEqual({ answered: 55, correct: 30 });
    expect(m.pathStats.HND).toEqual({ answered: 5, correct: 5 });
  });

  it('forgets days older than the 30 days the app keeps', () => {
    const m = mergeProgress({ daily: { '2026-08-01': { xp: 1, questions: 1, lessons: 0 }, '2026-10-04': { xp: 1, questions: 1, lessons: 0 } } }, {}) as { daily: Record<string, unknown> };
    expect(Object.keys(m.daily)).toEqual(['2026-10-04']);
  });

  it('copes with missing or damaged fields', () => {
    expect(() => mergeProgress({}, {})).not.toThrow();
    expect(() => mergeProgress({ totalXp: 'lots', scores: [], daily: null, lessonsDone: 'l1' } as never, { totalXp: 5 })).not.toThrow();
    expect(mergeProgress({ totalXp: 'lots' } as never, { totalXp: 5 }).totalXp).toBe(5);
  });

  it('gives the same answer whichever phone is "local", repeating it changes nothing, and grouping does not matter (200 random documents)', () => {
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const x = randomProgress(r);
      const y = randomProgress(r);
      const z = randomProgress(r);
      const xy = mergeProgress(x, y);
      expect(canonical(xy)).toBe(canonical(mergeProgress(y, x)));
      expect(canonical(mergeProgress(xy, xy))).toBe(canonical(xy));
      expect(canonical(mergeProgress(x, xy))).toBe(canonical(xy)); // nothing new in x that xy lacks
      expect(canonical(mergeProgress(xy, z))).toBe(canonical(mergeProgress(x, mergeProgress(y, z))));
    }
  });

  it('never lowers anything either side had (200 random documents)', () => {
    const r = rng(11);
    for (let i = 0; i < 200; i++) {
      const x = randomProgress(r);
      const y = randomProgress(r);
      const m = mergeProgress(x, y) as ReturnType<typeof randomProgress>;
      expect(m.totalXp).toBeGreaterThanOrEqual(Math.max(x.totalXp, y.totalXp));
      expect(m.longestStreak).toBeGreaterThanOrEqual(Math.max(x.longestStreak, y.longestStreak));
      for (const id of [...x.lessonsDone, ...y.lessonsDone]) expect(m.lessonsDone).toContain(id);
      for (const side of [x, y]) {
        for (const [k, v] of Object.entries(side.scores)) expect(m.scores[k as keyof typeof m.scores].correct / m.scores[k as keyof typeof m.scores].total).toBeGreaterThanOrEqual(v.correct / v.total);
        for (const [k, v] of Object.entries(side.papersBest)) expect(m.papersBest[k as keyof typeof m.papersBest].correct / m.papersBest[k as keyof typeof m.papersBest].total).toBeGreaterThanOrEqual(v.correct / v.total);
        for (const [path, st] of Object.entries(side.pathStats)) expect(m.pathStats[path as keyof typeof m.pathStats].answered).toBeGreaterThanOrEqual(st.answered);
      }
    }
  });
});

describe('betterRatio', () => {
  it('prefers the higher share, then the larger test', () => {
    expect(betterRatio({ correct: 3, total: 6 }, { correct: 5, total: 6 })).toEqual({ correct: 5, total: 6 });
    expect(betterRatio({ correct: 1, total: 2 }, { correct: 5, total: 10 })).toEqual({ correct: 5, total: 10 });
    expect(betterRatio(undefined, { correct: 1, total: 2 })).toEqual({ correct: 1, total: 2 });
    expect(betterRatio({ correct: 0, total: 0 }, { correct: 1, total: 4 })).toEqual({ correct: 1, total: 4 });
  });
});

describe('mergeFields (settings and the profile)', () => {
  it('on a first sync takes the account\'s values, and only adds what the account lacks', () => {
    expect(mergeFields(undefined, { language: 'en', soundEffects: true, ollieTips: false }, { language: 'fr', soundEffects: false })).toEqual({ language: 'fr', soundEffects: false, ollieTips: false });
  });

  it('afterwards keeps what this phone changed and takes everything else from the account', () => {
    const base = { language: 'en', soundEffects: true, tutorMode: 'guided' };
    const local = { language: 'en', soundEffects: false, tutorMode: 'guided' }; // this phone turned sounds off
    const remote = { language: 'fr', soundEffects: true, tutorMode: 'direct' }; // another phone changed the language and mode
    expect(mergeFields(base, local, remote)).toEqual({ language: 'fr', soundEffects: false, tutorMode: 'direct' });
  });

  it('keeps this phone\'s change when both changed the same field (and the other phone then takes it)', () => {
    const base = { language: 'en' };
    expect(mergeFields(base, { language: 'fr' }, { language: 'en', x: 1 })).toEqual({ language: 'fr', x: 1 });
    // The other phone, with nothing changed of its own, takes what was saved.
    expect(mergeFields({ language: 'en' }, { language: 'en' }, { language: 'fr' })).toEqual({ language: 'fr' });
  });

  it('is simply the local copy when the account has nothing yet', () => {
    expect(mergeFields(undefined, { a: 1 }, undefined)).toEqual({ a: 1 });
  });
});

describe('mergeCollection (three-way)', () => {
  const pickBigger = (a: number, b: number) => Math.max(a, b);

  it('keeps new items from either side', () => {
    expect(mergeCollection({ a: 1 }, { a: 1, b: 2 }, { a: 1, c: 3 }, pickBigger)).toEqual({ a: 1, b: 2, c: 3 });
  });

  it('removes what one side removed, if the other did not change it', () => {
    expect(mergeCollection({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 2 }, pickBigger)).toEqual({ a: 1 }); // removed on this phone
    expect(mergeCollection({ a: 1, b: 2 }, { a: 1, b: 2 }, { a: 1 }, pickBigger)).toEqual({ a: 1 }); // removed on the account
  });

  it('lets an edit beat a removal', () => {
    expect(mergeCollection({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 7 }, pickBigger)).toEqual({ a: 1, b: 7 }); // removed here, edited there
    expect(mergeCollection({ a: 1, b: 2 }, { a: 1, b: 7 }, { a: 1 }, pickBigger)).toEqual({ a: 1, b: 7 }); // edited here, removed there
  });

  it('combines an item both sides have', () => {
    expect(mergeCollection({ a: 1 }, { a: 3 }, { a: 5 }, pickBigger)).toEqual({ a: 5 });
  });

  it('with no base, removes nothing', () => {
    expect(mergeCollection(undefined, { a: 1 }, { b: 2 }, pickBigger)).toEqual({ a: 1, b: 2 });
  });
});

describe('mistakes', () => {
  const m = (key: string, wrongCount: number, lastPicked = 0, addedAt = 100): MistakeLike => ({ key, paperId: 'p', questionId: key, lastPicked, wrongCount, addedAt });

  it('keeps the higher wrong count and the latest wrong answer, whichever way round', () => {
    const a = m('q1', 2, 1, 200);
    const b = m('q1', 3, 2, 100);
    expect(mergeMistake(a, b)).toEqual({ ...b, addedAt: 100 });
    expect(mergeMistake(b, a)).toEqual({ ...b, addedAt: 100 });
  });

  it('breaks a tie the same way from both sides, so two phones cannot keep overwriting each other', () => {
    const a = m('q1', 2, 1);
    const b = m('q1', 2, 3);
    expect(canonical(mergeMistake(a, b))).toBe(canonical(mergeMistake(b, a)));
  });

  it('does not bring back a mistake that was fixed on another phone, but keeps new ones', () => {
    const base = { items: { q1: m('q1', 1), q2: m('q2', 1) } };
    const fixedHere = { items: { q2: m('q2', 1), q3: m('q3', 1) } }; // q1 fixed here, q3 new here
    const remote = { items: { q1: m('q1', 1), q2: m('q2', 1), q4: m('q4', 1) } }; // q4 new elsewhere
    expect(Object.keys((mergeMistakes(base, fixedHere, remote) as { items: object }).items).sort()).toEqual(['q2', 'q3', 'q4']);
  });

  it('keeps a mistake that the other phone got wrong again after this one fixed it', () => {
    const base = { items: { q1: m('q1', 1) } };
    const fixedHere = { items: {} };
    const wrongAgain = { items: { q1: m('q1', 2) } };
    expect((mergeMistakes(base, fixedHere, wrongAgain) as { items: Record<string, MistakeLike> }).items.q1.wrongCount).toBe(2);
  });

  it('is just the local items when the account has none, and copes with junk', () => {
    expect(mergeMistakes(undefined, { items: { q1: m('q1', 1) } }, undefined)).toEqual({ items: { q1: m('q1', 1) } });
    expect(() => mergeMistakes({ items: 'x' }, { items: null }, { items: [] })).not.toThrow();
  });
});

describe('chats', () => {
  const msg = (id: string, at: number, role: 'user' | 'assistant' = 'user', extra: object = {}) => ({ id, role, text: `text ${id}`, at, ...extra });
  const chat = (id: string, updatedAt: number, messages = [msg('m1', 1)], title = `Chat ${id}`): ChatLike => ({ id, path: 'GCE_AL', title, createdAt: 1, updatedAt, messages });

  it('puts the messages of both copies together in order, without doubles', () => {
    const a = chat('c1', 20, [msg('m1', 1), msg('m2', 2, 'assistant'), msg('m3', 3)]);
    const b = chat('c1', 30, [msg('m1', 1), msg('m2', 2, 'assistant'), msg('m4', 4, 'assistant')]);
    const merged = mergeChat(a, b);
    expect(merged.messages.map((x) => x.id)).toEqual(['m1', 'm2', 'm3', 'm4']);
    expect(merged.updatedAt).toBe(30);
    expect(canonical(mergeChat(a, b))).toBe(canonical(mergeChat(b, a)));
  });

  it('keeps a rating either phone gave a reply, and the title of the newer copy', () => {
    const a = chat('c1', 20, [msg('m1', 1, 'assistant', { rating: 'up' })], 'Old title');
    const b = chat('c1', 30, [msg('m1', 1, 'assistant')], 'Renamed');
    const merged = mergeChat(a, b);
    expect(merged.messages[0].rating).toBe('up');
    expect(merged.title).toBe('Renamed');
    // An empty title never replaces a real one.
    expect(mergeChat(chat('c1', 40, [msg('m1', 1)], ''), chat('c1', 30, [msg('m1', 1)], 'Kept')).title).toBe('Kept');
  });

  it('keeps only the last 40 messages of a long chat', () => {
    const many = (from: number) => Array.from({ length: 30 }, (_, i) => msg(`m${from + i}`, from + i));
    expect(mergeChat(chat('c1', 1, many(0)), chat('c1', 2, many(20))).messages).toHaveLength(40);
  });

  it('breaks an exact tie the same way from both sides', () => {
    const a = chat('c1', 20, [msg('m1', 1)], 'A title');
    const b = chat('c1', 20, [msg('m1', 1)], 'B title');
    expect(canonical(mergeChat(a, b))).toBe(canonical(mergeChat(b, a)));
  });

  it('keeps a chat deleted on one phone deleted, and new chats from both', () => {
    const base = { chats: { c1: chat('c1', 10), c2: chat('c2', 10) } };
    const local = { chats: { c2: chat('c2', 10), c3: chat('c3', 15) } }; // c1 deleted here, c3 new here
    const remote = { chats: { c1: chat('c1', 10), c2: chat('c2', 10), c4: chat('c4', 16) } };
    expect(Object.keys((mergeChats(base, local, remote) as { chats: object }).chats).sort()).toEqual(['c2', 'c3', 'c4']);
  });
});

describe('the review schedule', () => {
  const card = (over: Partial<CardStateLike> = {}): CardStateLike => ({ due: '2026-10-12', interval: 3, ease: 2.5, reps: 2, lapses: 0, born: '2026-10-08', last: '2026-10-09', ...over });

  it('keeps a card that is on only one phone', () => {
    const m = mergeRevision({ cards: { a: card() } }, { cards: { b: card({ reps: 1 }) } }) as { cards: Record<string, CardStateLike> };
    expect(Object.keys(m.cards).sort()).toEqual(['a', 'b']);
  });

  it('takes the copy that was reviewed more recently, whichever phone is "a"', () => {
    const older = card({ last: '2026-10-09', reps: 5, interval: 20 });
    const newer = card({ last: '2026-10-11', reps: 0, interval: 0, due: '2026-10-11', lapses: 1 });
    expect(mergeCardState(older, newer)).toMatchObject({ last: '2026-10-11', reps: 0, lapses: 1 });
    expect(mergeCardState(newer, older)).toEqual(mergeCardState(older, newer));
  });

  it('on the same day takes the one with more answers in a row, and counts lapses and birth the safe way', () => {
    const a = card({ last: '2026-10-10', reps: 1, lapses: 2, born: '2026-10-09' });
    const b = card({ last: '2026-10-10', reps: 3, lapses: 1, born: '2026-10-05' });
    expect(mergeCardState(a, b)).toMatchObject({ reps: 3, lapses: 2, born: '2026-10-05' });
    expect(mergeCardState(b, a)).toEqual(mergeCardState(a, b));
  });

  it('is the same whichever side is merged first, and merging a copy with itself changes nothing', () => {
    const x = { cards: { a: card(), b: card({ last: '2026-10-12', reps: 4 }) } };
    const y = { cards: { a: card({ last: '2026-10-10', reps: 3 }), c: card() } };
    expect(canonical(mergeRevision(x, y))).toBe(canonical(mergeRevision(y, x)));
    expect(canonical(mergeRevision(x, x))).toBe(canonical(x));
  });

  it('ignores a document that is not a schedule', () => {
    expect(mergeRevision({ cards: 'oops' }, { cards: { a: card() } })).toEqual({ cards: { a: card() } });
    expect(mergeRevision({}, {})).toEqual({ cards: {} });
  });

  it('keeps the document inside its size limit by dropping the least recently reviewed cards, the same ones on both phones', () => {
    const many = (prefix: string, day: string) => Object.fromEntries(Array.from({ length: MAX_REVISION_CARDS }, (_, i) => [`${prefix}${i}`, card({ last: day })]));
    const x = { cards: many('x', '2026-10-01') };
    const y = { cards: many('y', '2026-10-09') };
    const merged = mergeRevision(x, y) as { cards: Record<string, CardStateLike> };
    expect(Object.keys(merged.cards)).toHaveLength(MAX_REVISION_CARDS);
    expect(Object.keys(merged.cards).every((id) => id.startsWith('y'))).toBe(true);
    expect(canonical(merged)).toBe(canonical(mergeRevision(y, x)));
  });
});

describe('XP counted per device', () => {
  const doc = (totalXp: number, xpLedger?: Record<string, number>) => ({ totalXp, ...(xpLedger ? { xpLedger } : {}) });

  it('adds up what two phones earned while apart', () => {
    // Both started from 500 (the shared legacy entry); A earned 100 and B earned 60 without meeting.
    const a = doc(600, { legacy: 500, dA: 100 });
    const b = doc(560, { legacy: 500, dB: 60 });
    expect(mergeXp(a, b)).toEqual({ ledger: { legacy: 500, dA: 100, dB: 60 }, total: 660 });
    expect(mergeProgress(a, b)).toMatchObject({ totalXp: 660, xpLedger: { legacy: 500, dA: 100, dB: 60 } });
  });

  it('never counts the same XP twice: merging with a copy that already holds it changes nothing', () => {
    const a = doc(600, { legacy: 500, dA: 100 });
    const merged = mergeProgress(a, doc(560, { legacy: 500, dB: 60 }));
    // The phone that saved `merged` was killed before it remembered the save, then earned 10 more: it merges again.
    const a2 = doc(670, { legacy: 500, dA: 110, dB: 60 });
    expect(mergeXp(a2, merged as never).total).toBe(670);
    expect(mergeProgress(merged, merged)).toEqual(merged);
    expect(mergeProgress(merged, a)).toEqual(merged);
  });

  it('gives the same result whichever phone merges first', () => {
    const a = doc(630, { legacy: 500, dA: 130 });
    const b = doc(580, { legacy: 480, dB: 100 });
    expect(canonical(mergeProgress(a, b))).toBe(canonical(mergeProgress(b, a)));
    expect(mergeXp(a, b).total).toBe(500 + 130 + 100);
  });

  it('treats a total with no ledger (an older app, or XP from before the ledger) as legacy XP, taking the larger', () => {
    expect(mergeXp(doc(700), doc(500, { legacy: 500 }))).toEqual({ ledger: { legacy: 700 }, total: 700 });
    expect(mergeXp(doc(900), doc(600, { legacy: 500, dB: 100 }))).toEqual({ ledger: { legacy: 800, dB: 100 }, total: 900 });
    expect(mergeXp({}, {})).toEqual({ ledger: {}, total: 0 });
  });

  it('ignores junk in a ledger from the network and never lowers a total', () => {
    const junk = { totalXp: 100, xpLedger: { a: -5, b: 'lots', c: Number.NaN, d: 40 } };
    const merged = mergeXp(junk as never, doc(10));
    expect(merged.ledger).toEqual({ d: 40, legacy: 60 });
    expect(merged.total).toBe(100);
  });
});

describe('the per-day counts, per device', () => {
  const DAY = '2026-10-09';
  const day = (by: Record<string, { xp: number; questions: number; lessons: number; paths?: Record<string, { questions: number; lessons: number }> }>) => {
    const sum = Object.values(by).reduce((t, c) => ({ xp: t.xp + c.xp, questions: t.questions + c.questions, lessons: t.lessons + c.lessons }), { xp: 0, questions: 0, lessons: 0 });
    return { [DAY]: { ...sum, by } };
  };
  const total = (m: unknown) => (m as { daily: Record<string, { xp: number; questions: number; lessons: number; paths?: Record<string, { questions: number; lessons: number }> }> }).daily[DAY];

  it('adds up two phones used on the same day, so the weekly league sees all of it', () => {
    // Both phones had the same 30 XP / 6 questions for the day (the shared legacy share) and each earned more apart.
    const a = { daily: day({ legacy: { xp: 30, questions: 6, lessons: 0 }, dA: { xp: 20, questions: 4, lessons: 1 } }) };
    const b = { daily: day({ legacy: { xp: 30, questions: 6, lessons: 0 }, dB: { xp: 15, questions: 3, lessons: 0 } }) };
    expect(total(mergeProgress(a, b))).toMatchObject({ xp: 65, questions: 13, lessons: 1 });
  });

  it('counts each path’s questions and lessons per device too', () => {
    const a = { daily: day({ dA: { xp: 10, questions: 5, lessons: 0, paths: { GCE_AL: { questions: 5, lessons: 0 } } } }) };
    const b = { daily: day({ dB: { xp: 10, questions: 4, lessons: 1, paths: { GCE_AL: { questions: 3, lessons: 1 }, HND: { questions: 1, lessons: 0 } } } }) };
    expect(total(mergeProgress(a, b)).paths).toEqual({ GCE_AL: { questions: 8, lessons: 1 }, HND: { questions: 1, lessons: 0 } });
  });

  it('never counts the same activity twice, and gives the same result whichever phone merges first', () => {
    const a = { daily: day({ legacy: { xp: 30, questions: 6, lessons: 0 }, dA: { xp: 20, questions: 4, lessons: 1 } }) };
    const b = { daily: day({ legacy: { xp: 30, questions: 6, lessons: 0 }, dB: { xp: 15, questions: 3, lessons: 0 } }) };
    const merged = mergeProgress(a, b);
    expect(canonical(mergeProgress(b, a))).toBe(canonical(merged));
    expect(canonical(mergeProgress(merged, merged))).toBe(canonical(merged));
    // A phone that never heard it saved comes back with a little more of its own: still no double count.
    const a2 = { daily: day({ legacy: { xp: 30, questions: 6, lessons: 0 }, dA: { xp: 25, questions: 5, lessons: 1 }, dB: { xp: 15, questions: 3, lessons: 0 } }) };
    expect(total(mergeProgress(a2, merged))).toMatchObject({ xp: 70, questions: 14, lessons: 1 });
  });

  it('keeps a day from an older app (totals only) and never lowers it', () => {
    const old = { daily: { [DAY]: { xp: 50, questions: 9, lessons: 1 } } };
    const fresh = { daily: day({ dA: { xp: 10, questions: 2, lessons: 0 } }) };
    expect(total(mergeProgress(old, fresh))).toMatchObject({ xp: 50, questions: 9, lessons: 1 });
    // The newer phone had earned 10 of that 50 itself plus 40 before: nothing is lost when the old total is larger.
    const merged = mergeProgress(old, { daily: day({ legacy: { xp: 50, questions: 9, lessons: 1 }, dA: { xp: 10, questions: 2, lessons: 0 } }) });
    expect(total(merged)).toMatchObject({ xp: 60, questions: 11, lessons: 1 });
  });

  it('copes with junk in a day, and still trims to the last 30 days', () => {
    const junk = { daily: { [DAY]: { xp: 'lots', by: { x: 'y', z: { xp: -4, questions: Number.NaN } } }, '2026-07-01': { xp: 5 } } };
    const m = mergeProgress(junk as never, { daily: day({ dA: { xp: 7, questions: 1, lessons: 0 } }) }) as { daily: Record<string, unknown> };
    expect(total(m)).toMatchObject({ xp: 7, questions: 1 });
    expect(Object.keys(m.daily)).toEqual([DAY]);
  });
});

describe('an older app version saving over the account', () => {
  const DAY = '2026-10-09';

  it('loses nothing: the account’s breakdown is gone but every up-to-date phone still has its own share and puts it back', () => {
    // Two up-to-date phones had merged their copies; then an older app, which knows nothing of per-device counts, earned a
    // little and saved a document with only totals over the account's copy.
    const phoneA = { totalXp: 600, xpLedger: { legacy: 500, dA: 100 }, daily: { [DAY]: { xp: 30, questions: 6, lessons: 0, by: { legacy: { xp: 10, questions: 2, lessons: 0 }, dA: { xp: 20, questions: 4, lessons: 0 } } } } };
    const phoneB = { totalXp: 580, xpLedger: { legacy: 500, dB: 80 }, daily: { [DAY]: { xp: 25, questions: 5, lessons: 1, by: { legacy: { xp: 10, questions: 2, lessons: 0 }, dB: { xp: 15, questions: 3, lessons: 1 } } } } };
    const oldApp = { totalXp: 720, daily: { [DAY]: { xp: 60, questions: 11, lessons: 1 } } };

    const a = mergeProgress(phoneA, oldApp) as typeof phoneA;
    expect(a.totalXp).toBe(720);
    expect(a.daily[DAY]).toMatchObject({ xp: 60, questions: 11, lessons: 1 });
    // Phone B then merges what phone A saved, and its own share is added on top of what the old app had counted for it.
    const b = mergeProgress(phoneB, a) as typeof phoneA;
    // The old app's 720 held the shared 500 plus 120 of its own (and phone A's 100 it had pulled): 620 legacy, then B's 80.
    expect(b.xpLedger).toMatchObject({ legacy: 620 });
    expect(b.totalXp).toBe(620 + 100 + 80);
    expect(b.daily[DAY].xp).toBeGreaterThanOrEqual(60);
    // Nothing a phone had earned is below what it knew.
    expect(b.xpLedger).toMatchObject({ dA: 100, dB: 80 });
    expect(canonical(mergeProgress(a, b))).toBe(canonical(mergeProgress(b, a)));
  });
});

describe('the study log', () => {
  type Day = { by: Record<string, [number, number]>; note?: string; noteAt?: number };
  const log = (days: Record<string, Day>, weeklyGoal = 150, goalAt = 0) => ({ days, weeklyGoal, goalAt });
  const D = '2026-07-19';

  it('adds up two phones that studied on the same day', () => {
    const merged = mergeStudyLog(log({ [D]: { by: { a: [600, 10] } } }), log({ [D]: { by: { b: [900, 20] } } })) as { days: Record<string, Day> };
    expect(merged.days[D].by).toEqual({ a: [600, 10], b: [900, 20] });
  });

  it('keeps days only one phone has', () => {
    const merged = mergeStudyLog(log({ '2026-07-18': { by: { a: [60, 1] } } }), log({ [D]: { by: { b: [60, 2] } } })) as { days: Record<string, Day> };
    expect(Object.keys(merged.days).sort()).toEqual(['2026-07-18', D]);
  });

  it('takes the later save of the same phone\'s day, so a cleared day stays cleared', () => {
    const before = log({ [D]: { by: { a: [1800, 100] } } });
    const cleared = log({ [D]: { by: { a: [0, 200] } } });
    expect((mergeStudyLog(before, cleared) as { days: Record<string, Day> }).days[D].by.a).toEqual([0, 200]);
    expect((mergeStudyLog(cleared, before) as { days: Record<string, Day> }).days[D].by.a).toEqual([0, 200]);
  });

  it('takes the later note (an emptied one included) and the later goal', () => {
    const x = log({ [D]: { by: {}, note: 'old', noteAt: 1 } }, 120, 5);
    const y = log({ [D]: { by: {}, note: '', noteAt: 2 } }, 180, 9);
    const m = mergeStudyLog(x, y) as { days: Record<string, Day>; weeklyGoal: number; goalAt: number };
    expect(m.days[D].note).toBe('');
    expect(m).toMatchObject({ weeklyGoal: 180, goalAt: 9 });
    expect(mergeStudyLog(y, x)).toEqual(m);
  });

  it('lets a phone that never set a goal give way to one that did', () => {
    expect(mergeStudyLog(log({}, 150, 0), log({}, 90, 4))).toMatchObject({ weeklyGoal: 90, goalAt: 4 });
    expect(mergeStudyLog(log({}, 150, 0), log({}, 150, 0))).toMatchObject({ weeklyGoal: 150, goalAt: 0 });
  });

  it('gives the same result whichever phone merges, and again when merged twice', () => {
    const r = rng(7);
    for (let i = 0; i < 40; i += 1) {
      const make = () =>
        log(
          Object.fromEntries(
            DAYS.slice(0, 1 + r.int(4)).map((d) => [d, { by: Object.fromEntries(['a', 'b', 'c'].slice(0, 1 + r.int(3)).map((id) => [id, [r.int(3600), r.int(5)] as [number, number]])), ...(r.int(2) ? { note: r.pick(['x', 'y', '']), noteAt: r.int(5) } : {}) }]),
          ),
          r.pick([90, 120, 150]),
          r.int(4),
        );
      const a = make();
      const b = make();
      const ab = mergeStudyLog(a, b);
      expect(same(ab, mergeStudyLog(b, a))).toBe(true);
      expect(same(mergeStudyLog(ab, ab), ab)).toBe(true);
      expect(same(mergeStudyLog(ab, a), ab)).toBe(true);
    }
  });

  it('keeps only the newest 400 days', () => {
    const many = Object.fromEntries(Array.from({ length: 450 }, (_, i) => [`2025-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, { by: { a: [60, 1] as [number, number] } }]));
    const merged = mergeStudyLog(log(many), log({})) as { days: Record<string, Day> };
    expect(Object.keys(merged.days)).toHaveLength(400);
    expect(Object.keys(merged.days).sort()[0] > Object.keys(many).sort()[0]).toBe(true);
  });

  it('copes with a document of the wrong shape', () => {
    expect(mergeStudyLog({ days: 'oops' }, log({ [D]: { by: { a: [60, 1] } } }))).toMatchObject({ days: { [D]: { by: { a: [60, 1] } } } });
  });
});
