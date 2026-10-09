import type { LeagueBoard } from './api';

/** "2d 5h left", "5h 12m left", "34m left": how long until the league resets. */
export function timeLeft(endsAt: string, now: number = Date.now()): string {
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return '';
  const minutes = Math.max(0, Math.floor((end - now) / 60_000));
  if (minutes < 1) return 'Ending now';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes % 60}m left`;
  return `${minutes}m left`;
}

/** "Only 80 XP to pass Ben (#2)!" for a student on the board, or what to do to get on it. Never invents a rival. */
export function nudgeFor(you: NonNullable<LeagueBoard['you']>): string {
  if (you.rank === 1) return 'You are in first place. Keep it up!';
  if (you.above) {
    const gap = you.above.xp - you.xp + 1;
    // Tied students share a rank, so one more XP is what puts you ahead.
    return `Only ${gap} XP to pass ${you.above.name} (#${you.above.rank})!`;
  }
  return you.xp > 0 ? 'Keep earning XP to climb the board.' : 'Earn XP this week to join the ranking.';
}

/** "1,980 XP" */
export const xpText = (xp: number): string => `${xp.toLocaleString('en-US')} XP`;
