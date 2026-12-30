/** "Invite a friend", as the server tells it (supabase/migrations/0031_invites.sql). Names are first names only. */

export interface InviteFriend {
  id: string;
  name: string;
  avatar: string | null;
  /** 'waiting' until their first lesson is finished. */
  status: 'waiting' | 'done';
  /** Whether this student got their 3 days for it (not after five in a month). */
  paid: boolean;
  /** A cheer was already sent today. */
  cheered: boolean;
  joinedAt?: string;
  doneAt?: string | null;
}

/** The invitation this student accepted. */
export interface InviteGift {
  id: string;
  /** Null when that friend deleted their account. */
  name: string | null;
  avatar: string | null;
  status: 'waiting' | 'done';
  doneAt: string | null;
}

export interface InviteWeekDay {
  day: string;
  you: boolean;
  friend: boolean;
}

/** The seven days after a gift opened. */
export interface InviteWeek {
  id: string;
  name: string;
  avatar: string | null;
  start: string;
  days: InviteWeekDay[];
  /** Days both studied. */
  shared: number;
  /** This student already took the XP. */
  claimed: boolean;
  cheered: boolean;
  /** The friend's last cheer (today or yesterday). */
  cheer: CheerKind | null;
}

export type CheerKind = 1 | 2 | 3;

export interface InviteState {
  /** With its dash: "ADA-7K2M". */
  code: string;
  /** Friends rewarded this month, of `limit`. */
  month: number;
  limit: number;
  /** The day new rewards start, YYYY-MM-01. */
  resets: string;
  gold: boolean;
  friends: InviteFriend[];
  gift: InviteGift | null;
  /** This account may still take a friend's gift. */
  canEnter: boolean;
  weeks: InviteWeek[];
}

export type RedeemProblem = 'unknown' | 'own' | 'not_new';
export type RedeemAnswer = { ok: true } | { problem: RedeemProblem };

/** Days both must study in the first week for the XP, and the XP. */
export const WEEK_GOAL = 5;
export const WEEK_XP = 50;
/** Days of Premium each. */
export const GIFT_DAYS = 3;
