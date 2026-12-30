import type { Achievement, Award, Difficulty, QuestionSource, Reaction, RoomLanguage, RoomLevel, RoomMode, RoomStatus, Team, Visibility } from './rules';

/**
 * What /api/study-rooms sends the app. The server builds these from the database's answer (src/server/study-rooms.ts) and
 * never puts an account id in them: a player is named by `pid`, their handle in one room.
 */

export interface RoomSettings {
  name: string;
  visibility: Visibility;
  mode: RoomMode;
  level: RoomLevel;
  subject: string;
  /** Null: any topic. */
  topic: string | null;
  difficulty: Difficulty;
  language: RoomLanguage;
  questionCount: number;
  timePerQuestion: number;
  maxPlayers: number;
  source: QuestionSource;
}

export interface RoomInfo extends RoomSettings {
  id: string;
  code: string | null;
  hasPassword: boolean;
  approval: boolean;
  locked: boolean;
  chat: boolean;
  quick: boolean;
  status: RoomStatus;
  /** When the current phase ends, on the server's clock (ISO). */
  phaseEndsAt: string | null;
  index: number;
  sessionId: string | null;
  sessionNumber: number;
  startedAt: string | null;
  autoStartAt: string | null;
  scheduledAt: string | null;
  closedReason: 'host_ended' | 'host_left' | 'abandoned' | 'idle' | 'empty' | null;
  questionsNote: 'fallback' | 'relaxed' | null;
}

export interface Player {
  pid: string;
  name: string;
  avatar: string | null;
  /** Only when the student chose to show it. */
  country: string | null;
  role: 'host' | 'player' | 'spectator';
  team: Team | null;
  ready: boolean;
  here: boolean;
  you: boolean;
  /** Left during the game (still on the leaderboard). */
  left: boolean;
  score: number;
  rank: number | null;
  prevRank: number | null;
  correct: number;
  streak: number;
  /** Has answered the open question (never which answer). */
  answered: boolean;
}

export interface Pending {
  pid: string;
  name: string;
  avatar: string | null;
  country: string | null;
}

export interface You {
  pid: string;
  role: 'host' | 'player' | 'spectator';
  status: 'active' | 'pending' | 'left' | 'removed';
  ready: boolean;
  team: Team | null;
  host: boolean;
}

/** The open question. While counting down or between questions only `index` and `total` are known. */
export interface OpenQuestion {
  index: number;
  total: number;
  kind?: 'mcq' | 'image' | 'diagram';
  prompt?: string;
  options?: string[];
  media?: { url: string; alt: string } | null;
  startedAt?: string;
  endsAt?: string;
  answered?: number;
  eligible?: number;
  yourChoice?: number | null;
}

export interface Reveal {
  index: number;
  correct: number;
  explanation: string;
  distribution: number[];
  you: {
    choice: number | null;
    correct: boolean;
    points: number;
    speedBonus: number;
    streakBonus: number;
    streak: number;
    responseMs: number;
    rank: number | null;
  } | null;
}

export interface Standing {
  pid: string | null;
  name: string;
  avatar: string | null;
  country: string | null;
  you: boolean;
  rank: number;
  score: number;
  correct: number;
  wrong: number;
  unanswered: number;
  accuracy: number;
  avgMs: number;
  longestStreak: number;
  team: Team | null;
  awards: Award[];
  left: boolean;
}

export interface FinalResults {
  sessionId: string;
  winnerTeam: Team | null;
  standings: Standing[];
  rewards: { kind: string; xp: number; coins: number }[];
}

export interface ChatMessage {
  id: number;
  pid: string | null;
  name: string;
  body: string;
  at: string;
  you: boolean;
}

export interface RoomEvent {
  id: number;
  type: string;
  at: string;
  data: Record<string, unknown>;
}

