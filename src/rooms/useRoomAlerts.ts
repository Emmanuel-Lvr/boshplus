import { useCallback, useEffect, useRef, useState } from 'react';

import { useT } from '@/i18n';
import type { ReminderPermission } from '@/reminders/platform';

import { planRoomAlerts } from './alerts';
import { roomAlertPlatform, type RoomAlertPlatform } from './alertsPlatform';
import type { TimerSettings } from './timer';

export interface RoomAlerts {
  /** Whether the phone lets us show alerts: `undetermined` until the student has been asked. */
  permission: ReminderPermission | 'checking';
  /** Shows the phone's question the first time (a no-op once it has been answered). */
  ask: () => Promise<void>;
}

/**
 * Keeps the phone's scheduled alerts matching the room's timer: when the timer is running, every coming change of phase is
 * scheduled (so "break time" arrives with the screen off); when it is stopped or finished, nothing is. The alerts are left in
 * place when the screen is closed with the room still going, and removed when the student leaves it (see `cancelRoomAlerts`).
 *
 * `nowMs` is the timer's clock (the server's for a shared room); an alert's time is converted to the phone's clock.
 */
export function useRoomAlerts(settings: TimerSettings, startedMs: number | null, nowMs: number, finished: boolean, platform: RoomAlertPlatform = roomAlertPlatform): RoomAlerts {
  const [permission, setPermission] = useState<RoomAlerts['permission']>('checking');
  const t = useT();
  const latestNow = useRef(nowMs);
  useEffect(() => {
    latestNow.current = nowMs;
  });

  useEffect(() => {
    let stale = false;
    platform.permission().then(
      (p) => {
        if (!stale) setPermission(p);
      },
      () => {
        if (!stale) setPermission('unsupported');
      },
    );
    return () => {
      stale = true;
    };
  }, [platform]);

  const { focusSec, breakSec, rounds } = settings;
  useEffect(() => {
    if (permission !== 'granted') return;
    const timerNow = latestNow.current;
    const phoneNow = Date.now();
    const planned = startedMs === null || finished ? [] : planRoomAlerts({ focusSec, breakSec, rounds }, startedMs, timerNow, t);
    const scheduled = planned.map((a) => ({ id: a.id, at: new Date(phoneNow + (a.atMs - timerNow)), title: a.title, body: a.body }));
    void (scheduled.length > 0 ? platform.replace(scheduled) : platform.cancel()).catch(() => {
      // The phone refused or has no notifications: the timer on screen still works.
    });
  }, [permission, startedMs, finished, focusSec, breakSec, rounds, platform, t]);

  const ask = useCallback(async () => {
    try {
      const current = await platform.permission();
      setPermission(current === 'undetermined' ? await platform.request() : current);
    } catch {
      setPermission('unsupported');
    }
  }, [platform]);

  return { permission, ask };
}

/** Removes the room's alerts (the student left the room, or it ended). Never throws. */
export async function cancelRoomAlerts(platform: RoomAlertPlatform = roomAlertPlatform): Promise<void> {
  try {
    await platform.cancel();
  } catch {
    // Nothing to remove, or no notifications on this phone.
  }
}
