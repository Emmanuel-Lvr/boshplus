import { ACADEMIC_PATHS, isAcademicPath, type AcademicPath } from '@/academic';
import { levelFor } from '@/lib/progress';
import { cleanName } from './community';
import { localCheck } from './community-safety';
import { rpc, type DbConfig } from './supabase';

/**
 * The Weekly League, server side: a ranking of the students of one course by the XP they earned this week, worked out in
 * the database from what the app already syncs (supabase/migrations/0003_league.sql). Only students who joined are listed.
 */

export const LEAGUE_PAGE = 50;

/** The week the league runs on: Monday 00:00 to Sunday 23:59 in Cameroon (WAT, UTC+1, no daylight saving). */
const WAT_OFFSET_MS = 3600_000;

export interface Week {
  /** ISO week number, shown as "Week 41". */
  number: number;
  /** First and last day of the week, as the day keys the app stores XP under ("2026-10-05"). */
  from: string;
  to: string;
  /** When the week ends and the league resets (next Monday 00:00 WAT), as an ISO time. */
  endsAt: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function weekWindow(now: number = Date.now()): Week {
  // Work on the date in Cameroon: shift the clock by an hour and read it as if it were UTC.
  const local = new Date(now + WAT_OFFSET_MS);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const sinceMonday = (local.getUTCDay() + 6) % 7;
  const monday = day - sinceMonday * 86400_000;
  const sunday = monday + 6 * 86400_000;
  // ISO week number: the week that holds the year's first Thursday is week 1.
  const thursday = new Date(monday + 3 * 86400_000);
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const number = Math.floor((thursday.getTime() - jan1) / (7 * 86400_000)) + 1;
  return { number, from: key(new Date(monday)), to: key(new Date(sunday)), endsAt: new Date(monday + 7 * 86400_000 - WAT_OFFSET_MS).toISOString() };
}

/** Every course on one board: `path=ALL`. Useful while each course has only a few students. */
export const ALL_COURSES = 'ALL';
export type LeagueScope = AcademicPath | typeof ALL_COURSES;

export function parseLeagueQuery(params: URLSearchParams): { path: LeagueScope; last: boolean } | { error: string } {
  const path = params.get('path');
  // `week=last`: the week that just ended, for the Monday result. Its XP is still in each student's daily log (kept 30 days).
  const week = params.get('week');
  if (week !== null && week !== 'this' && week !== 'last') return { error: 'Unknown week.' };
  if (path === ALL_COURSES) return { path, last: week === 'last' };
  return isAcademicPath(path) ? { path, last: week === 'last' } : { error: 'Choose your course first.' };
}

export interface LeagueRow {
  rank: number;
  name: string;
  /** The avatar the student chose in the app (an id from its fixed set of drawings), or null. Needs migration 0030. */
  avatar?: string | null;
  level: number;
  xp: number;
  mine: boolean;
  /** On the all-courses board only: the student's course. */
  course?: AcademicPath;
}

export interface LeagueYou {
  name: string;
  avatar?: string | null;
  level: number;
  xp: number;
  /** Null until the student has earned XP this week. */
  rank: number | null;
  /** The nearest student ahead, for "only N XP to pass ...". */
  above: { rank: number; name: string; avatar?: string | null; xp: number } | null;
}

export interface LeagueBoard {
  week: Week;
  /** How many students have earned XP this week. */
  total: number;
  rows: LeagueRow[];
  /** Null when the caller has not joined the league. */
  you: LeagueYou | null;
}

/** A name as shown on the board. It was typed by the student at sign-up, so anything that looks like contact details is not shown. */
export function boardName(raw: unknown): string {
  // Checked as typed: cleaning the name first would strip the "@" and "." that give an e-mail address away.
  if (typeof raw === 'string' && localCheck(raw)) return 'Student';
  const name = cleanName(raw);
  return localCheck(name) ? 'Student' : name;
}

/** An avatar id as the database gave it: only the shape the app's ids have, anything else is dropped. */
export const avatarId = (v: unknown): string | null => (typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v) ? v : null);

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const levelOf = (totalXp: unknown): number => levelFor(Math.min(count(totalXp), 10_000_000));

/** The database's answer, made safe and ready for the app: clean names, levels from total XP, no raw totals. */
export function shapeBoard(raw: any, week: Week): LeagueBoard {
  const rows: LeagueRow[] = (Array.isArray(raw?.rows) ? raw.rows : []).map((r: any) => ({
    rank: count(r?.rank),
    name: boardName(r?.name),
    avatar: avatarId(r?.avatar),
    level: levelOf(r?.totalXp),
    xp: count(r?.xp),
    mine: r?.mine === true,
  }));
  const y = raw?.you;
  const above = y?.above ? { rank: count(y.above.rank), name: boardName(y.above.name), avatar: avatarId(y.above.avatar), xp: count(y.above.xp) } : null;
  const you: LeagueYou | null = y
    ? { name: boardName(y.name), avatar: avatarId(y.avatar), level: levelOf(y.totalXp), xp: count(y.xp), rank: y.rank == null ? null : count(y.rank), above }
    : null;
  return { week, total: count(raw?.total), rows, you };
}

/**
 * The all-courses board, merged from each course's board: everyone ranked together by this week's XP (ties share a rank),
 * each row tagged with its course. Each course gives at most its top 100, which is exact while courses are small; with
 * more than 100 ahead in one course, a rank far down the list can be a little too high.
 */
export function mergeBoards(boards: { path: AcademicPath; board: LeagueBoard }[], week: Week): LeagueBoard {
  const all = boards.flatMap(({ path, board }) => board.rows.map((r) => ({ ...r, course: path })));
  all.sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  const rankOf = (xp: number) => 1 + all.filter((r) => r.xp > xp).length;
  const rows = all.slice(0, LEAGUE_PAGE).map((r) => ({ ...r, rank: rankOf(r.xp) }));
  const own = boards.find((b) => b.board.you)?.board.you ?? null;
  let you: LeagueYou | null = null;
  if (own) {
    const ahead = all.filter((r) => !r.mine && r.xp > own.xp).sort((a, b) => a.xp - b.xp || a.name.localeCompare(b.name))[0];
    you = {
      ...own,
      rank: own.rank == null ? null : rankOf(own.xp),
      above: ahead ? { rank: rankOf(ahead.xp), name: ahead.name, avatar: ahead.avatar, xp: ahead.xp } : null,
    };
  }
  return { week, total: boards.reduce((n, b) => n + b.board.total, 0), rows, you };
}

export async function fetchBoard(userId: string, path: LeagueScope, now: number = Date.now(), config?: DbConfig | null): Promise<LeagueBoard> {
  const week = weekWindow(now);
  if (path === ALL_COURSES) {
    const boards = await Promise.all(
      ACADEMIC_PATHS.map(async (p) => ({
        path: p,
        board: shapeBoard(await rpc<unknown>('league_board', { p_user: userId, p_path: p, p_from: week.from, p_to: week.to, p_limit: 100 }, config), week),
      })),
    );
    return mergeBoards(boards, week);
  }
  const raw = await rpc<unknown>('league_board', { p_user: userId, p_path: path, p_from: week.from, p_to: week.to, p_limit: LEAGUE_PAGE }, config);
  return shapeBoard(raw, week);
}
