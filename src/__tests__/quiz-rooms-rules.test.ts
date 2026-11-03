import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { pickOfficial, roomSubjects, roomTopics, subjectQuestions } from '@/rooms/quiz/bank';
import { hasProfanity } from '@/rooms/quiz/profanity';
import {
  gameReward,
  isFocusRoomCode,
  movement,
  nextStatus,
  parseRoomCode,
  phaseLength,
  pollInterval,
  rankAll,
  SCORING,
  scoreAnswer,
  speedBonus,
  streakBonus,
  TIMING,
  type RoomStatus,
} from '@/rooms/quiz/rules';

const MIGRATION = readFileSync(join(__dirname, '../../supabase/migrations/0016_quiz_rooms.sql'), 'utf8');
const rule = (name: string) => Number(MIGRATION.match(new RegExp(`when '${name}'\\s+then (\\d+)`))?.[1]);

describe('the app and the database agree on the rules', () => {
  it('uses the same phase lengths and points as qr_rule', () => {
    expect(rule('countdown_ms')).toBe(TIMING.countdownMs);
    expect(rule('grace_ms')).toBe(TIMING.graceMs);
    expect(rule('lock_ms')).toBe(TIMING.lockMs);
    expect(rule('results_ms')).toBe(TIMING.resultsMs);
    expect(rule('next_ms')).toBe(TIMING.nextMs);
    expect(rule('here_sec')).toBe(TIMING.hereSec);
    expect(rule('auto_start_sec')).toBe(TIMING.autoStartSec);
    expect(rule('points')).toBe(SCORING.points);
    expect(rule('speed_max')).toBe(SCORING.speedMax);
    expect(rule('streak3')).toBe(SCORING.streak3);
    expect(rule('streak5')).toBe(SCORING.streak5);
  });
});

describe('scoring', () => {
  it('pays 100 for a right answer plus up to 50 for speed, and nothing for a wrong or missing one', () => {
    expect(scoreAnswer({ correct: true, responseMs: 0, limitMs: 20_000, streakBefore: 0 })).toEqual({ points: 150, speedBonus: 50, streakBonus: 0, streak: 1 });
    expect(scoreAnswer({ correct: true, responseMs: 5000, limitMs: 20_000, streakBefore: 0 }).speedBonus).toBe(38);
    expect(scoreAnswer({ correct: true, responseMs: 20_000, limitMs: 20_000, streakBefore: 0 })).toEqual({ points: 100, speedBonus: 0, streakBonus: 0, streak: 1 });
    expect(scoreAnswer({ correct: false, responseMs: 1000, limitMs: 20_000, streakBefore: 4 })).toEqual({ points: 0, speedBonus: 0, streakBonus: 0, streak: 0 });
  });

  it('never gives a speed bonus outside 0 to 50, whatever the time says', () => {
    expect(speedBonus(-500, 20_000)).toBe(50);
    expect(speedBonus(99_999, 20_000)).toBe(0);
    expect(speedBonus(1000, 0)).toBe(0);
  });

  it('adds 25 on the 3rd and 4th right answer in a row and 50 from the 5th', () => {
    expect([1, 2, 3, 4, 5, 6, 10].map(streakBonus)).toEqual([0, 0, 25, 25, 50, 50, 50]);
    let streak = 0;
    const bonuses = [true, true, true, true, true, false, true].map((correct) => {
      const s = scoreAnswer({ correct, responseMs: 20_000, limitMs: 20_000, streakBefore: streak });
      streak = s.streak;
      return s.streakBonus;
    });
    expect(bonuses).toEqual([0, 0, 25, 25, 50, 0, 0]);
  });

  it('ranks by score, then correct answers, then lower total time, and shares a rank on a full tie', () => {
    const ranked = rankAll([
      { id: 'a', score: 300, correct: 3, totalMs: 9000 },
      { id: 'b', score: 300, correct: 3, totalMs: 7000 },
      { id: 'c', score: 300, correct: 2, totalMs: 1000 },
      { id: 'd', score: 300, correct: 3, totalMs: 7000 },
      { id: 'e', score: 450, correct: 3, totalMs: 20_000 },
    ]);
    expect(ranked.map((p) => [p.id, p.rank])).toEqual([['e', 1], ['b', 2], ['d', 2], ['a', 4], ['c', 5]]);
  });

  it('says how a rank moved', () => {
    expect(movement(5, 2)).toBe('up');
    expect(movement(1, 4)).toBe('down');
    expect(movement(3, 3)).toBe('same');
    expect(movement(null, 1)).toBe('new');
  });

  it('pays a game the way qr_finish does', () => {
    expect(gameReward({ correct: 5, rank: 1, players: 2, awards: 4 })).toEqual({ xp: 35, coins: 70 });
    expect(gameReward({ correct: 5, rank: 1, players: 1, awards: 0 })).toEqual({ xp: 20, coins: 5 });
    expect(gameReward({ correct: 0, rank: 6, players: 6, awards: 0 })).toEqual({ xp: 10, coins: 5 });
  });
});

