import { english, type Translate } from '@/i18n';

import { totalSec, type TimerSettings } from './timer';

/**
 * What the phone should tell the student while a study room runs and the screen is off: "break time", "back to focus",
 * "finished". Pure rules (no notifications library, no clock of its own) so every case can be tested; src/rooms/alertsPlatform.ts
 * turns the plan into real scheduled notifications.
 *
 * Times are in the TIMER's clock (the server's, for a room kept on the server): the caller converts them to the phone's.
 */

export const ROOM_ALERT_PREFIX = 'study-room-';

export interface RoomAlert {
  /** Stable for one start of the timer, so planning the same run again replaces rather than doubles. */
  id: string;
  /** When it goes, in the timer's clock (ms). */
  atMs: number;
  title: string;
  body: string;
}

const minutes = (sec: number) => Math.round(sec / 60);

/**
 * Every change of phase still ahead of `nowMs`, for a timer started at `startedMs`: the end of each focus block (a break
 * begins, or the session is over) and the end of each break (focus begins again). Nothing for a phase that has passed.
 */
export function planRoomAlerts(settings: TimerSettings, startedMs: number | null, nowMs: number, t: Translate = english): RoomAlert[] {
  if (startedMs === null) return [];
  const cycle = settings.focusSec + settings.breakSec;
  const alerts: RoomAlert[] = [];
  for (let i = 0; i < settings.rounds; i += 1) {
    const last = i === settings.rounds - 1;
    const focusEnd = startedMs + (i * cycle + settings.focusSec) * 1000;
    alerts.push(
      last
        ? { id: `${ROOM_ALERT_PREFIX}${startedMs}-${i}f`, atMs: focusEnd, title: t('sr.alert.doneT'), body: settings.rounds === 1 ? t('sr.alert.doneOne') : t('sr.alert.done', { n: settings.rounds }) }
        : { id: `${ROOM_ALERT_PREFIX}${startedMs}-${i}f`, atMs: focusEnd, title: t('sr.alert.breakT'), body: t('sr.alert.break', { min: minutes(settings.breakSec) }) },
    );
    if (!last) {
      alerts.push({
        id: `${ROOM_ALERT_PREFIX}${startedMs}-${i}b`,
        atMs: startedMs + (i + 1) * cycle * 1000,
        title: t('sr.alert.focusT'),
        body: t('sr.alert.focus', { n: i + 2, of: settings.rounds }),
      });
    }
  }
  // A second of grace, so an alert due this very moment is not planned in the past.
  return alerts.filter((a) => a.atMs > nowMs + 1000 && a.atMs <= startedMs + totalSec(settings) * 1000);
}
