import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { quizRoomApi, QuizRoomError, type QuizRoomApi, type StateAnswer } from './api';
import { pollInterval, type Reaction, type ReportReason, type Team } from './rules';
import type { NewRoomInput, RematchKind, RoomEvent, RoomState } from './types';

/** The app is in front. Right at start-up the state can still be 'unknown': that is not "away". */
const isFront = (state: string | null | undefined): boolean => state !== 'background' && state !== 'inactive';

export type LoadStatus = 'loading' | 'ready' | 'gone' | 'error';

export interface QuizRoomView {
  status: LoadStatus;
  state: RoomState | null;
  /** The server's idea of now (ms), moving four times a second. */
  nowMs: number;
  /** The last read failed (no signal): what is on screen stays, and the room catches up when the phone is back. */
  reconnecting: boolean;
  error: string | null;
  /** Why the student is no longer in the room, when they are not. */
  goneReason: string | null;
  /** The answer this phone sent for the open question, before the server confirmed it. */
  sending: number | null;
  /** Events since the room was opened, newest last (the screen shows them as toasts). */
  events: RoomEvent[];
  actions: {
    answer: (choice: number) => Promise<void>;
    ready: (ready: boolean) => Promise<void>;
    start: () => Promise<void>;
    host: (op: string, target?: string | null, value?: string | null) => Promise<boolean>;
    settings: (s: NewRoomInput) => Promise<boolean>;
    rematch: (kind: RematchKind, topic?: string | null) => Promise<boolean>;
    team: (team: Team) => Promise<void>;
    react: (kind: Reaction) => Promise<void>;
    chat: (body: string) => Promise<boolean>;
    leave: () => Promise<void>;
    report: (target: string, reason: ReportReason | null, block: boolean) => Promise<boolean>;
    clearError: () => void;
    refresh: () => void;
  };
}

/**
 * A quiz room kept on the server, read often enough to feel live: every second while a question is open, a little
 * before each phase is due to end, and gently in the lobby. The phone's clock is only used to count down between reads,
 * corrected by the offset to the server's clock measured on every answer. Coming back to the app (or getting the signal
 * back) simply reads the room again: the server has kept the game going and says where it is.
 */
