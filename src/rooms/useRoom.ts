import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { haptic } from '@/lib/haptics';
import { playEvent, playSound } from '@/lib/sounds';
import { recordLab } from '@/studytools/game/store';

import { roomApi, RoomError, type Cheer, type RoomApi, type RoomJson } from './api';
import { deskKeys } from './scene';
import { useRoomStats } from './store';
import { timerAt, type TimerState } from './timer';

/** How often a room is read. Reading is also how a phone says "I am here". */
export const POLL_MS = 6000;
/** To count a focus block a student must have been there for the start of it: within this fraction of its length. */
export const LATE_FRACTION = 0.2;

/** The app is in front. Right at start-up the state can still be 'unknown': that is not "away". */
const isFront = (state: string | null | undefined): boolean => state !== 'background' && state !== 'inactive';

export type RoomStatus = 'loading' | 'ready' | 'gone' | 'error';

export interface RoomSettings {
  focusSec: number;
  breakSec: number;
  rounds: number;
}

/** A cheer on its way from one desk to another, or to all the others (`to` null). */
export interface RoomCheer {
  key: string;
  /** The desk it came from, and the one it is for (see `deskKeys`). */
  from: string;
  to: string | null;
  cheer: Cheer;
  /** When it was sent (ms, the timer's clock): it stays on the desk until that stretch of the timer is over. */
  atMs: number;
}
/** Enough for every desk of a full room to keep its last one. */
const KEEP_CHEERS = 40;
const NO_CHEERS: RoomCheer[] = [];

export interface RoomView {
  status: RoomStatus;
  room: RoomJson | null;
  /** The server's idea of now (ms), moving every second. */
  nowMs: number;
  timer: TimerState;
  /** The last read failed (no signal): the timer keeps going, and the room refreshes when the phone is back online. */
  reconnecting: boolean;
  error: string | null;
  /** A cheer someone else sent to this student or to everybody, until it has been shown. */
  incoming: { name: string; cheer: Cheer; key: string } | null;
  /** The cheers seen since the room was opened, oldest first, this student's own among them. */
  cheers: RoomCheer[];
  /** A focus block that just finished and counted: shown as a small pat on the back. */
  finishedBlock: { block: number; xp: number; key: string } | null;
  actions: {
    start: () => Promise<void>;
    stop: () => Promise<void>;
    /** `seat` is one friend's desk; without it the cheer is for everybody. */
    cheer: (kind: Cheer, seat?: string | null) => Promise<void>;
    leave: () => Promise<void>;
  };
}

/**
 * Counts finished focus blocks for the student. A block counts when they were in the room at its start: this screen was in
 * front and had the room within the first fifth of the block. Locking the phone or looking away afterwards does not lose it
 * (a locked phone cannot be told from another app, and the daily cap on Lab XP bounds what that could ever be worth). A block
 * the student joined late, or one from before the timer was restarted, does not count. Used by both kinds of room.
 */
function useFocusRewards(roomId: string | null, settings: RoomSettings | null, startedMs: number | null, timer: TimerState, inFront: boolean, localNow: number) {
  const countBlock = useRoomStats((s) => s.countBlock);
  const last = useRoomStats((s) => s.last);
  // The blocks (0-based) of the current run of the timer that this phone was there for the start of.
  const atStart = useRef<Set<number>>(new Set());
  const runStartedMs = useRef<number | null>(null);
  const previousPhase = useRef<TimerState['phase'] | null>(null);
  const previousBlocks = useRef<number | null>(null);

  // Who was there for the start of the block now running.
  useEffect(() => {
    if (runStartedMs.current !== startedMs) {
      // The timer was started again (or stopped): blocks of the earlier run are not this one's.
      runStartedMs.current = startedMs;
      atStart.current = new Set();
      // Blocks already finished when this run was first seen are not this screen's to count.
      previousBlocks.current = timer.blocksDone;
    }
    if (!inFront || startedMs === null || !settings || timer.phase !== 'focus') return;
    const intoBlock = settings.focusSec - timer.remainingSec;
    if (intoBlock <= settings.focusSec * LATE_FRACTION) atStart.current.add(timer.round - 1);
  }, [inFront, startedMs, settings, timer.phase, timer.round, timer.remainingSec, timer.blocksDone]);

  useEffect(() => {
    // Phase changes are felt, not just seen: a tap, and a sound when a block ends.
    if (previousPhase.current !== null && previousPhase.current !== timer.phase) {
      if (timer.phase === 'break' || timer.phase === 'done') {
        haptic.success();
        playSound('complete');
      } else if (timer.phase === 'focus') {
        haptic.tap();
        // The timer starting, or a break ending and the next focus block beginning.
        playEvent(previousPhase.current === 'waiting' ? 'timer.start' : 'timer.phase');
      }
    }
    previousPhase.current = timer.phase;
  }, [timer.phase]);

  useEffect(() => {
    const done = timer.blocksDone;
    const before = previousBlocks.current;
    previousBlocks.current = done;
    // The first reading only sets the baseline: a block that finished before this screen looked is not its to count.
    if (before === null || done <= before || !roomId || !settings) return;
    // Every block that finished since the last look (there can be more than one after a long lock), each only if the
    // student was there for its start.
    for (let block = before; block < done; block += 1) {
      if (!atStart.current.has(block)) continue;
      if (countBlock(roomId, block, settings.focusSec / 60)) recordLab('focus', `${roomId}:${block}`);
    }
  }, [timer.blocksDone, roomId, settings, countBlock]);

  // "Block done" is shown for a few seconds after it counted.
  return last && last.roomId === roomId && localNow - last.at < 6000 ? { block: last.block, xp: 5, key: `${last.roomId}:${last.block}` } : null;
}

