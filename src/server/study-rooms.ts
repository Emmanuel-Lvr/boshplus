import { getSubject } from '@/academic/subjects';
import { harder, pickOfficial, subjectQuestions } from '@/rooms/quiz/bank';
import { hasProfanity } from '@/rooms/quiz/profanity';
import {
  ACHIEVEMENTS,
  AI_MAX_QUESTIONS,
  AWARDS,
  CHAT_MAX,
  CUSTOM_MAX_QUESTIONS,
  CUSTOM_MIN_QUESTIONS,
  DIFFICULTIES,
  isCountry,
  LEVELS,
  MAX_PLAYER_OPTIONS,
  MODES,
  NAME_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  parseRoomCode,
  QUESTION_COUNTS,
  REACTIONS,
  REPORT_REASONS,
  ROOM_LANGUAGES,
  SOURCES,
  STATUSES,
  TEAMS,
  TIME_OPTIONS,
  VISIBILITIES,
  type Difficulty,
  type Reaction,
  type ReportReason,
  type RoomStatus,
} from '@/rooms/quiz/rules';
import type {
  ChatMessage,
  CustomQuestion,
  ExploreFilters,
  FinalResults,
  GameDetail,
  HistoryGame,
  LiveStats,
  NewRoomInput,
  OpenQuestion,
  Player,
  QuickMatchInput,
  RematchKind,
  Reveal,
  RewardsSummary,
  RoomCard,
  RoomEvent,
  RoomInfo,
  RoomPeek,
  RoomState,
} from '@/rooms/quiz/types';

import { cleanText, isId } from './community';
import { localCheck } from './community-safety';
import { boardName } from './league';
import { generatePractice } from './practice';
import { rpc, type DbConfig } from './supabase';
import { hasKey, pickProvider } from './tutor-providers';

/**
 * Study Room quiz battles, server side. The rules live in Postgres (supabase/migrations/0016_quiz_rooms.sql); this file
 * checks what a student sends, finds the questions for a room (our own bank, the AI writer or the host's own), and makes
 * the database's answers safe for the app (clean names, known values only, no account ids).
 */

/* ------------------------------------------------------------------ checking what the app sends */

const oneOf = <T extends string | number>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);
const str = (v: unknown, max: number): string => cleanText(v, max);

export type Parsed<T> = T | { error: string };
export const failed = <T>(p: Parsed<T>): p is { error: string } => typeof p === 'object' && p !== null && 'error' in p && typeof (p as { error: unknown }).error === 'string' && Object.keys(p as object).length === 1;

/** Text a student wrote that others will read: no contact details, no swearing. Returns the reason it was refused, or null. */
export function textProblem(text: string): string | null {
  if (localCheck(text)) return 'Please keep phone numbers, e-mail addresses and links out of study rooms.';
  if (hasProfanity(text)) return 'Please keep it friendly: that word is not allowed in study rooms.';
  return null;
}

export const subjectAllowed = (level: string, id: unknown): id is string => typeof id === 'string' && getSubject(id)?.academicPath === level;

export function parseCustomQuestions(input: unknown): Parsed<CustomQuestion[]> {
  if (!Array.isArray(input) || input.length < CUSTOM_MIN_QUESTIONS || input.length > CUSTOM_MAX_QUESTIONS) {
    return { error: `Write between ${CUSTOM_MIN_QUESTIONS} and ${CUSTOM_MAX_QUESTIONS} questions.` };
  }
  const out: CustomQuestion[] = [];
  for (const [i, raw] of input.entries()) {
    const q = (raw ?? {}) as Record<string, unknown>;
    const prompt = str(q.prompt, 300);
    const options = Array.isArray(q.options) ? q.options.map((o) => str(o, 120)) : [];
    const explanation = str(q.explanation, 300);
    if (prompt.length < 3) return { error: `Question ${i + 1} needs a question.` };
    if (options.length < 2 || options.length > 4 || options.some((o) => !o)) return { error: `Question ${i + 1} needs 2 to 4 answers.` };
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return { error: `Question ${i + 1} has the same answer twice.` };
    if (typeof q.correct !== 'number' || !Number.isInteger(q.correct) || q.correct < 0 || q.correct >= options.length) return { error: `Mark the right answer of question ${i + 1}.` };
    const problem = textProblem([prompt, ...options, explanation].join('\n'));
    if (problem) return { error: `Question ${i + 1}: ${problem}` };
    out.push({ prompt, options, correct: q.correct, ...(explanation ? { explanation } : {}) });
  }
  return out;
}