export function useQuizRoom(roomId: string, api: QuizRoomApi = quizRoomApi, initial?: StateAnswer | null): QuizRoomView {
  const [state, setState] = useState<RoomState | null>(initial?.state ?? null);
  const [offsetMs, setOffsetMs] = useState(initial?.offsetMs ?? 0);
  const [status, setStatus] = useState<LoadStatus>(initial ? 'ready' : 'loading');
  const [error, setError] = useState<string | null>(null);
  const [goneReason, setGoneReason] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [sendingFor, setSendingFor] = useState<{ key: string; choice: number } | null>(null);
  const [events, setEvents] = useState<RoomEvent[]>([]);
  const [tick, setTick] = useState(() => Date.now());
  const [active, setActive] = useState(isFront(AppState.currentState));
  const [kick, setKick] = useState(0);
  const cursor = useRef<number | null>(initial?.state.cursor ?? null);
  // Answers can arrive out of order (a slow poll after a quick answer): an older picture of the room never replaces a newer one.
  const newest = useRef<number>(initial ? Date.parse(initial.state.now) : 0);

  const apply = useCallback((a: StateAnswer) => {
    const at = Date.parse(a.state.now);
    if (Number.isFinite(at) && at < newest.current) return;
    newest.current = at;
    setState(a.state);
    setOffsetMs(a.offsetMs);
    setStatus('ready');
    setReconnecting(false);
    if (a.state.events.length) setEvents((list) => [...list, ...a.state.events].slice(-40));
    if (cursor.current === null || a.state.cursor > cursor.current) cursor.current = a.state.cursor;
  }, []);

  const fail = useCallback((e: unknown) => {
    if (e instanceof QuizRoomError && e.gone) {
      setGoneReason(e.code);
      setStatus('gone');
      return;
    }
    if (e instanceof QuizRoomError && !e.retryable) {
      setError(e.message);
      setStatus((s) => (s === 'ready' ? s : 'error'));
      return;
    }
    setReconnecting(true);
    setStatus((s) => (s === 'loading' ? 'error' : s));
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(isFront(s)));
    return () => sub.remove();
  }, []);

  const roomStatus = state?.room.status ?? null;
  const phaseEndsAt = state?.room.phaseEndsAt ?? null;

  // Read the room now (on opening, coming back to the app, or a refresh), and again after a pause that suits the phase
  // (sooner when the phase is about to end). A new phase only reschedules: the read that brought it is fresh.
  const lastTrigger = useRef('');
  useEffect(() => {
    if (!active || status === 'gone' || roomStatus === 'closed') return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      try {
        const a = await api.state(roomId, cursor.current);
        if (!stopped) apply(a);
      } catch (e) {
        if (!stopped) fail(e);
      }
    };
    const schedule = () => {
      let wait = pollInterval(roomStatus);
      if (phaseEndsAt) {
        const untilEnd = Date.parse(phaseEndsAt) - (Date.now() + offsetMs) + 150;
        if (untilEnd > 0) wait = Math.min(wait, untilEnd);
      }
      timer = setTimeout(async () => {
        await read();
        if (!stopped) schedule();
      }, Math.max(250, wait));
    };
    const trigger = `${roomId}:${active}:${kick}`;
    const immediate = lastTrigger.current !== trigger;
    lastTrigger.current = trigger;
    if (immediate) {
      void read().then(() => {
        if (!stopped) schedule();
      });
    } else schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [api, roomId, active, status === 'gone', roomStatus, phaseEndsAt, kick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The countdown on screen moves four times a second while a game is on.
  const fast = roomStatus === 'countdown' || roomStatus === 'question' || roomStatus === 'next' || roomStatus === 'results' || roomStatus === 'locked';
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), fast ? 250 : 1000);
    return () => clearInterval(id);
  }, [fast]);

  // What this phone sent belongs to one question: a new question starts with nothing sent.
  const questionKey = `${state?.room.sessionId}:${state?.question?.index}`;
  const sending = sendingFor?.key === questionKey ? sendingFor.choice : null;

  const run = useCallback(
    async (call: () => Promise<StateAnswer>): Promise<boolean> => {
      try {
        apply(await call());
        setError(null);
        return true;
      } catch (e) {
        if (e instanceof QuizRoomError && e.gone) {
          setGoneReason(e.code);
          setStatus('gone');
        } else setError(e instanceof Error ? e.message : null);
        return false;
      }
    },
    [apply],
  );

  const actions = useMemo<QuizRoomView['actions']>(
    () => ({
      answer: async (choice) => {
        const index = state?.question?.index;
        if (index === undefined || sending !== null || (state?.question?.yourChoice ?? null) !== null) return;
        setSendingFor({ key: questionKey, choice });
        const ok = await run(() => api.answer(roomId, index, choice));
        // Refused (too late, for one): the choice is not shown as sent.
        if (!ok) setSendingFor(null);
      },
      ready: async (ready) => void (await run(() => api.ready(roomId, ready))),
      start: async () => void (await run(() => api.start(roomId))),
      host: (op, target, value) => run(() => api.host(roomId, op, target, value)),
      settings: (s) => run(() => api.settings(roomId, s)),
      rematch: (kind, topic) => run(() => api.rematch(roomId, kind, topic)),
      team: async (team) => void (await run(() => api.team(roomId, team))),
      react: async (kind) => void (await run(() => api.react(roomId, kind))),
      chat: (body) => run(() => api.chat(roomId, body)),
      leave: async () => {
        try {
          await api.leave(roomId);
        } catch {
          // Gone either way: a phone that stops reading is shown as away, and the room moves on without it.
        }
      },
      report: async (target, reason, block) => {
        try {
          await api.report(roomId, target, reason, block);
          setKick((k) => k + 1);
          return true;
        } catch (e) {
          setError(e instanceof Error ? e.message : null);
          return false;
        }
      },
      clearError: () => setError(null),
      refresh: () => setKick((k) => k + 1),
    }),
    [api, roomId, run, sending, questionKey, state?.question?.index, state?.question?.yourChoice],
  );

  return { status, state, nowMs: tick + offsetMs, reconnecting, error, goneReason, sending, events, actions };
}

/** Seconds left until an ISO time on the server's clock (never negative). */
export const secondsLeft = (iso: string | null | undefined, nowMs: number): number => (iso ? Math.max(0, Math.ceil((Date.parse(iso) - nowMs) / 1000)) : 0);
