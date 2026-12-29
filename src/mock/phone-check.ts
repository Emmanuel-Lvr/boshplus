import { Platform } from 'react-native';

import { syncMockReminders } from './reminders';
import { myPapers } from './rules';
import { useMock } from './store';
import { refreshDay, savePapers } from './sync';

/** What "Check my phone" found out, each thing really looked at. */
export interface PhoneCheck {
  papers: boolean;
  room: boolean;
  /** Minutes the phone's clock is off (0 when it is right). */
  clockOff: number;
  reminders: 'on' | 'off' | 'unsupported';
  signal: boolean;
}

/** Answers and papers need a few hundred kB; this leaves the phone room for everything else it does. */
const ROOM_BYTES = 30 * 1024 * 1024;

async function hasRoom(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  try {
    const { Paths } = await import('expo-file-system');
    return Paths.availableDiskSpace > ROOM_BYTES;
  } catch {
    return true;
  }
}

export async function checkPhone(): Promise<PhoneCheck> {
  const signal = (await refreshDay()) === 'ok';
  if (signal) await savePapers();
  const [room, reminders] = await Promise.all([hasRoom(), syncMockReminders()]);
  const { day, packs, sits, offset } = useMock.getState();
  const mine = day ? myPapers(day) : [];
  const off = Math.round(Math.abs(offset) / 60_000);
  return { papers: mine.length > 0 && mine.every((p) => packs[p.id] || sits[p.id]), room, clockOff: off >= 2 ? off : 0, reminders, signal };
}

/** Things worth looking at. The clock and the signal put themselves right, so they never count. */
export const problemsOf = (c: PhoneCheck) => [!c.papers, !c.room, c.reminders === 'off'].filter(Boolean).length;
