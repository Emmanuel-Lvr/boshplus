import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { TextInput } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import RoomScreen from '@/app/study-tools/rooms/[id]';
import CreateRoom from '@/app/study-tools/rooms/create';
import ExploreRooms from '@/app/study-tools/rooms/explore';
import StudyRoomsHome from '@/app/study-tools/rooms/index';
import JoinWithCode from '@/app/study-tools/rooms/join';
import { quizRoomApi, type QuizRoomApi, type StateAnswer } from '@/rooms/quiz/api';
import type { RoomCard, RoomState } from '@/rooms/quiz/types';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

const ID = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
let mockAccount: string | null = 'user_me';
const mockApi = quizRoomApi as unknown as { [K in keyof QuizRoomApi]: jest.MockedFunction<QuizRoomApi[K]> };

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/useStudyTimer', () => ({ useStudyTimer: () => undefined }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/hooks/use-keyboard-height', () => ({ useKeyboardHeight: () => 0 }));
jest.mock('@/rooms/useAccount', () => ({ useAccountId: () => mockAccount }));
jest.mock('@/components/game/ConfettiRain', () => ({ ConfettiRain: () => null }));
jest.mock('@/rooms/quiz/api', () => {
  const actual = jest.requireActual('@/rooms/quiz/api') as typeof import('@/rooms/quiz/api');
  const names = ['state', 'explore', 'peek', 'mine', 'live', 'history', 'game', 'rewards', 'ack', 'create', 'quick', 'join', 'answer', 'ready', 'start', 'host', 'settings', 'rematch', 'team', 'react', 'chat', 'leave', 'report'];
  return { ...actual, quizRoomApi: Object.fromEntries(names.map((n) => [n, jest.fn()])) };
});

const NOW = Date.parse('2026-11-02T09:00:00.000Z');
const iso = (ms: number) => new Date(NOW + ms).toISOString();
const me = { pid: 'p1', name: 'Ada', avatar: null, country: 'CM', role: 'host' as const, team: null, ready: false, here: true, you: true, left: false, score: 0, rank: null, prevRank: null, correct: 0, streak: 0, answered: false };
const ben = { ...me, pid: 'p2', name: 'Ben', country: null, role: 'player' as const, you: false, ready: true };
const room = (over: Partial<RoomState['room']> = {}): RoomState['room'] => ({
  id: ID, code: 'BOSH-7K9P', name: 'Maths night', visibility: 'private', mode: 'classic', level: 'GCE_OL', subject: 'ol-math', topic: 'Algebra', difficulty: 'medium', language: 'en',
  questionCount: 3, timePerQuestion: 20, maxPlayers: 8, source: 'official', hasPassword: false, approval: false, locked: false, chat: true, quick: false, status: 'waiting',
  phaseEndsAt: null, index: 0, sessionId: 's1', sessionNumber: 1, startedAt: null, autoStartAt: null, scheduledAt: null, closedReason: null, questionsNote: null, ...over,
});
const roomState = (over: Partial<RoomState> = {}): RoomState => ({
  now: iso(0), cursor: 1, room: room(), you: { pid: 'p1', role: 'host', status: 'active', ready: false, team: null, host: true }, players: [me, ben], pending: [],
  question: null, reveal: null, teams: null, final: null, chat: [], reactions: [], events: [], ...over,
});
const ans = (s: RoomState): StateAnswer => ({ state: s, offsetMs: 0 });

const mounted: ReactTestRenderer[] = [];
const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
};
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const byLabel = (r: ReactTestRenderer, label: string | RegExp) =>
  r.root.find((n) => typeof n.props.accessibilityLabel === 'string' && typeof n.props.onPress === 'function' && (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel)));