/** Room settings as the app sends them, checked against the lists the app offers. */
export function parseSettings(input: unknown, { quick = false }: { quick?: boolean } = {}): Parsed<NewRoomInput> {
  const b = (input ?? {}) as Record<string, unknown>;
  const name = str(b.name, NAME_MAX);
  if (!name) return { error: 'Give your room a name.' };
  if (textProblem(name)) return { error: 'Please choose another name for your room.' };
  if (!oneOf(VISIBILITIES, b.visibility)) return { error: 'Choose public or private.' };
  const mode = b.mode === undefined ? 'classic' : b.mode;
  if (!oneOf(MODES, mode)) return { error: 'Choose a game mode.' };
  if (!oneOf(LEVELS, b.level)) return { error: 'Choose a level.' };
  if (!subjectAllowed(b.level, b.subject)) return { error: 'Choose a subject from the list.' };
  const topic = b.topic === null || b.topic === undefined || b.topic === '' ? null : str(b.topic, 120);
  if (topic && textProblem(topic)) return { error: 'Please choose another topic.' };
  if (!oneOf(DIFFICULTIES, b.difficulty)) return { error: 'Choose a difficulty.' };
  if (!oneOf(ROOM_LANGUAGES, b.language)) return { error: 'Choose a language.' };
  if (!oneOf(SOURCES, b.source)) return { error: 'Choose where the questions come from.' };
  if (!oneOf(TIME_OPTIONS, b.timePerQuestion)) return { error: 'Choose the time for each question.' };
  if (!oneOf(MAX_PLAYER_OPTIONS, b.maxPlayers)) return { error: 'Choose how many players.' };
  let questions: CustomQuestion[] | undefined;
  let questionCount: number;
  if (b.source === 'custom') {
    if (b.visibility !== 'private') return { error: 'Your own questions are for private rooms.' };
    const parsed = parseCustomQuestions(b.questions);
    if (failed(parsed)) return parsed;
    questions = parsed;
    questionCount = parsed.length;
  } else {
    if (!oneOf(QUESTION_COUNTS, b.questionCount)) return { error: 'Choose how many questions.' };
    questionCount = b.source === 'ai' ? Math.min(b.questionCount, AI_MAX_QUESTIONS) : b.questionCount;
  }
  let password: string | undefined;
  if (b.password !== undefined && b.password !== null) {
    if (typeof b.password !== 'string') return { error: 'That password cannot be used.' };
    const p = b.password.trim();
    if (p && (p.length < PASSWORD_MIN || p.length > PASSWORD_MAX)) return { error: `A password has ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.` };
    password = p;
  }
  let scheduledAt: string | null = null;
  if (typeof b.scheduledAt === 'string') {
    const at = Date.parse(b.scheduledAt);
    if (!Number.isFinite(at) || at < Date.now() - 60_000 || at > Date.now() + 7 * 86400_000) return { error: 'Choose a start time in the next 7 days.' };
    scheduledAt = new Date(at).toISOString();
  }
  const isPrivate = b.visibility === 'private';
  return {
    name,
    visibility: b.visibility,
    mode,
    level: b.level,
    subject: b.subject,
    topic,
    difficulty: b.difficulty,
    language: b.language,
    questionCount,
    timePerQuestion: b.timePerQuestion,
    maxPlayers: b.maxPlayers,
    source: b.source,
    // A password and host approval are for private rooms; a Quick Match room has neither.
    ...(isPrivate && !quick && password !== undefined ? { password } : {}),
    approval: isPrivate && !quick && b.approval === true,
    chat: b.chat !== false,
    scheduledAt,
    ...(questions ? { questions } : {}),
  };
}

export function parseQuickMatch(input: unknown): Parsed<QuickMatchInput> {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!oneOf(LEVELS, b.level)) return { error: 'Choose a level.' };
  if (!subjectAllowed(b.level, b.subject)) return { error: 'Choose a subject from the list.' };
  if (!oneOf(DIFFICULTIES, b.difficulty)) return { error: 'Choose a difficulty.' };
  if (!oneOf(ROOM_LANGUAGES, b.language)) return { error: 'Choose a language.' };
  const topic = b.topic ? str(b.topic, 120) : null;
  return { level: b.level, subject: b.subject, topic: topic || null, difficulty: b.difficulty, language: b.language };
}

export function parseFilters(params: URLSearchParams): ExploreFilters {
  const get = (k: string) => params.get(k) ?? '';
  const sort = get('sort');
  return {
    q: str(get('q'), 60),
    level: oneOf(LEVELS, get('level')) ? (get('level') as ExploreFilters['level']) : '',
    subject: /^[a-z0-9-]{1,80}$/.test(get('subject')) ? get('subject') : '',
    topic: str(get('topic'), 120),
    difficulty: oneOf(DIFFICULTIES, get('difficulty')) ? (get('difficulty') as Difficulty) : '',
    language: oneOf(ROOM_LANGUAGES, get('language')) ? (get('language') as 'en' | 'fr') : '',
    status: get('status') === 'waiting' || get('status') === 'playing' ? (get('status') as 'waiting' | 'playing') : '',
    free: get('free') === '1',
    sort: sort === 'newest' || sort === 'soon' || sort === 'players' ? sort : 'popular',
  };
}