describe('the state machine', () => {
  it('goes countdown, question, locked, results, next ... finished, and waits in waiting', () => {
    const walk: RoomStatus[] = [];
    let s: RoomStatus | null = 'countdown';
    let index = 0;
    while (s && walk.length < 20) {
      walk.push(s);
      const n: RoomStatus | null = nextStatus(s, index, 2);
      if (s === 'next') index += 1;
      s = n;
    }
    expect(walk).toEqual(['countdown', 'question', 'locked', 'results', 'next', 'question', 'locked', 'results', 'finished']);
    expect(nextStatus('waiting', 0, 5)).toBeNull();
    expect(nextStatus('closed', 0, 5)).toBeNull();
  });

  it('gives a question its time plus the network grace, and checks often while it is open', () => {
    expect(phaseLength('question', 20)).toBe(20_500);
    expect(phaseLength('countdown', 20)).toBe(4000);
    expect(phaseLength('waiting', 20)).toBeNull();
    expect(pollInterval('question')).toBe(1000);
    expect(pollInterval('waiting')).toBeGreaterThan(pollInterval('question'));
    expect(pollInterval('closed')).toBe(0);
  });
});

describe('room codes', () => {
  it('reads a code typed or pasted any way, and refuses look-alikes and other shapes', () => {
    expect(parseRoomCode('BOSH-7K9P')).toBe('BOSH-7K9P');
    expect(parseRoomCode(' bosh 7k9p ')).toBe('BOSH-7K9P');
    expect(parseRoomCode('7k9p')).toBe('BOSH-7K9P');
    expect(parseRoomCode('BOSH-7K0P')).toBeNull();
    expect(parseRoomCode('BOSH-7K9')).toBeNull();
    expect(parseRoomCode(1234)).toBeNull();
    expect(isFocusRoomCode('k7m-3qp')).toBe(true);
  });
});

describe('the official question bank', () => {
  it('lists subjects with and without questions, and topics from the course units', () => {
    const ol = roomSubjects('GCE_OL');
    expect(ol.find((s) => s.id === 'ol-math')?.official).toBe(true);
    expect(roomSubjects('HND').every((s) => !s.official)).toBe(true);
    expect(roomTopics('GCE_OL', 'ol-math').length).toBeGreaterThan(1);
  });

  it('picks the topic and difficulty asked for first, and says when it had to look nearby', () => {
    const topic = roomTopics('GCE_OL', 'ol-math')[0];
    const exact = pickOfficial({ level: 'GCE_OL', subject: 'ol-math', topic, difficulty: 'mixed', count: 2, seed: 's' });
    expect(exact.questions.every((q) => q.topic === topic)).toBe(true);
    const all = subjectQuestions('GCE_OL', 'ol-math').length;
    const big = pickOfficial({ level: 'GCE_OL', subject: 'ol-math', topic, difficulty: 'easy', count: all, seed: 's' });
    expect(big.questions.length).toBe(all);
    expect(big.relaxed).toBe(true);
    // The same seed gives the same questions; avoided ones come last.
    const again = pickOfficial({ level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'mixed', count: 3, seed: 's' });
    expect(pickOfficial({ level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'mixed', count: 3, seed: 's' }).questions.map((q) => q.id)).toEqual(again.questions.map((q) => q.id));
    const fresh = pickOfficial({ level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'mixed', count: 3, seed: 's', avoid: again.questions.map((q) => q.prompt) });
    expect(fresh.questions.some((q) => again.questions.includes(q))).toBe(false);
  });
});

describe('the word filter', () => {
  it('catches swearing in English, French and Pidgin, also when disguised', () => {
    for (const bad of ['you are shit', 'f u c k', 'fuuuuck', 'sh1t', 'espèce de connard', 'putain', 'ashawo', 'kys']) expect({ bad, caught: hasProfanity(bad) }).toEqual({ bad, caught: true });
  });

  it('leaves study words alone', () => {
    for (const ok of ['Charles Dickens wrote novels', 'retardation is negative acceleration', 'sex chromosomes', 'class assignment', 'pros and cons', 'Scunthorpe is a town', 'technique unique', 'Maths night', 'Nigeria and Niger', 'Assessment', 'Cocktail of acids']) {
      expect({ ok, caught: hasProfanity(ok) }).toEqual({ ok, caught: false });
    }
  });
});