const press = async (node: ReactTestInstance) => {
  await act(async () => {
    node.props.onPress();
  });
};
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'queueMicrotask'] });
  for (const f of Object.values(mockApi)) f.mockReset();
  mockApi.rewards.mockResolvedValue({ unclaimed: [], coins: 0, games: 0, wins: 0, achievements: [] });
  mockApi.leave.mockResolvedValue(undefined);
  mockPush.mockReset();
  mockReplace.mockReset();
  mockParams = {};
  mockAccount = 'user_me';
  useSettingsStore.setState({ language: 'en' });
  wipeLocalAccountData();
});
afterEach(() => {
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
  jest.useRealTimers();
});

describe('the Study Rooms home', () => {
  it('shows the four ways in, and live numbers counted by the server', async () => {
    mockApi.live.mockResolvedValue({ students: 12, rooms: 3, countries: 2 });
    mockApi.mine.mockResolvedValue(null);
    mockApi.history.mockResolvedValue([]);
    mockApi.explore.mockResolvedValue({ rooms: [], offsetMs: 0 });
    const r = render(<StudyRoomsHome />);
    await flush();
    const text = screenText(r);
    for (const s of ['Explore Rooms', 'Quick Match', 'Create Room', 'Join with Code', '12 students in rooms now', '3 open rooms', '2 countries', 'Focus Together']) expect(text).toContain(s);
    await press(byLabel(r, /^Quick Match\./));
    expect(mockPush).toHaveBeenCalledWith('/study-tools/rooms/quick');
  });

  it('asks a student without an account to sign in, and still offers the focus timer', async () => {
    mockAccount = null;
    const r = render(<StudyRoomsHome />);
    await flush();
    expect(screenText(r)).toContain('Sign in to your BoshPlus account');
    expect(byLabel(r, /^Explore Rooms\./).props.disabled).toBe(true);
    expect(mockApi.live).not.toHaveBeenCalled();
  });

  it('is in French when the app is', async () => {
    useSettingsStore.setState({ language: 'fr' });
    mockApi.live.mockResolvedValue({ students: 0, rooms: 0, countries: 0 });
    mockApi.mine.mockResolvedValue(null);
    mockApi.history.mockResolvedValue([]);
    mockApi.explore.mockResolvedValue({ rooms: [], offsetMs: 0 });
    const r = render(<StudyRoomsHome />);
    await flush();
    expect(screenText(r)).toContain('Explorer les salles');
    expect(screenText(r)).toContain('Rejoindre avec un code');
  });
});

describe('Explore', () => {
  const card: RoomCard = { id: ID, name: 'Algebra sprint', level: 'GCE_OL', subject: 'ol-math', topic: 'Algebra', difficulty: 'medium', language: 'en', mode: 'classic', players: 3, maxPlayers: 8, flags: ['CM', 'NG'], hostName: 'Ada', hostAvatar: null, status: 'waiting', startsAt: null, questionCount: 10, timePerQuestion: 20, createdAt: iso(0), quick: false };

  it('lists open rooms and joins one', async () => {
    mockApi.explore.mockResolvedValue({ rooms: [card], offsetMs: 0 });
    mockApi.join.mockResolvedValue(ans(roomState()));
    const r = render(<ExploreRooms />);
    await flush();
    expect(screenText(r)).toContain('Algebra sprint');
    expect(screenText(r)).toContain('3 of 8');
    await press(r.root.find((n) => n.props.label === 'Join' && typeof n.props.onPress === 'function'));
    expect(mockApi.join).toHaveBeenCalledWith({ room: ID }, { spectate: false, country: null });
    expect(mockPush).toHaveBeenCalledWith(`/study-tools/rooms/${ID}`);
  });

  it('offers a match when nothing is open', async () => {
    mockApi.explore.mockResolvedValue({ rooms: [], offsetMs: 0 });
    const r = render(<ExploreRooms />);
    await flush();
    expect(screenText(r)).toContain('No open rooms right now');
  });
});