export const parseRoomId = (v: unknown): string | null => (isId(v) ? v : null);
export const parseCountry = (v: unknown): string | null => (isCountry(v) ? v : null);
export const parseReaction = (v: unknown): Reaction | null => (oneOf(REACTIONS, v) ? v : null);
export const parseReason = (v: unknown): ReportReason | null => (oneOf(REPORT_REASONS, v) ? v : null);
export const parseRematch = (v: unknown): RematchKind | null => (v === 'new' || v === 'same' || v === 'harder' || v === 'topic' ? v : null);
export const HOST_ACTIONS = ['lock', 'unlock', 'remove', 'promote', 'approve', 'deny', 'end', 'new_code', 'chat', 'approval', 'team'] as const;
export type HostAction = (typeof HOST_ACTIONS)[number];
export const parseHostAction = (v: unknown): HostAction | null => (oneOf(HOST_ACTIONS, v) ? v : null);

export function parseChat(v: unknown): Parsed<string> {
  const body = str(v, CHAT_MAX);
  if (!body) return { error: 'Write a message first.' };
  const problem = textProblem(body);
  return problem ? { error: problem } : body;
}

/* ------------------------------------------------------------------ finding questions */

/** A question as the database stores it for a room. */
export interface RoomQuestion {
  ref: string;
  kind: 'mcq';
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
}

export interface QuestionSet {
  questions: RoomQuestion[];
  note: 'fallback' | 'relaxed' | null;
}

const explanationText = (parts: { text: string }[]): string => parts.map((p) => p.text).join('').trim().slice(0, 1500);

function official(s: Pick<NewRoomInput, 'level' | 'subject' | 'topic' | 'difficulty'>, count: number, seed: string, avoid?: readonly string[]): QuestionSet {
  const { questions, relaxed } = pickOfficial({ level: s.level, subject: s.subject, topic: s.topic, difficulty: s.difficulty, count, seed, avoid });
  return {
    questions: questions.map((q) => ({ ref: q.id, kind: 'mcq', prompt: q.prompt, options: q.options, correct: q.correct, explanation: explanationText(q.explanation) })),
    note: relaxed ? 'relaxed' : null,
  };
}

export interface QuestionDeps {
  /** The AI writer (src/server/practice.ts); swapped in tests. */
  writeAi?: typeof generatePractice;
  aiAvailable?: () => boolean;
}

/**
 * The questions for a room. Official: our bank. Custom: the host's own (already checked). AI: Professor Ollie writes them
 * for the topic; when that fails, official questions are used and the room says so ('fallback'). An empty result means
 * there are no questions to be had (the route answers `no_questions`).
 */
export async function questionsFor(s: NewRoomInput, seed: string, deps: QuestionDeps = {}, avoid?: readonly string[]): Promise<QuestionSet> {
  if (s.source === 'custom') {
    return { questions: (s.questions ?? []).map((q, i) => ({ ref: `custom:${i}`, kind: 'mcq', prompt: q.prompt, options: q.options, correct: q.correct, explanation: q.explanation ?? '' })), note: null };
  }
  if (s.source === 'ai') {
    const available = deps.aiAvailable ?? (() => hasKey(pickProvider()));
    if (available()) {
      try {
        const write = deps.writeAi ?? generatePractice;
        const subjectName = getSubject(s.subject)?.name ?? s.subject;
        const written = await write({
          profile: { path: s.level, subjects: [s.subject] },
          subjectId: s.subject,
          topic: s.topic ?? subjectName,
          hint: s.difficulty === 'mixed' ? undefined : `Make the questions ${s.difficulty}.`,
          language: s.language,
          count: Math.min(s.questionCount, AI_MAX_QUESTIONS),
        });
        const questions = written.map((q, i) => ({ ref: `ai:${i}`, kind: 'mcq' as const, prompt: q.prompt, options: q.options, correct: q.correct, explanation: q.explanation }));
        if (questions.length > 0) {
          // A few short: topped up from our bank when it has the subject.
          const missing = s.questionCount - questions.length;
          const extra = missing > 0 ? official(s, missing, seed).questions : [];
          return { questions: [...questions, ...extra], note: null };
        }
      } catch (error) {
        console.warn('[study-rooms] AI questions failed, using official ones:', error instanceof Error ? error.message : error);
      }
    }
    const backup = official(s, s.questionCount, seed, avoid);
    return { questions: backup.questions, note: backup.questions.length ? 'fallback' : null };
  }
  return official(s, s.questionCount, seed, avoid);
}

/** The settings and questions of a rematch. `topic` is only used for the 'topic' kind. */
export function rematchSettings(base: NewRoomInput, kind: RematchKind, topic: string | null): NewRoomInput {
  if (kind === 'harder') return { ...base, difficulty: harder(base.difficulty) };
  if (kind === 'topic') return { ...base, topic };
  return base;
}

