import { t } from '@/i18n';
import { useSettingsStore } from '@/store/settings';
import type { LeagueBoard } from './api';

/** "2d 5h left", "5h 12m left", "34m left": how long until the league resets (in the student's language). */
export function timeLeft(endsAt: string, now: number = Date.now()): string {
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return '';
  const minutes = Math.max(0, Math.floor((end - now) / 60_000));
  if (minutes < 1) return t('league.endingNow');
  const dayUnit = useSettingsStore.getState().language === 'fr' ? 'j' : 'd';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return t('league.left', { time: `${days}${dayUnit} ${hours}h` });
  if (hours > 0) return t('league.left', { time: `${hours}h ${minutes % 60}m` });
  return t('league.left', { time: `${minutes}m` });
}

/** "Only 80 XP to pass Ben (#2)!" for a student on the board, or what to do to get on it. Never invents a rival. */
export function nudgeFor(you: NonNullable<LeagueBoard['you']>): string {
  if (you.rank === 1) return t('league.first');
  if (you.above) {
    const gap = you.above.xp - you.xp + 1;
    // Tied students share a rank, so one more XP is what puts you ahead.
    return t('league.nudge', { gap, name: you.above.name, rank: you.above.rank });
  }
  return you.xp > 0 ? t('league.keepGoing') : t('league.earnFirst');
}

/** "1,980 XP" */
export const xpText = (xp: number): string => `${xp.toLocaleString(useSettingsStore.getState().language === 'fr' ? 'fr-FR' : 'en-US')} XP`;