/** A room kept on the server: read every few seconds, and the timer worked out against the server's clock. */
export function useRemoteRoom(roomId: string, api: RoomApi = roomApi): RoomView {
  const [room, setRoom] = useState<RoomJson | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [status, setStatus] = useState<RoomStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [tick, setTick] = useState(() => Date.now());
  const [active, setActive] = useState(isFront(AppState.currentState));
  const [incoming, setIncoming] = useState<RoomView['incoming']>(null);
  const [cheers, setCheers] = useState<RoomCheer[]>(NO_CHEERS);
  const shownCheers = useRef(new Set<string>());
  /** This student's own desk and the clocks' difference, for a cheer they send. */
  const mine = useRef({ desk: '', offsetMs: 0 });

  const apply = useCallback((answer: { room: RoomJson; offsetMs: number }) => {
    setRoom(answer.room);
    setOffsetMs(answer.offsetMs);
    setStatus('ready');
    setReconnecting(false);
    setError(null);
    // A cheer from someone else, shown once.
    const desks = deskKeys(answer.room.members);
    const you = desks[answer.room.members.findIndex((m) => m.you)] ?? '';
    mine.current = { desk: you, offsetMs: answer.offsetMs };
    const fresh: RoomCheer[] = [];
    answer.room.members.forEach((m, i) => {
      if (m.you || !m.cheer || !m.cheerAt) return;
      const key = `${desks[i]}:${m.cheerAt}`;
      if (shownCheers.current.has(key)) return;
      shownCheers.current.add(key);
      const to = m.cheerSeat ?? null;
      fresh.push({ key, from: desks[i], to, cheer: m.cheer, atMs: Date.parse(m.cheerAt) });
      // One friend's cheer for another is seen on their desk, and nothing more is said about it.
      if (to !== null && to !== you) return;
      setIncoming({ name: m.name, cheer: m.cheer, key });
      playEvent('message.receive');
    });
    if (fresh.length > 0) setCheers((all) => [...all, ...fresh].slice(-KEEP_CHEERS));
  }, []);

  const fail = useCallback((e: unknown) => {
    if (e instanceof RoomError && e.gone) {
      setStatus('gone');
      return;
    }
    if (e instanceof RoomError && !e.retryable) {
      setError(e.message);
      setStatus((s) => (s === 'ready' ? s : 'error'));
      return;
    }
    // Offline or busy: keep what is on screen, and try again at the next read.
    setReconnecting(true);
    setStatus((s) => (s === 'loading' ? 'error' : s));
    setError(e instanceof Error ? e.message : null);
  }, []);

  // Read the room now and then while the app is in front.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(isFront(s)));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!active || status === 'gone') return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      try {
        const answer = await api.state(roomId);
        if (!stopped) apply(answer);
      } catch (e) {
        if (!stopped) fail(e);
      }
      if (!stopped) timer = setTimeout(read, POLL_MS);
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [api, roomId, active, apply, fail, status === 'gone']); // eslint-disable-line react-hooks/exhaustive-deps

  // The clock on screen moves every second.
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const nowMs = tick + offsetMs;
  const settings = useMemo<RoomSettings | null>(() => (room ? { focusSec: room.focusSec, breakSec: room.breakSec, rounds: room.rounds } : null), [room?.focusSec, room?.breakSec, room?.rounds]); // eslint-disable-line react-hooks/exhaustive-deps
  const startedMs = room?.startedAt ? Date.parse(room.startedAt) : null;
  const timer = useMemo(() => (settings ? timerAt(settings, startedMs, nowMs) : timerAt({ focusSec: 1500, breakSec: 300, rounds: 4 }, null, nowMs)), [settings, startedMs, nowMs]);
  // In the room: the app is in front and the room has been read at least once (the signal may be down, and that is fine).
  const finishedBlock = useFocusRewards(room?.id ?? null, settings, startedMs, timer, active && room !== null, tick);

  // Something changed (a cheer was shown for a while): let it go.
  useEffect(() => {
    if (!incoming) return undefined;
    const id = setTimeout(() => setIncoming(null), 3500);
    return () => clearTimeout(id);
  }, [incoming]);

  const run = useCallback(
    async (call: () => Promise<{ room: RoomJson; offsetMs: number }>) => {
      try {
        apply(await call());
        return true;
      } catch (e) {
        if (e instanceof RoomError) {
          if (e.gone) setStatus('gone');
          else setError(e.message);
        } else setError(e instanceof Error ? e.message : null);
        return false;
      }
    },
    [apply],
  );

  const actions = useMemo(
    () => ({
      start: async () => {
        await run(() => api.start(roomId));
      },
      stop: async () => {
        await run(() => api.stop(roomId));
      },
      cheer: async (kind: Cheer, seat: string | null = null) => {
        // It flies at once, and is taken back if the server never got it.
        const atMs = Date.now() + mine.current.offsetMs;
        const key = `${mine.current.desk}:mine:${atMs}`;
        setCheers((all) => [...all, { key, from: mine.current.desk, to: seat, cheer: kind, atMs }].slice(-KEEP_CHEERS));
        if (!(await run(() => (seat ? api.cheer(roomId, kind, seat) : api.cheer(roomId, kind))))) setCheers((all) => all.filter((c) => c.key !== key));
      },
      leave: async () => {
        try {
          await api.leave(roomId);
        } catch {
          // Gone either way: the server drops a phone that stops reading after a while.
        }
      },
    }),
    [api, roomId, run],
  );

  return { status, room, nowMs, timer, reconnecting, error, incoming, cheers, finishedBlock, actions };
}