/** Official questions exist for this subject (otherwise the create screen offers only AI or custom questions). */
export const hasOfficial = (level: NewRoomInput['level'], subject: string): boolean => subjectQuestions(level, subject).length > 0;

/* ------------------------------------------------------------------ making the database's answers safe */

const num = (v: unknown, min = 0, max = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : min);
const optNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
const iso = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);
const pid = (v: unknown): string | null => (isId(v) ? v : null);
const avatar = (v: unknown): string | null => (typeof v === 'string' && /^[a-z0-9-]{1,30}$/.test(v) ? v : null);
const country = (v: unknown): string | null => (isCountry(v) ? v : null);
const team = (v: unknown) => (oneOf(TEAMS, v) ? v : null);
const role = (v: unknown): Player['role'] => (v === 'host' || v === 'spectator' ? v : 'player');
const awards = (v: unknown) => (Array.isArray(v) ? v.filter((a): a is (typeof AWARDS)[number] => oneOf(AWARDS, a)) : []);
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

function shapeRoom(r: any): RoomInfo | null {
  if (!r || !isId(r.id) || !oneOf(STATUSES, r.status)) return null;
  return {
    id: r.id,
    code: parseRoomCode(r.code),
    name: boardSafe(r.name, NAME_MAX, 'Study room'),
    visibility: r.visibility === 'public' ? 'public' : 'private',
    mode: r.mode === 'teams' ? 'teams' : 'classic',
    level: oneOf(LEVELS, r.level) ? r.level : 'GCE_OL',
    subject: typeof r.subject === 'string' ? r.subject : '',
    topic: typeof r.topic === 'string' ? r.topic : null,
    difficulty: oneOf(DIFFICULTIES, r.difficulty) ? r.difficulty : 'mixed',
    language: r.language === 'fr' ? 'fr' : 'en',
    questionCount: num(r.questionCount, 1, 30),
    timePerQuestion: num(r.timePerQuestion, 5, 120),
    maxPlayers: num(r.maxPlayers, 2, 50),
    source: oneOf(SOURCES, r.source) ? r.source : 'official',
    hasPassword: r.hasPassword === true,
    approval: r.approval === true,
    locked: r.locked === true,
    chat: r.chat === true,
    quick: r.quick === true,
    status: r.status as RoomStatus,
    phaseEndsAt: iso(r.phaseEndsAt),
    index: num(r.index, 0, 29),
    sessionId: isId(r.sessionId) ? r.sessionId : null,
    sessionNumber: num(r.sessionNumber, 0),
    startedAt: iso(r.startedAt),
    autoStartAt: iso(r.autoStartAt),
    scheduledAt: iso(r.scheduledAt),
    closedReason: oneOf(['host_ended', 'host_left', 'abandoned', 'idle', 'empty'] as const, r.closedReason) ? r.closedReason : null,
    questionsNote: r.questionsNote === 'fallback' || r.questionsNote === 'relaxed' ? r.questionsNote : null,
  };
}

/** A room name typed by its host: checked when saved, and again here in case the rules changed since. */
function boardSafe(v: unknown, max: number, fallback: string): string {
  const s = cleanText(v, max);
  return s && !textProblem(s) ? s : fallback;
}

function shapePlayer(p: any): Player | null {
  const id = pid(p?.pid);
  if (!id) return null;
  return {
    pid: id,
    name: boardName(p.name),
    avatar: avatar(p.avatar),
    country: country(p.country),
    role: role(p.role),
    team: team(p.team),
    ready: p.ready === true,
    here: p.here === true,
    you: p.you === true,
    left: p.left === true,
    score: num(p.score),
    rank: optNum(p.rank),
    prevRank: optNum(p.prevRank),
    correct: num(p.correct),
    streak: num(p.streak),
    answered: p.answered === true,
  };
}

function shapeQuestion(q: any): OpenQuestion | null {
  if (!q || typeof q.index !== 'number') return null;
  const out: OpenQuestion = { index: num(q.index, 0, 29), total: num(q.total, 1, 30) };
  if (typeof q.prompt === 'string') {
    out.kind = q.kind === 'image' || q.kind === 'diagram' ? q.kind : 'mcq';
    out.prompt = q.prompt;
    out.options = list(q.options).map((o) => String(o));
    out.media = q.media && typeof q.media.url === 'string' && /^https:\/\//.test(q.media.url) ? { url: q.media.url, alt: typeof q.media.alt === 'string' ? q.media.alt : '' } : null;
    out.startedAt = iso(q.startedAt) ?? undefined;
    out.endsAt = iso(q.endsAt) ?? undefined;
    out.answered = num(q.answered);
    out.eligible = num(q.eligible);
    out.yourChoice = optNum(q.yourChoice);
  }
  return out;
}

