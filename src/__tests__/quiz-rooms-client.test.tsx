import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { createQuizRoomApi, QuizRoomError, type QuizRoomApi, type StateAnswer } from '@/rooms/quiz/api';
import { claimRewards, sharedCountry, useQuizRoomPrefs } from '@/rooms/quiz/store';
import type { RewardsSummary, RoomState } from '@/rooms/quiz/types';
import { useQuizRoom, type QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

const ROOM = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const REWARD = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

const state = (over: Partial<RoomState> = {}, nowIso = '2026-11-02T09:00:00.000Z'): RoomState => ({
  now: nowIso,
  cursor: 1,
  room: {
    id: ROOM, code: 'BOSH-7K9P', name: 'Maths night', visibility: 'public', mode: 'classic', level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'medium', language: 'en',
    questionCount: 3, timePerQuestion: 20, maxPlayers: 8, source: 'official', hasPassword: false, approval: false, locked: false, chat: true, quick: false, status: 'waiting',
    phaseEndsAt: null, index: 0, sessionId: 's1', sessionNumber: 1, startedAt: null, autoStartAt: null, scheduledAt: null, closedReason: null, questionsNote: null,
  },
  you: { pid: 'p1', role: 'player', status: 'active', ready: false, team: null, host: false },
  players: [],
  pending: [],
  question: null,
  reveal: null,
  teams: null,
  final: null,
  chat: [],
  reactions: [],
  events: [],
  ...over,
});

describe('the API client', () => {
  it('sends the session token, and measures the server clock halfway through the round trip', async () => {
    let clock = 1_000_000;
    const fetchImpl = jest.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>).authorization).toBe('Bearer tok');
      clock += 400;
      return Response.json(state({}, new Date(1_000_000 + 200 + 5000).toISOString()));
    });
    const api = createQuizRoomApi(async () => 'tok', fetchImpl as never, () => clock);
    const a = await api.state(ROOM, 4);
    expect(fetchImpl.mock.calls[0][0]).toBe(`/api/study-rooms?view=state&room=${ROOM}&since=4`);
    expect(a.offsetMs).toBe(5000);
  });

  it('turns failures into errors the screens understand', async () => {
    const offline = createQuizRoomApi(async () => 'tok', (async () => { throw new Error('net'); }) as never);
    await expect(offline.state(ROOM, null)).rejects.toMatchObject({ status: 0, code: 'offline', retryable: true });
    const gone = createQuizRoomApi(async () => 'tok', (async () => Response.json({ error: 'not_member' }, { status: 404 })) as never);
    await expect(gone.state(ROOM, null)).rejects.toMatchObject({ gone: true });
    const noLogin = createQuizRoomApi(async () => null, jest.fn() as never);
    await expect(noLogin.mine()).rejects.toMatchObject({ code: 'unauthorized' });
  });
});

describe('rewards', () => {
  beforeEach(() => {
    wipeLocalAccountData();
  });

  const fakeApi = (summary: RewardsSummary) => {
    const ack = jest.fn(async (_ids: string[]) => summary.unclaimed.length);
    return { api: { rewards: jest.fn(async () => summary), ack } as unknown as QuizRoomApi, ack };
  };
  const summary: RewardsSummary = {
    unclaimed: [{ id: REWARD, kind: 'game', xp: 35, coins: 70, answered: 5, correct: 5, level: 'GCE_OL', sessionId: ROOM }],
    coins: 70,
    games: 1,
    wins: 1,
    achievements: [],
  };

  it('adds a reward to the student\'s XP once, even if asked again or twice at the same moment', async () => {
    const { api, ack } = fakeApi(summary);
    const [a, b] = await Promise.all([claimRewards(api), claimRewards(api)]);
    expect(a.xp + (b === a ? 0 : b.xp)).toBe(35);
    const again = await claimRewards(api);
    expect(again.xp).toBe(0);
    expect(useUserStore.getState().totalXp).toBe(35);
    expect(ack).toHaveBeenCalledWith([REWARD]);
  });

  it('keeps what the feedback screen was going to show', async () => {
    useUserStore.setState({ lastReward: null });
    await claimRewards(fakeApi(summary).api);
    expect(useUserStore.getState().lastReward).toBeNull();
  });

  it('only sends a country the student chose to show', () => {
    useQuizRoomPrefs.getState().setFlag(false, 'CM');
    expect(sharedCountry()).toBeNull();
    useQuizRoomPrefs.getState().setFlag(true, 'CM');
    expect(sharedCountry()).toBe('CM');
  });
});