describe('Join with Code', () => {
  it('looks the room up as soon as the code is complete, asks for its password, and joins', async () => {
    mockApi.peek.mockResolvedValue({ id: ID, name: 'Maths night', level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'medium', language: 'en', mode: 'classic', status: 'waiting', players: 2, maxPlayers: 8, hostName: 'Ada', hasPassword: true, approval: false, locked: false, expired: false, member: false });
    mockApi.join.mockResolvedValue(ans(roomState()));
    const r = render(<JoinWithCode />);
    const input = r.root.findAllByType(TextInput)[0];
    await act(async () => input.props.onChangeText('bosh-7k9p'));
    await flush();
    expect(mockApi.peek).toHaveBeenCalledWith('BOSH-7K9P');
    expect(screenText(r)).toContain('Hosted by Ada');
    const password = r.root.findAllByType(TextInput).find((n) => n.props.accessibilityLabel === 'Room password')!;
    await act(async () => password.props.onChangeText('sesame'));
    await press(r.root.find((n) => n.props.label === 'Join room' && typeof n.props.onPress === 'function'));
    expect(mockApi.join).toHaveBeenCalledWith({ code: 'BOSH-7K9P' }, { password: 'sesame', country: null });
    expect(mockReplace).toHaveBeenCalledWith(`/study-tools/rooms/${ID}`);
  });

  it('says a room has ended before anyone presses Join', async () => {
    mockApi.peek.mockResolvedValue({ id: ID, name: 'Old', level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'medium', language: 'en', mode: 'classic', status: 'closed', players: 0, maxPlayers: 8, hostName: 'Ada', hasPassword: false, approval: false, locked: false, expired: true, member: false });
    const r = render(<JoinWithCode />);
    await act(async () => r.root.findAllByType(TextInput)[0].props.onChangeText('7K9P'));
    await flush();
    expect(screenText(r)).toContain('That room has ended.');
    expect(r.root.find((n) => n.props.label === 'Join room').props.disabled).toBe(true);
  });
});