function shapeReveal(r: any): Reveal | null {
  if (!r || typeof r.correct !== 'number') return null;
  const y = r.you;
  return {
    index: num(r.index, 0, 29),
    correct: num(r.correct, 0, 5),
    explanation: typeof r.explanation === 'string' ? r.explanation : '',
    distribution: list(r.distribution).map((n) => num(n)),
    you: y
      ? { choice: optNum(y.choice), correct: y.correct === true, points: num(y.points), speedBonus: num(y.speedBonus), streakBonus: num(y.streakBonus), streak: num(y.streak), responseMs: num(y.responseMs), rank: optNum(y.rank) }
      : null,
  };
}

function shapeFinal(f: any): FinalResults | null {
  if (!f || !isId(f.sessionId)) return null;
  return {
    sessionId: f.sessionId,
    winnerTeam: team(f.winnerTeam),
    standings: list(f.standings).map((s) => ({
      pid: pid(s?.pid),
      name: boardName(s?.name),
      avatar: avatar(s?.avatar),
      country: country(s?.country),
      you: s?.you === true,
      rank: num(s?.rank, 1),
      score: num(s?.score),
      correct: num(s?.correct),
      wrong: num(s?.wrong),
      unanswered: num(s?.unanswered),
      accuracy: num(s?.accuracy, 0, 100),
      avgMs: num(s?.avgMs),
      longestStreak: num(s?.longestStreak),
      team: team(s?.team),
      awards: awards(s?.awards),
      left: s?.left === true,
    })),
    rewards: list(f.rewards).map((r) => ({ kind: String(r?.kind ?? ''), xp: num(r?.xp), coins: num(r?.coins) })),
  };
}

function shapeChat(c: any): ChatMessage | null {
  if (typeof c?.id !== 'number' || typeof c?.body !== 'string') return null;
  // Checked when sent; checked again so a word added to the list later disappears from old messages too.
  if (textProblem(c.body)) return null;
  return { id: c.id, pid: pid(c.pid), name: boardName(c.name), body: c.body.slice(0, CHAT_MAX), at: iso(c.at) ?? new Date(0).toISOString(), you: c.you === true };
}

function shapeEvent(e: any): RoomEvent | null {
  if (typeof e?.id !== 'number' || typeof e?.type !== 'string') return null;
  const data: Record<string, unknown> = {};
  const raw = e.data && typeof e.data === 'object' ? e.data : {};
  // Only known, harmless fields travel: names are cleaned, and nothing else from the payload is passed on.
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'name' || k === 'from') data[k] = boardName(v);
    else if (k === 'pid') data.pid = pid(v);
    else if (['index', 'answered', 'sessionNumber'].includes(k)) data[k] = num(v);
    else if (['ready', 'chat', 'approval'].includes(k)) data[k] = v === true;
    else if (k === 'kind' && oneOf(REACTIONS, v)) data.kind = v;
    else if (k === 'team') data.team = team(v);
    else if (k === 'role') data.role = role(v);
    else if (k === 'reason' && typeof v === 'string') data.reason = v.slice(0, 20);
    else if (k === 'endsAt') data.endsAt = iso(v);
  }
  return { id: e.id, type: e.type, at: iso(e.at) ?? new Date(0).toISOString(), data };
}

export function shapeState(raw: any): RoomState | null {
  if (!raw || raw.ok !== true) return null;
  const room = shapeRoom(raw.room);
  const now = iso(raw.now);
  if (!room || !now) return null;
  const y = raw.you;
  return {
    now,
    cursor: num(raw.cursor),
    room,
    you: y && pid(y.pid)
      ? { pid: y.pid, role: role(y.role), status: oneOf(['active', 'pending', 'left', 'removed'] as const, y.status) ? y.status : 'active', ready: y.ready === true, team: team(y.team), host: y.host === true }
      : null,
    players: list(raw.players).map(shapePlayer).filter((p): p is Player => p !== null).slice(0, 80),
    pending: list(raw.pending).filter((p) => pid(p?.pid)).map((p) => ({ pid: p.pid, name: boardName(p.name), avatar: avatar(p.avatar), country: country(p.country) })),
    question: shapeQuestion(raw.question),
    reveal: shapeReveal(raw.reveal),
    teams: raw.teams && typeof raw.teams === 'object'
      ? { red: { score: num(raw.teams.red?.score), players: num(raw.teams.red?.players) }, blue: { score: num(raw.teams.blue?.score), players: num(raw.teams.blue?.players) } }
      : null,
    final: shapeFinal(raw.final),
    chat: list(raw.chat).map(shapeChat).filter((c): c is ChatMessage => c !== null),
    reactions: list(raw.reactions).filter((r) => pid(r?.pid) && oneOf(REACTIONS, r?.kind)).map((r) => ({ pid: r.pid, kind: r.kind, at: iso(r.at) ?? now })),
    events: list(raw.events).map(shapeEvent).filter((e): e is RoomEvent => e !== null),
    ...(typeof raw.already === 'boolean' ? { already: raw.already } : {}),
  };
}

