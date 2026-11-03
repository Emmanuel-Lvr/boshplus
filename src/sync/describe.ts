import { english, type Translate } from '@/i18n';

import type { SyncStatus } from './state';

/** One line for the Profile screen about how safe the student's progress is. `now` and `t` are passed in so this stays pure. */
export function describeBackup(status: SyncStatus, lastSyncedAt: number | null, now: number, t: Translate = english): string {
  if (status === 'syncing') return t('backup.syncing');
  if (status === 'offline') return t('backup.offline');
  if (status === 'error') return t('backup.error');
  if (lastSyncedAt === null) return t('backup.never');
  const minutes = Math.floor((now - lastSyncedAt) / 60_000);
  if (minutes < 1) return t('backup.justNow');
  if (minutes < 60) return t('backup.minutes', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('backup.hours', { n: hours });
  const days = Math.floor(hours / 24);
  return days === 1 ? t('backup.dayOne') : t('backup.days', { n: days });
}
