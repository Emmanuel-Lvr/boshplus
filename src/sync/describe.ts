import type { SyncStatus } from './state';

/** One line for the Profile screen about how safe the student's progress is. `now` is passed in so this stays pure. */
export function describeBackup(status: SyncStatus, lastSyncedAt: number | null, now: number): string {
  if (status === 'syncing') return 'Backing up...';
  if (status === 'offline') return 'No connection. Your progress is backed up when you are back online.';
  if (status === 'error') return 'The backup ran into a problem. We will try again soon.';
  if (lastSyncedAt === null) return 'Not backed up yet';
  const minutes = Math.floor((now - lastSyncedAt) / 60_000);
  if (minutes < 1) return 'Backed up just now';
  if (minutes < 60) return `Backed up ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Backed up ${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `Backed up ${days} day${days === 1 ? '' : 's'} ago`;
}