export function shapeCards(raw: any): RoomCard[] {
  return list(raw?.rooms)
    .filter((r) => isId(r?.id) && oneOf(STATUSES, r?.status))
    .map((r) => ({
      id: r.id,
      name: boardSafe(r.name, NAME_MAX, 'Study room'),
      level: oneOf(LEVELS, r.level) ? r.level : 'GCE_OL',
      subject: String(r.subject ?? ''),
      topic: typeof r.topic === 'string' ? r.topic : null,
      difficulty: oneOf(DIFFICULTIES, r.difficulty) ? r.difficulty : 'mixed',
      language: r.language === 'fr' ? 'fr' : 'en',
      mode: r.mode === 'teams' ? 'teams' : 'classic',
      players: num(r.players),
      maxPlayers: num(r.maxPlayers, 2, 50),
      flags: list(r.flags).filter(isCountry).slice(0, 6),
      hostName: boardName(r.hostName),
      hostAvatar: avatar(r.hostAvatar),
      status: r.status,
      startsAt: iso(r.startsAt),
      questionCount: num(r.questionCount, 1, 30),
      timePerQuestion: num(r.timePerQuestion, 5, 120),
      createdAt: iso(r.createdAt) ?? new Date(0).toISOString(),
      quick: r.quick === true,
    }));
}

export function shapePeek(raw: any): RoomPeek | null {
  const r = raw?.room;
  if (raw?.ok !== true || !r || !isId(r.id)) return null;
  return {
    id: r.id,
    name: boardSafe(r.name, NAME_MAX, 'Study room'),
    level: oneOf(LEVELS, r.level) ? r.level : 'GCE_OL',
    subject: String(r.subject ?? ''),
    topic: typeof r.topic === 'string' ? r.topic : null,
    difficulty: oneOf(DIFFICULTIES, r.difficulty) ? r.difficulty : 'mixed',
    language: r.language === 'fr' ? 'fr' : 'en',
    mode: r.mode === 'teams' ? 'teams' : 'classic',
    status: oneOf(STATUSES, r.status) ? r.status : 'closed',
    players: num(r.players),
    maxPlayers: num(r.maxPlayers, 2, 50),
    hostName: boardName(r.hostName),
    hasPassword: r.hasPassword === true,
    approval: r.approval === true,
    locked: r.locked === true,
    expired: r.expired === true,
    member: r.member === true,
  };
}

export function shapeHistory(raw: any): HistoryGame[] {
  return list(raw?.games)
    .filter((g) => isId(g?.sessionId))
    .map((g) => ({
      sessionId: g.sessionId,
      name: boardSafe(g.name, NAME_MAX, 'Study room'),
      finishedAt: iso(g.finishedAt) ?? new Date(0).toISOString(),
      level: oneOf(LEVELS, g.level) ? g.level : 'GCE_OL',
      subject: String(g.subject ?? ''),
      topic: typeof g.topic === 'string' ? g.topic : null,
      mode: g.mode === 'teams' ? 'teams' : 'classic',
      players: num(g.players),
      rank: num(g.rank, 1),
      score: num(g.score),
      correct: num(g.correct),
      questions: num(g.questions),
      awards: awards(g.awards),
      team: team(g.team),
      winnerTeam: team(g.winnerTeam),
    }));
}

export function shapeGame(raw: any): GameDetail | null {
  const g = raw?.game;
  if (raw?.ok !== true || !g || !isId(g.sessionId)) return null;
  const s = g.settings ?? {};
  const y = g.you ?? {};
  return {
    sessionId: g.sessionId,
    settings: {
      name: boardSafe(s.name, NAME_MAX, 'Study room'),
      level: oneOf(LEVELS, s.level) ? s.level : undefined,
      subject: typeof s.subject === 'string' ? s.subject : undefined,
      topic: typeof s.topic === 'string' ? s.topic : null,
      difficulty: oneOf(DIFFICULTIES, s.difficulty) ? s.difficulty : undefined,
      mode: s.mode === 'teams' ? 'teams' : 'classic',
      timePerQuestion: num(s.timePerQuestion, 5, 120),
    },
    finishedAt: iso(g.finishedAt) ?? new Date(0).toISOString(),
    winnerTeam: team(g.winnerTeam),
    questionCount: num(g.questionCount, 1, 30),
    you: {
      rank: num(y.rank, 1), score: num(y.score), correct: num(y.correct), wrong: num(y.wrong), unanswered: num(y.unanswered),
      accuracy: num(y.accuracy, 0, 100), avgMs: num(y.avgMs), longestStreak: num(y.longestStreak), awards: awards(y.awards), team: team(y.team),
    },
    questions: list(g.questions).map((q) => ({
      index: num(q?.index, 0, 29),
      prompt: String(q?.prompt ?? ''),
      options: list(q?.options).map((o) => String(o)),
      correct: num(q?.correct, 0, 5),
      explanation: String(q?.explanation ?? ''),
      choice: optNum(q?.choice),
      isCorrect: typeof q?.isCorrect === 'boolean' ? q.isCorrect : null,
      points: num(q?.points),
      speedBonus: num(q?.speedBonus),
      streakBonus: num(q?.streakBonus),
      responseMs: optNum(q?.responseMs),
      rank: optNum(q?.rank),
      asked: q?.asked === true,
    })),
    standings: list(g.standings).map((p) => ({
      pid: pid(p?.pid), name: boardName(p?.name), you: p?.you === true, rank: num(p?.rank, 1), score: num(p?.score), correct: num(p?.correct),
      accuracy: num(p?.accuracy, 0, 100), team: team(p?.team), awards: awards(p?.awards),
    })),
  };
}