describe('following a room', () => {
  let r: ReactTestRenderer | null = null;
  let view!: QuizRoomView;
  function Probe({ api }: { api: QuizRoomApi }) {
    view = useQuizRoom(ROOM, api);
    return null;
  }
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    act(() => r?.unmount());
    r = null;
    jest.useRealTimers();
  });
  const flush = async (ms = 0) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
      await Promise.resolve();
      await Promise.resolve();
    });
  };
  const answer = (s: RoomState): StateAnswer => ({ state: s, offsetMs: 0 });

  it('keeps showing the room through a lost connection and says it is reconnecting, then carries on', async () => {
    const reads = [answer(state()), new QuizRoomError(0, 'offline', 'offline'), answer(state({ room: { ...state().room, status: 'countdown' } }, '2026-11-02T09:00:05.000Z'))];
    const api = { state: jest.fn(async () => { const next = reads.shift()!; if (next instanceof Error) throw next; return next; }) } as unknown as QuizRoomApi;
    act(() => {
      r = create(<Probe api={api} />);
    });
    await flush();
    expect(view.status).toBe('ready');
    await flush(3000);
    expect(view.reconnecting).toBe(true);
    expect(view.state?.room.status).toBe('waiting');
    await flush(3000);
    expect(view.reconnecting).toBe(false);
    expect(view.state?.room.status).toBe('countdown');
  });

  it('never lets an older picture of the room replace a newer one', async () => {
    const api = {
      state: jest.fn(async () => answer(state({ room: { ...state().room, status: 'question' } }, '2026-11-02T09:00:20.000Z'))),
      ready: jest.fn(async () => answer(state({}, '2026-11-02T09:00:10.000Z'))),
    } as unknown as QuizRoomApi;
    act(() => {
      r = create(<Probe api={api} />);
    });
    await flush();
    await act(async () => {
      await view.actions.ready(true);
    });
    expect(view.state?.room.status).toBe('question');
  });

  it('says when the student is no longer in the room', async () => {
    const api = { state: jest.fn(async () => { throw new QuizRoomError(403, 'removed', 'removed'); }) } as unknown as QuizRoomApi;
    act(() => {
      r = create(<Probe api={api} />);
    });
    await flush();
    expect([view.status, view.goneReason]).toEqual(['gone', 'removed']);
  });

  it('sends one answer per question and shows it as sent at once', async () => {
    const q = state({ room: { ...state().room, status: 'question', phaseEndsAt: '2026-11-02T09:00:20.500Z' }, question: { index: 0, total: 3, prompt: 'Q?', options: ['a', 'b'], yourChoice: null } });
    let resolve!: (a: StateAnswer) => void;
    const api = {
      state: jest.fn(async () => answer(q)),
      answer: jest.fn(() => new Promise<StateAnswer>((res) => (resolve = res))),
    } as unknown as QuizRoomApi;
    act(() => {
      r = create(<Probe api={api} />);
    });
    await flush();
    act(() => {
      void view.actions.answer(1);
    });
    expect(view.sending).toBe(1);
    act(() => {
      void view.actions.answer(0);
    });
    expect(api.answer).toHaveBeenCalledTimes(1);
    await act(async () => resolve(answer({ ...q, now: '2026-11-02T09:00:03.000Z', question: { ...q.question!, yourChoice: 1 } })));
    expect(view.state?.question?.yourChoice).toBe(1);
  });
});
