import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { getSubject } from '@/academic/subjects';
import { LiveRoom } from '@/components/room/LiveRoom';
import { ShutRoom } from '@/components/room/ShutRoom';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { BREAK_MINUTES, FOCUS_MINUTES, MAX_ROUNDS } from '@/rooms/constants';
import { useRemoteRoom, useSoloRoom } from '@/rooms/useRoom';
import { cancelRoomAlerts } from '@/rooms/useRoomAlerts';

const pick = <T extends number>(list: readonly T[], v: string | undefined, fallback: T): T => {
  const n = Number(v);
  return (list as readonly number[]).includes(n) ? (n as T) : fallback;
};

/** The route: a room kept on the server (`id`), or one for a student on their own (`solo`). */
export default function RoomLiveRoute() {
  // The time in a study room counts towards the student's study time.
  useStudyTimer();
  const params = useLocalSearchParams<{ id?: string; solo?: string; f?: string; b?: string; r?: string; s?: string }>();
  if (params.solo === '1') {
    const rounds = Math.min(MAX_ROUNDS, Math.max(1, Math.round(Number(params.r) || 4)));
    return (
      <SoloRoom
        focusSec={pick(FOCUS_MINUTES, params.f, 25) * 60}
        breakSec={pick(BREAK_MINUTES, params.b, 5) * 60}
        rounds={rounds}
        subject={typeof params.s === 'string' && (params.s === 'general' || getSubject(params.s)) ? params.s : 'general'}
      />
    );
  }
  if (!params.id) return <ShutRoom why="none" />;
  return <RemoteRoom id={params.id} />;
}

function SoloRoom({ focusSec, breakSec, rounds, subject }: { focusSec: number; breakSec: number; rounds: number; subject: string }) {
  const view = useSoloRoom({ focusSec, breakSec, rounds, subject });
  return <LiveRoom view={view} solo />;
}

function RemoteRoom({ id }: { id: string }) {
  const view = useRemoteRoom(id);
  // A room that has ended must not go on sending "break time".
  useEffect(() => {
    if (view.status === 'gone') void cancelRoomAlerts();
  }, [view.status]);
  if (view.status === 'gone') return <ShutRoom why="ended" room={view.room} />;
  if (!view.room) return <ShutRoom why={view.status === 'error' ? 'unreachable' : 'loading'} error={view.error} />;
  return <LiveRoom view={view} solo={false} />;
}