export function shapeRewards(raw: any): RewardsSummary {
  return {
    unclaimed: list(raw?.unclaimed)
      .filter((r) => isId(r?.id) && isId(r?.sessionId))
      .map((r) => ({
        id: r.id, kind: String(r.kind), xp: num(r.xp, 0, 1000), coins: num(r.coins, 0, 1000), answered: num(r.answered, 0, 30), correct: num(r.correct, 0, 30),
        level: oneOf(LEVELS, r.level) ? r.level : null, sessionId: r.sessionId,
      })),
    coins: num(raw?.coins),
    games: num(raw?.games),
    wins: num(raw?.wins),
    achievements: list(raw?.achievements).filter((a) => oneOf(ACHIEVEMENTS, a?.kind)).map((a) => ({ kind: a.kind, earnedAt: iso(a.earnedAt) ?? new Date(0).toISOString() })),
  };
}

/** What the database said when it refused, or null when it answered. */
export const REFUSALS = [
  'not_found', 'expired', 'removed', 'blocked', 'locked', 'password', 'wrong_password', 'full', 'not_member', 'forbidden', 'not_open',
  'spectator', 'pending', 'no_questions', 'chat_off', 'slow_down', 'bad_request', 'busy',
] as const;
export type Refusal = (typeof REFUSALS)[number];

export function refusalOf(raw: any): Refusal | null {
  if (raw?.ok === false && typeof raw.error === 'string') return oneOf(REFUSALS, raw.error) ? raw.error : 'bad_request';
  return null;
}

/* ------------------------------------------------------------------ the database calls */

export type Answer = { state: RoomState } | { refusal: Refusal };

function answer(raw: unknown): Answer {
  const refusal = refusalOf(raw);
  if (refusal) return { refusal };
  const state = shapeState(raw);
  return state ? { state } : { refusal: 'not_found' };
}

const settingsJson = (s: NewRoomInput, extra: Record<string, unknown> = {}) => {
  const { questions: _questions, ...rest } = s;
  return { ...rest, ...extra };
};