export interface RoomState {
  /** The server's clock (ISO). */
  now: string;
  cursor: number;
  room: RoomInfo;
  you: You | null;
  players: Player[];
  pending: Pending[];
  question: OpenQuestion | null;
  reveal: Reveal | null;
  teams: Record<Team, { score: number; players: number }> | null;
  final: FinalResults | null;
  chat: ChatMessage[];
  reactions: { pid: string; kind: Reaction; at: string }[];
  events: RoomEvent[];
  /** Only on an answer: it was a second answer, and the first one stands. */
  already?: boolean;
}

export interface RoomCard {
  id: string;
  name: string;
  level: RoomLevel;
  subject: string;
  topic: string | null;
  difficulty: Difficulty;
  language: RoomLanguage;
  mode: RoomMode;
  players: number;
  maxPlayers: number;
  flags: string[];
  hostName: string;
  hostAvatar: string | null;
  status: RoomStatus;
  startsAt: string | null;
  questionCount: number;
  timePerQuestion: number;
  createdAt: string;
  quick: boolean;
}

export interface RoomPeek {
  id: string;
  name: string;
  level: RoomLevel;
  subject: string;
  topic: string | null;
  difficulty: Difficulty;
  language: RoomLanguage;
  mode: RoomMode;
  status: RoomStatus;
  players: number;
  maxPlayers: number;
  hostName: string;
  hasPassword: boolean;
  approval: boolean;
  locked: boolean;
  expired: boolean;
  member: boolean;
}

export interface HistoryGame {
  sessionId: string;
  name: string;
  finishedAt: string;
  level: RoomLevel;
  subject: string;
  topic: string | null;
  mode: RoomMode;
  players: number;
  rank: number;
  score: number;
  correct: number;
  questions: number;
  awards: Award[];
  team: Team | null;
  winnerTeam: Team | null;
}

export interface GameQuestion {
  index: number;
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  choice: number | null;
  isCorrect: boolean | null;
  points: number;
  speedBonus: number;
  streakBonus: number;
  responseMs: number | null;
  rank: number | null;
  /** False for a question asked before the student joined. */
  asked: boolean;
}

export interface GameDetail {
  sessionId: string;
  settings: Partial<RoomSettings>;
  finishedAt: string;
  winnerTeam: Team | null;
  questionCount: number;
  you: { rank: number; score: number; correct: number; wrong: number; unanswered: number; accuracy: number; avgMs: number; longestStreak: number; awards: Award[]; team: Team | null };
  questions: GameQuestion[];
  standings: { pid: string | null; name: string; you: boolean; rank: number; score: number; correct: number; accuracy: number; team: Team | null; awards: Award[] }[];
}

export interface RewardItem {
  id: string;
  kind: string;
  xp: number;
  coins: number;
  answered: number;
  correct: number;
  level: RoomLevel | null;
  sessionId: string;
}

export interface RewardsSummary {
  unclaimed: RewardItem[];
  coins: number;
  games: number;
  wins: number;
  achievements: { kind: Achievement; earnedAt: string }[];
}

/** Settings as sent to create or change a room. */
export interface NewRoomInput extends RoomSettings {
  password?: string;
  approval?: boolean;
  chat?: boolean;
  /** For source 'custom': the host's own questions. */
  questions?: CustomQuestion[];
  /** ISO time to start by itself (optional). */
  scheduledAt?: string | null;
}

export interface CustomQuestion {
  prompt: string;
  options: string[];
  correct: number;
  explanation?: string;
}

export interface QuickMatchInput {
  level: RoomLevel;
  subject: string;
  topic: string | null;
  difficulty: Difficulty;
  language: RoomLanguage;
}

export type RematchKind = 'new' | 'same' | 'harder' | 'topic';

export interface ExploreFilters {
  q?: string;
  level?: RoomLevel | '';
  subject?: string;
  topic?: string;
  difficulty?: Difficulty | '';
  language?: RoomLanguage | '';
  status?: 'waiting' | 'playing' | '';
  free?: boolean;
  sort?: 'popular' | 'newest' | 'soon' | 'players';
}

/** The top of the Quiz Battles home: counted on the server, never invented. */
export interface LiveStats {
  students: number;
  rooms: number;
  countries: number;
}
