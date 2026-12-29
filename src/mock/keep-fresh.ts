import { AppState } from 'react-native';

import { syncMockReminders } from './reminders';
import { claimXp } from './reward';
import { refreshDay, syncAllSits, type MockOutcome } from './sync';

/** One question to the server at a time, and not again within this long unless a screen asks for it. */
const GAP_MS = 20_000;
let last = 0;
let busy: Promise<MockOutcome> | null = null;

/** Sends what is waiting, asks for the day, saves its papers and puts the reminders right. */
export function freshenMockDay(force = false): Promise<MockOutcome> {
  if (busy) return busy;
  if (!force && Date.now() - last < GAP_MS) return Promise.resolve('ok');
  busy = syncAllSits()
    .then(() => refreshDay())
    .then((outcome) => {
      if (outcome === 'ok') last = Date.now();
      void syncMockReminders();
      if (outcome === 'ok') void claimXp();
      return outcome;
    })
    .finally(() => {
      busy = null;
    });
  return busy;
}

/** While the student is signed in: when the app opens and each time it comes back. */
export function startMockDay(): () => void {
  void freshenMockDay();
  const app = AppState.addEventListener('change', (state) => state === 'active' && void freshenMockDay());
  return () => app.remove();
}