describe('Create a room', () => {
  it('goes through the four steps and creates a private room', async () => {
    mockApi.create.mockResolvedValue(ans(roomState()));
    const r = render(<CreateRoom />);
    await press(byLabel(r, /^Private room/));
    await press(r.root.find((n) => n.props.label === 'Next'));
    await act(async () => r.root.findAllByType(TextInput).find((n) => n.props.accessibilityLabel === 'Room name')!.props.onChangeText('Maths night'));
    await press(r.root.find((n) => n.props.label === 'Next'));
    await press(r.root.find((n) => n.props.label === 'Next'));
    expect(screenText(r)).toContain('Maths night');
    await press(r.root.find((n) => n.props.label === 'Create room'));
    expect(mockApi.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Maths night', visibility: 'private', source: 'official', approval: false }), null);
    expect(mockReplace).toHaveBeenCalledWith(`/study-tools/rooms/${ID}`);
  });

  it('will not go on without a name', async () => {
    const r = render(<CreateRoom />);
    await press(r.root.find((n) => n.props.label === 'Next'));
    await press(r.root.find((n) => n.props.label === 'Next'));
    expect(screenText(r)).toContain('Give your room a name.');
  });
});

describe('a quiz room', () => {
  beforeEach(() => {
    mockParams = { id: ID };
  });

  it('lets the host start from the lobby, with the code to share and who is ready', async () => {
    mockApi.state.mockResolvedValue(ans(roomState()));
    mockApi.start.mockResolvedValue(ans(roomState({ room: room({ status: 'countdown', phaseEndsAt: iso(4000) }) })));
    const r = render(<RoomScreen />);
    await flush();
    const text = screenText(r);
    expect(text).toContain('BOSH-7K9P');
    expect(text).toContain('Players · 2 of 2 ready');
    await press(r.root.find((n) => n.props.label === 'Start the quiz'));
    expect(mockApi.start).toHaveBeenCalledWith(ID);
    expect(screenText(r)).toContain('Get ready');
  });

  it('shows a question, sends one answer, and says it is submitted without saying if it is right', async () => {
    const q = roomState({ room: room({ status: 'question', phaseEndsAt: iso(20_500) }), question: { index: 0, total: 3, kind: 'mcq', prompt: 'Solve 2x = 4', options: ['1', '2', '3', '4'], startedAt: iso(0), endsAt: iso(20_000), answered: 0, eligible: 2, yourChoice: null } });
    mockApi.state.mockResolvedValue(ans(q));
    mockApi.answer.mockResolvedValue(ans({ ...q, now: iso(1000), question: { ...q.question!, yourChoice: 1, answered: 1 } }));
    const r = render(<RoomScreen />);
    await flush();
    expect(screenText(r)).toContain('Question 1 of 3');
    expect(screenText(r)).toContain('20 s');
    await press(byLabel(r, 'Answer B: 2'));
    expect(mockApi.answer).toHaveBeenCalledWith(ID, 0, 1);
    const text = screenText(r);
    expect(text).toContain('Answer submitted');
    expect(text).not.toContain('Correct answer');
  });

  it('reveals the answer, the points and the leaderboard with rank movement', async () => {
    mockApi.state.mockResolvedValue(
      ans(
        roomState({
          room: room({ status: 'results', phaseEndsAt: iso(7000) }),
          question: { index: 0, total: 3, prompt: 'Solve 2x = 4', options: ['1', '2', '3', '4'] },
          reveal: { index: 0, correct: 1, explanation: 'Divide both sides by 2.', distribution: [0, 2, 0, 0], you: { choice: 1, correct: true, points: 138, speedBonus: 38, streakBonus: 0, streak: 1, responseMs: 5000, rank: 1 } },
          players: [{ ...me, score: 138, rank: 1, prevRank: 2 }, { ...ben, score: 120, rank: 2, prevRank: 1 }],
        }),
      ),
    );
    const r = render(<RoomScreen />);
    await flush();
    const text = screenText(r);
    for (const s of ['You got it', '2 of 2 players chose B.', 'Divide both sides by 2.', '+38', 'Leaderboard', 'Up 1', 'Down 1']) expect(text).toContain(s);
  });

  it('ends on a podium, adds the rewards once, and offers the host a rematch', async () => {
    mockApi.state.mockResolvedValue(
      ans(
        roomState({
          room: room({ status: 'finished' }),
          final: {
            sessionId: 's1',
            winnerTeam: null,
            standings: [
              { pid: 'p1', name: 'Ada', avatar: null, country: 'CM', you: true, rank: 1, score: 420, correct: 3, wrong: 0, unanswered: 0, accuracy: 100, avgMs: 4200, longestStreak: 3, team: null, awards: ['brain_master'], left: false },
              { pid: 'p2', name: 'Ben', avatar: null, country: null, you: false, rank: 2, score: 200, correct: 2, wrong: 1, unanswered: 0, accuracy: 67, avgMs: 9000, longestStreak: 2, team: null, awards: [], left: false },
            ],
            rewards: [{ kind: 'game', xp: 31, coins: 40 }],
          },
        }),
      ),
    );
    mockApi.rewards.mockResolvedValue({ unclaimed: [{ id: '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', kind: 'game', xp: 31, coins: 40, answered: 3, correct: 3, level: 'GCE_OL', sessionId: 's1' }], coins: 40, games: 1, wins: 1, achievements: [] });
    mockApi.ack.mockResolvedValue(1);
    const r = render(<RoomScreen />);
    await flush();
    await flush();
    const text = screenText(r);
    for (const s of ['You won!', '+31 XP', '+40 coins', 'Brain Master', 'Your Game', 'Play again with this group']) expect(text).toContain(s);
    expect(useUserStore.getState().totalXp).toBe(31);
    await press(r.root.find((n) => n.props.label === 'Play again with this group'));
    expect(screenText(r)).toContain('Same topic, new questions');
  });

  it('says so when the student was removed', async () => {
    const { QuizRoomError } = jest.requireActual('@/rooms/quiz/api') as typeof import('@/rooms/quiz/api');
    mockApi.state.mockRejectedValue(new QuizRoomError(403, 'removed', 'removed'));
    const r = render(<RoomScreen />);
    await flush();
    expect(screenText(r)).toContain('You were removed');
  });
});
