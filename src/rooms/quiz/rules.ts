/**
 * The rules of a quiz battle, for the app and the server alike. No imports on purpose: the app must never import
 * the server's modules, and both read this file.
 *
 * The database is the referee (supabase/migrations/0016_quiz_rooms.sql: `qr_rule`, `qr_score`, `qr_finish`): these copies
 * explain the numbers on screen and are checked against the migration by src/__tests__/quiz-rooms-rules.test.ts.
 */

export const LEVELS = ['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as const;
export type RoomLevel = (typeof LEVELS)[number];
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'mixed'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const ROOM_LANGUAGES = ['en', 'fr'] as const;
export type RoomLanguage = (typeof ROOM_LANGUAGES)[number];
export const SOURCES = ['official', 'custom', 'ai'] as const;
export type QuestionSource = (typeof SOURCES)[number];
export const MODES = ['classic', 'teams'] as const;
export type RoomMode = (typeof MODES)[number];
export const VISIBILITIES = ['public', 'private'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** What the create screen offers. */
export const QUESTION_COUNTS = [5, 10, 15, 20] as const;
export const TIME_OPTIONS = [10, 15, 20, 30, 45, 60] as const;
export const MAX_PLAYER_OPTIONS = [2, 4, 6, 8, 12, 16, 20] as const;
/** One AI request writes at most this many questions (src/server/practice.ts). */
export const AI_MAX_QUESTIONS = 10;
export const CUSTOM_MIN_QUESTIONS = 3;
export const CUSTOM_MAX_QUESTIONS = 20;
export const NAME_MAX = 40;
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 32;
export const CHAT_MAX = 200;

export const REACTIONS = ['clap', 'fire', 'wow', 'laugh', 'heart', 'think'] as const;
export type Reaction = (typeof REACTIONS)[number];
/** Spectators cheer, nothing more. */
export const SPECTATOR_REACTIONS: readonly Reaction[] = ['clap', 'wow'];
export const REPORT_REASONS = ['abuse', 'cheating', 'spam', 'name', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const AWARDS = ['speed_demon', 'brain_master', 'unstoppable', 'sharp_shooter', 'most_improved'] as const;
export type Award = (typeof AWARDS)[number];
export const ACHIEVEMENTS = ['champion', 'hot_streak', 'global_learner', 'social_scholar', 'quiz_warrior'] as const;
export type Achievement = (typeof ACHIEVEMENTS)[number];
export const TEAMS = ['red', 'blue'] as const;
export type Team = (typeof TEAMS)[number];

/** Phase lengths, as in `qr_rule`. */
export const TIMING = {
  countdownMs: 4000,
  graceMs: 500,
  lockMs: 1500,
  resultsMs: 7000,
  nextMs: 1500,
  hereSec: 20,
  autoStartSec: 20,
} as const;

export const SCORING = { points: 100, speedMax: 50, streak3: 25, streak5: 50 } as const;
/** An achievement streak (Hot Streak) and the Unstoppable award's floor. */
export const HOT_STREAK = 10;
export const UNSTOPPABLE_STREAK = 5;

/* ------------------------------------------------------------------ the state machine */

export const STATUSES = ['waiting', 'countdown', 'question', 'locked', 'results', 'next', 'finished', 'closed'] as const;
export type RoomStatus = (typeof STATUSES)[number];

/** The names the design uses for each phase. */
export const PHASE_NAMES: Record<RoomStatus, string> = {
  waiting: 'WAITING',
  countdown: 'COUNTDOWN',
  question: 'QUESTION_ACTIVE',
  locked: 'ANSWER_LOCKED',
  results: 'QUESTION_RESULTS',
  next: 'NEXT_QUESTION',
  finished: 'FINISHED',
  closed: 'CLOSED',
};

/** A game is being played (not waiting, not over). */
export const isPlaying = (s: RoomStatus): boolean => s === 'countdown' || s === 'question' || s === 'locked' || s === 'results' || s === 'next';

/**
 * Where a phase goes when its time is up (`qr_advance`). `waiting` only leaves when the host starts (or a Quick Match room
 * fills up), and `finished` / `closed` are the end.
 */
export function nextStatus(status: RoomStatus, index: number, total: number): RoomStatus | null {
  switch (status) {
    case 'countdown':
      return 'question';
    case 'question':
      return 'locked';
    case 'locked':
      return 'results';
    case 'results':
      return index + 1 >= total ? 'finished' : 'next';
    case 'next':
      return 'question';
    default:
      return null;
  }
}

/** How long a phase lasts once it has begun (ms); null for phases that wait for someone. */
export function phaseLength(status: RoomStatus, timePerQuestionSec: number): number | null {
  switch (status) {
    case 'countdown':
      return TIMING.countdownMs;
    case 'question':
      return timePerQuestionSec * 1000 + TIMING.graceMs;
    case 'locked':
      return TIMING.lockMs;
    case 'results':
      return TIMING.resultsMs;
    case 'next':
      return TIMING.nextMs;
    default:
      return null;
  }
}

/** How often the app reads the room: often while a question is open or about to be, gently otherwise. */
export function pollInterval(status: RoomStatus | null): number {
  if (status === 'countdown' || status === 'question' || status === 'locked' || status === 'next') return 1000;
  if (status === 'results') return 1500;
  if (status === 'finished') return 5000;
  if (status === 'closed') return 0;
  return 2500;
}

/* ------------------------------------------------------------------ scoring */

/** Up to 50 for a correct answer, in proportion to the time that was left when the server received it. */
export function speedBonus(responseMs: number, limitMs: number): number {
  if (!(limitMs > 0)) return 0;
  const left = 1 - Math.min(Math.max(responseMs, 0), limitMs) / limitMs;
  // Postgres rounds halves away from zero, like Math.round for positive numbers.
  return Math.max(0, Math.min(SCORING.speedMax, Math.round(SCORING.speedMax * left)));
}

/** +25 while on a streak of 3 or 4 correct answers in a row, +50 from 5 in a row on. */
export const streakBonus = (streak: number): number => (streak >= 5 ? SCORING.streak5 : streak >= 3 ? SCORING.streak3 : 0);

export interface ScoredAnswer {
  points: number;
  speedBonus: number;
  streakBonus: number;
  /** The streak after this answer. */
  streak: number;
}

export function scoreAnswer(input: { correct: boolean; responseMs: number; limitMs: number; streakBefore: number }): ScoredAnswer {
  if (!input.correct) return { points: 0, speedBonus: 0, streakBonus: 0, streak: 0 };
  const streak = input.streakBefore + 1;
  const speed = speedBonus(input.responseMs, input.limitMs);
  const bonus = streakBonus(streak);
  return { points: SCORING.points + speed + bonus, speedBonus: speed, streakBonus: bonus, streak };
}

export interface Rankable {
  score: number;
  correct: number;
  /** Total response time in ms; an unanswered question counts as all its time. */
  totalMs: number;
}

/** Ranks by score, then correct answers, then the lower total time. Players level on all three share a rank (1, 1, 3). */
export function rankAll<T extends Rankable>(players: readonly T[]): (T & { rank: number })[] {
  const order = [...players].sort((a, b) => b.score - a.score || b.correct - a.correct || a.totalMs - b.totalMs);
  return order.map((p, i) => {
    let first = i;
    while (first > 0 && order[first - 1].score === p.score && order[first - 1].correct === p.correct && order[first - 1].totalMs === p.totalMs) first -= 1;
    return { ...p, rank: first + 1 };
  });
}

export type Movement = 'up' | 'down' | 'same' | 'new';

export function movement(prevRank: number | null | undefined, rank: number | null | undefined): Movement {
  if (rank == null) return 'same';
  if (prevRank == null) return 'new';
  return rank < prevRank ? 'up' : rank > prevRank ? 'down' : 'same';
}

/** The game's rewards (as `qr_finish` pays them). */
export function gameReward(input: { correct: number; rank: number; players: number; awards: number }): { xp: number; coins: number } {
  const podium = input.players >= 2;
  const xpBonus = podium ? ([0, 15, 10, 5][input.rank] ?? 0) : 0;
  const coinBonus = podium ? ([0, 25, 15, 10][input.rank] ?? 0) : 0;
  return { xp: 10 + 2 * input.correct + xpBonus, coins: 5 + coinBonus + 10 * input.awards };
}

/* ------------------------------------------------------------------ codes */

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A quiz-room code as a student might type it: "bosh 7k9p", "BOSH-7K9P" or just "7K9P". */
export function parseRoomCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.toUpperCase().replace(/[\s-]+/g, '');
  const body = raw.startsWith('BOSH') && raw.length === 8 ? raw.slice(4) : raw;
  if (body.length !== 4 || ![...body].every((c) => CODE_ALPHABET.includes(c))) return null;
  return `BOSH-${body}`;
}

/** Short codes of the focus-timer rooms (6 characters) are a different kind of room. */
export const isFocusRoomCode = (input: unknown): boolean => typeof input === 'string' && /^[A-Z0-9]{6}$/.test(input.toUpperCase().replace(/[\s-]+/g, ''));

/* ------------------------------------------------------------------ countries */

/**
 * Countries a student can choose to show beside their name (a flag is never guessed from their location). Ordered for
 * BoshPlus's students: Cameroon and its neighbours first.
 */
export const COUNTRIES = ['CM', 'NG', 'TD', 'CF', 'GA', 'CG', 'GQ', 'CD', 'GH', 'CI', 'SN', 'BJ', 'TG', 'BF', 'ML', 'NE', 'RW', 'KE', 'ZA', 'FR', 'GB', 'BE', 'CA', 'DE', 'US'] as const;
export type Country = (typeof COUNTRIES)[number];
export const isCountry = (v: unknown): v is Country => typeof v === 'string' && (COUNTRIES as readonly string[]).includes(v);