export const db = {
  create: async (userId: string, s: NewRoomInput, set: QuestionSet, country: string | null, quick: boolean, config?: DbConfig | null) =>
    answer(await rpc('qr_create', { p_user: userId, p_settings: settingsJson(s, { quick, questionsNote: set.note ?? '' }), p_questions: set.questions, p_country: country }, config)),
  quickMatch: async (userId: string, prefs: QuickMatchInput, config?: DbConfig | null): Promise<{ room: string | null; tier: number | null }> => {
    const raw = await rpc<any>('qr_quick_match', { p_user: userId, p_prefs: { ...prefs, topic: prefs.topic ?? '' } }, config);
    return { room: isId(raw?.room) ? raw.room : null, tier: typeof raw?.tier === 'number' ? raw.tier : null };
  },
  join: async (userId: string, by: { code?: string; room?: string }, password: string | null, spectate: boolean, country: string | null, config?: DbConfig | null) =>
    answer(await rpc('qr_join', { p_user: userId, p_code: by.code ?? null, p_room: by.room ?? null, p_password: password, p_spectate: spectate, p_country: country }, config)),
  peek: async (userId: string, code: string, config?: DbConfig | null): Promise<RoomPeek | { refusal: Refusal }> => {
    const raw = await rpc<any>('qr_peek', { p_user: userId, p_code: code }, config);
    const refusal = refusalOf(raw);
    if (refusal) return { refusal };
    return shapePeek(raw) ?? { refusal: 'not_found' };
  },
  state: async (userId: string, room: string, since: number | null, config?: DbConfig | null) => answer(await rpc('qr_state', { p_user: userId, p_room: room, p_since: since }, config)),
  answer: async (userId: string, room: string, index: number, choice: number, config?: DbConfig | null) =>
    answer(await rpc('qr_answer', { p_user: userId, p_room: room, p_index: index, p_choice: choice }, config)),
  ready: async (userId: string, room: string, ready: boolean, config?: DbConfig | null) => answer(await rpc('qr_ready', { p_user: userId, p_room: room, p_ready: ready }, config)),
  start: async (userId: string, room: string, config?: DbConfig | null) => answer(await rpc('qr_start', { p_user: userId, p_room: room }, config)),
  host: async (userId: string, room: string, action: HostAction, target: string | null, value: string | null, config?: DbConfig | null) =>
    answer(await rpc('qr_host', { p_user: userId, p_room: room, p_action: action, p_target: target, p_value: value }, config)),
  settings: async (userId: string, room: string, s: NewRoomInput, set: QuestionSet | null, config?: DbConfig | null) =>
    answer(await rpc('qr_settings', { p_user: userId, p_room: room, p_settings: settingsJson(s, { questionsNote: set?.note ?? '' }), p_questions: set?.questions ?? null }, config)),
  rematch: async (userId: string, room: string, changes: Record<string, unknown>, set: QuestionSet, config?: DbConfig | null) =>
    answer(await rpc('qr_rematch', { p_user: userId, p_room: room, p_settings: { ...changes, questionsNote: set.note ?? '' }, p_questions: set.questions }, config)),
  team: async (userId: string, room: string, t: string, config?: DbConfig | null) => answer(await rpc('qr_switch_team', { p_user: userId, p_room: room, p_team: t }, config)),
  react: async (userId: string, room: string, kind: Reaction, config?: DbConfig | null) => answer(await rpc('qr_react', { p_user: userId, p_room: room, p_kind: kind }, config)),
  chat: async (userId: string, room: string, body: string, config?: DbConfig | null) => answer(await rpc('qr_chat', { p_user: userId, p_room: room, p_body: body }, config)),
  leave: async (userId: string, room: string, config?: DbConfig | null) => {
    await rpc('qr_leave', { p_user: userId, p_room: room }, config);
  },
  report: async (userId: string, room: string, target: string, reason: ReportReason | null, block: boolean, config?: DbConfig | null): Promise<Refusal | null> =>
    refusalOf(await rpc('qr_report', { p_user: userId, p_room: room, p_target: target, p_reason: reason, p_block: block }, config)),
  explore: async (userId: string, filters: ExploreFilters, config?: DbConfig | null) => {
    const raw = await rpc<any>('qr_explore', { p_user: userId, p_filters: filters }, config);
    return { now: iso(raw?.now) ?? new Date().toISOString(), rooms: shapeCards(raw) };
  },
  live: async (config?: DbConfig | null): Promise<LiveStats> => {
    const raw = await rpc<any>('qr_live_stats', {}, config);
    return { students: num(raw?.students), rooms: num(raw?.rooms), countries: num(raw?.countries) };
  },
  mine: async (userId: string, config?: DbConfig | null): Promise<{ id: string; status: RoomStatus; name: string } | null> => {
    const raw = await rpc<any>('qr_mine', { p_user: userId }, config);
    return raw && isId(raw.id) && oneOf(STATUSES, raw.status) ? { id: raw.id, status: raw.status, name: boardSafe(raw.name, NAME_MAX, 'Study room') } : null;
  },
  history: async (userId: string, config?: DbConfig | null) => shapeHistory(await rpc('qr_history', { p_user: userId, p_limit: 50 }, config)),
  game: async (userId: string, session: string, config?: DbConfig | null) => shapeGame(await rpc('qr_game', { p_user: userId, p_session: session }, config)),
  rewards: async (userId: string, config?: DbConfig | null) => shapeRewards(await rpc('qr_rewards', { p_user: userId }, config)),
  ack: async (userId: string, ids: string[], config?: DbConfig | null) => num((await rpc<any>('qr_rewards_ack', { p_user: userId, p_ids: ids }, config))?.claimed),
  /** Account deletion. */
  erase: (userId: string, config?: DbConfig | null) => rpc<number>('qr_delete_user', { p_user: userId }, config),
};

/**
 * Notification hooks (invited, starting, match found, someone joined, scheduled). The database queues them in
 * quiz_room_hooks; a dispatcher takes them with this and hands each to `deliver` (the inbox or a push today is the owner's
 * choice: nothing is sent until a deliverer is wired in). Returns how many were taken.
 */
export async function dispatchRoomHooks(deliver: (hook: { userId: string; kind: string; roomId: string | null; payload: Record<string, unknown> }) => Promise<void>, config?: DbConfig | null): Promise<number> {
  const taken = list(await rpc('qr_hooks_take', { p_limit: 100 }, config));
  for (const h of taken) {
    try {
      await deliver({ userId: String(h.userId), kind: String(h.kind), roomId: isId(h.roomId) ? h.roomId : null, payload: h.payload && typeof h.payload === 'object' ? h.payload : {} });
    } catch (error) {
      console.warn('[study-rooms] could not deliver a notification hook:', error instanceof Error ? error.message : error);
    }
  }
  return taken.length;
}