/** A room for one: the same timer and screen, kept on the phone, with nobody else in it and no network. */
export function useSoloRoom(settings: RoomSettings & { subject: string; code?: string }): RoomView {
  const [startedMs, setStartedMs] = useState<number | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const [active, setActive] = useState(isFront(AppState.currentState));
  const [id] = useState(() => `solo-${Date.now().toString(36)}`);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(isFront(s)));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const room = useMemo<RoomJson>(
    () => ({
      id,
      code: settings.code ?? 'SOLO',
      subject: settings.subject,
      focusSec: settings.focusSec,
      breakSec: settings.breakSec,
      rounds: settings.rounds,
      startedAt: startedMs === null ? null : new Date(startedMs).toISOString(),
      owner: true,
      members: [{ name: 'You', level: 1, here: true, you: true, owner: true, cheer: null, cheerAt: null }],
    }),
    [id, settings.code, settings.subject, settings.focusSec, settings.breakSec, settings.rounds, startedMs],
  );
  const timerSettings = useMemo(() => ({ focusSec: settings.focusSec, breakSec: settings.breakSec, rounds: settings.rounds }), [settings.focusSec, settings.breakSec, settings.rounds]);
  const timer = useMemo(() => timerAt(timerSettings, startedMs, tick), [timerSettings, startedMs, tick]);
  const finishedBlock = useFocusRewards(id, timerSettings, startedMs, timer, active, tick);

  const actions = useMemo(
    () => ({
      start: async () => setStartedMs(Date.now()),
      stop: async () => setStartedMs(null),
      cheer: async () => {},
      leave: async () => {},
    }),
    [],
  );

  return { status: 'ready', room, nowMs: tick, timer, reconnecting: false, error: null, incoming: null, cheers: NO_CHEERS, finishedBlock, actions };
}
