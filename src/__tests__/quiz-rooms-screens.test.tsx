import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { TextInput } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import RoomScreen from '@/app/study-tools/rooms/[id]';
import CreateRoom from '@/app/study-tools/rooms/create';
import ExploreRooms from '@/app/study-tools/rooms/explore';
import StudyRoomsHome from '@/app/study-tools/rooms/index';
import JoinWithCode from '@/app/study-tools/rooms/join';
import { resolveMistakes } from '@/data/mistakes';
import { quizRoomApi, QuizRoomError, type QuizRoomApi, type StateAnswer } from '@/rooms/quiz/api';
import type { RoomCard, RoomState } from '@/rooms/quiz/types';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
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
let mockCalm = true;
jest.mock('react-native-reanimated', () => ({ __esModule: true, ...(jest.requireActual('react-native-reanimated') as object), useReducedMotion: () => mockCalm }));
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
const byLabelOnly = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label).length > 0;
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
  mockCalm = true;
  mockAccount = 'user_me';
  useSettingsStore.setState({ language: 'en' });
  wipeLocalAccountData();
});
afterEach(() => {
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
  jest.useRealTimers();
});

describe('the Quiz Battles home', () => {
  it('shows the ways in, the open battles, and live numbers counted by the server', async () => {
    mockApi.live.mockResolvedValue({ students: 12, rooms: 3, countries: 2 });
    mockApi.mine.mockResolvedValue(null);
    mockApi.explore.mockResolvedValue({ rooms: [], offsetMs: 0 });
    const r = render(<StudyRoomsHome />);
    await flush();
    const text = screenText(r);
    for (const s of ['Quiz Battles', 'Quick match', 'Create', 'Join', 'Explore']) expect(text).toContain(s);
    expect(text).toMatch(/12 students/);
    await press(r.root.find((n) => n.props.label === 'Quick match' && typeof n.props.onPress === 'function'));
    expect(mockPush).toHaveBeenCalledWith('/study-tools/rooms/quick');
  });

  it('asks a student without an account to sign in', async () => {
    mockAccount = null;
    const r = render(<StudyRoomsHome />);
    await flush();
    expect(screenText(r)).toContain('Sign in to your BoshPlus account');
    expect(mockApi.live).not.toHaveBeenCalled();
  });

  it('is in French when the app is', async () => {
    useSettingsStore.setState({ language: 'fr' });
    mockApi.live.mockResolvedValue({ students: 0, rooms: 0, countries: 0 });
    mockApi.mine.mockResolvedValue(null);
    mockApi.explore.mockResolvedValue({ rooms: [], offsetMs: 0 });
    const r = render(<StudyRoomsHome />);
    await flush();
    expect(screenText(r)).toContain('Duels de quiz');
    expect(screenText(r)).not.toMatch(/Find a battle|Explore\b/);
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
    await press(r.root.find((n) => n.props.label === 'Go to the stage' && typeof n.props.onPress === 'function'));
    expect(mockApi.join).toHaveBeenCalledWith({ code: 'BOSH-7K9P' }, { password: 'sesame', country: null });
    expect(mockReplace).toHaveBeenCalledWith(`/study-tools/rooms/${ID}`);
  });

  it('says a room has ended before anyone presses Join', async () => {
    mockApi.peek.mockResolvedValue({ id: ID, name: 'Old', level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'medium', language: 'en', mode: 'classic', status: 'closed', players: 0, maxPlayers: 8, hostName: 'Ada', hasPassword: false, approval: false, locked: false, expired: true, member: false });
    const r = render(<JoinWithCode />);
    await act(async () => r.root.findAllByType(TextInput)[0].props.onChangeText('7K9P'));
    await flush();
    expect(screenText(r)).toContain('That room has ended.');
    expect(r.root.find((n) => n.props.label === 'Go to the stage').props.disabled).toBe(true);
  });
});

describe('Create a battle', () => {
  it('makes a private room from one page', async () => {
    mockApi.create.mockResolvedValue(ans(roomState()));
    const r = render(<CreateRoom />);
    await press(r.root.find((n) => n.props.label === 'Create the battle' && typeof n.props.onPress === 'function'));
    expect(mockApi.create).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'private', source: 'official', approval: false, mode: 'classic' }), null);
    expect((mockApi.create.mock.calls[0][0] as { name: string }).name.length).toBeGreaterThan(3);
    expect(mockReplace).toHaveBeenCalledWith(`/study-tools/rooms/${ID}`);
  });
});

const standing = { country: null, left: false, team: null, awards: [] as never[], unanswered: 0 };
const QUESTION = { index: 0, total: 3, kind: 'mcq' as const, prompt: 'Solve 2x = 4', options: ['1', '2', '3', '4'] };
const button = (r: ReactTestRenderer, label: string) => r.root.find((n) => n.props.label === label && typeof n.props.onPress === 'function');
const wait = async (ms: number) => {
  // In small steps, so a timer set by a screen that has just been drawn runs too.
  for (let left = ms; left > 0; left -= 250) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(Math.min(250, left));
    });
  }
};

describe('a quiz battle', () => {
  beforeEach(() => {
    mockParams = { id: ID };
    mockApi.game.mockRejectedValue(new Error('offline'));
  });
  const open = async (s: RoomState) => {
    mockApi.state.mockResolvedValue(ans(s));
    const r = render(<RoomScreen />);
    await flush();
    return r;
  };

  it('lets the host start from the waiting room, with the code to share and who is ready', async () => {
    mockApi.start.mockResolvedValue(ans(roomState({ room: room({ status: 'countdown', phaseEndsAt: iso(4000) }) })));
    const r = await open(roomState());
    expect(screenText(r)).toContain('BOSH-7K9P');
    expect(screenText(r)).toContain('2 of 2 ready');
    await press(button(r, 'Start the quiz'));
    expect(mockApi.start).toHaveBeenCalledWith(ID);
    expect(screenText(r)).toContain('Get ready');
    expect(screenText(r)).toContain('3');
  });

  it('gives a guest one button: ready, and what happens next', async () => {
    const guest = { ...me, role: 'player' as const };
    const s = roomState({ you: { pid: 'p1', role: 'player', status: 'active', ready: false, team: null, host: false }, players: [guest, { ...ben, role: 'host' }] });
    mockApi.ready.mockResolvedValue(ans({ ...s, now: iso(500), you: { ...s.you!, ready: true }, players: [{ ...guest, ready: true }, { ...ben, role: 'host' }] }));
    const r = await open(s);
    expect(screenText(r)).toContain('1 of 2 ready');
    await press(button(r, 'I am ready'));
    expect(mockApi.ready).toHaveBeenCalledWith(ID, true);
    expect(screenText(r)).toContain('Ready. Waiting for the host');
    expect(screenText(r)).toContain('2 of 2 ready');
  });

  it('gives the host everything they can do in one place', async () => {
    mockApi.host.mockResolvedValue(ans(roomState({ now: iso(500), room: room({ locked: true }) })));
    const r = await open(roomState({ pending: [{ pid: 'p9', name: 'Mbah', avatar: null, country: null }] }));
    await press(byLabel(r, 'Host controls'));
    const text = screenText(r);
    for (const s of ['You run the show', 'Mbah', 'Lock the room', 'Let people in myself', 'Lobby chat', 'New code', 'End the room']) expect(text).toContain(s);
    const lock = r.root.find((n) => n.props.label === 'Lock the room' && typeof n.props.onChange === 'function');
    await act(async () => lock.props.onChange(true));
    expect(mockApi.host).toHaveBeenCalledWith(ID, 'lock', null, undefined);
  });

  it('says the room is open when a quick match found nobody', async () => {
    const r = await open(roomState({ room: room({ quick: true, visibility: 'public' }), players: [me] }));
    expect(screenText(r)).toContain('Your room is open');
    expect(button(r, 'Start on my own')).toBeTruthy();
  });

  it('puts two teams on their own side, and lets a player change', async () => {
    const s = roomState({ room: room({ mode: 'teams' }), you: { pid: 'p1', role: 'host', status: 'active', ready: false, team: 'red', host: true }, players: [{ ...me, team: 'red' }, { ...ben, team: 'blue' }], teams: { red: { score: 0, players: 1 }, blue: { score: 0, players: 1 } } });
    mockApi.team.mockResolvedValue(ans(s));
    const r = await open(s);
    expect(screenText(r)).toContain('You play for Team Red');
    await press(button(r, 'Join Team Blue'));
    expect(mockApi.team).toHaveBeenCalledWith(ID, 'blue');
  });

  it('shows a question, sends one answer, and says it is in without saying if it is right', async () => {
    const q = roomState({ room: room({ status: 'question', phaseEndsAt: iso(20_500) }), question: { ...QUESTION, startedAt: iso(0), endsAt: iso(20_000), answered: 0, eligible: 2, yourChoice: null } });
    mockApi.answer.mockResolvedValue(ans({ ...q, now: iso(1000), question: { ...q.question!, yourChoice: 1, answered: 1 } }));
    const r = await open(q);
    expect(screenText(r)).toContain('Question 1 of 3');
    expect(byLabelOnly(r, '20 seconds left')).toBe(true);
    await press(byLabel(r, 'Answer B: 2'));
    expect(mockApi.answer).toHaveBeenCalledWith(ID, 0, 1);
    const text = screenText(r);
    expect(text).toContain('Your answer is in');
    expect(text).toContain('1 of 2 answered');
    expect(r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && /Correct answer/.test(n.props.accessibilityLabel))).toHaveLength(0);
  });

  const results = (over: Partial<RoomState> = {}, ends = 7000) =>
    roomState({
      room: room({ status: 'results', phaseEndsAt: iso(ends) }),
      question: QUESTION,
      reveal: { index: 0, correct: 1, explanation: 'Divide both sides by 2.', distribution: [0, 2, 0, 0], you: { choice: 1, correct: true, points: 138, speedBonus: 38, streakBonus: 0, streak: 1, responseMs: 5000, rank: 1 } },
      players: [{ ...me, score: 138, rank: 1, prevRank: 2, streak: 1 }, { ...ben, score: 120, rank: 2, prevRank: 1, streak: 1 }],
      ...over,
    });

  it('shows the answer and what it earned, and then the race with who passed whom', async () => {
    mockCalm = false;
    const r = await open(results());
    let text = screenText(r);
    for (const s of ['+138 points', '100 right, 38 speed', '2 of 2', 'Divide both sides by 2.']) expect(text).toContain(s);
    await wait(3300);
    expect(screenText(r)).toContain('The race');
    await wait(2800);
    text = screenText(r);
    expect(text).toContain('You passed Ben');
    expect(text).toContain('Up 1');
    mockApi.react.mockResolvedValue(ans(results()));
    await press(byLabel(r, 'Clap'));
    expect(mockApi.react).toHaveBeenCalledWith(ID, 'clap');
    // "See why" goes back to the explanation.
    await press(byLabel(r, /See why$/));
    expect(screenText(r)).toContain('Divide both sides by 2.');
  });

  it('pulls the rope for teams', async () => {
    const r = await open(
      results({
        room: room({ status: 'results', phaseEndsAt: iso(3900), mode: 'teams' }),
        you: { pid: 'p1', role: 'host', status: 'active', ready: false, team: 'red', host: true },
        players: [{ ...me, team: 'red', score: 138, rank: 1, prevRank: 2 }, { ...ben, team: 'blue', score: 120, rank: 2, prevRank: 1 }],
        teams: { red: { score: 138, players: 1 }, blue: { score: 120, players: 1 } },
      }),
    );
    expect(screenText(r)).toContain('Tug of war');
    await wait(2800);
    expect(screenText(r)).toContain('Your team takes the lead');
    expect(screenText(r)).toContain('Team Red leads by 18');
  });

  it('keeps a wrong pick for later, once, and only in the class the student is in', async () => {
    const wrong = results({ reveal: { index: 0, correct: 1, explanation: 'Divide both sides by 2.', distribution: [1, 1, 0, 0], you: { choice: 0, correct: false, points: 0, speedBonus: 0, streakBonus: 0, streak: 0, responseMs: 5000, rank: 2 } } });
    useAcademicStore.setState({ profile: { path: 'GCE_AL' } as never });
    const other = await open(wrong);
    expect(screenText(other)).toContain('The answer is B. 2');
    expect(Object.keys(useMistakesStore.getState().items)).toHaveLength(0);
    act(() => mounted.splice(0).forEach((x) => x.unmount()));

    useAcademicStore.setState({ profile: { path: 'GCE_OL' } as never });
    const r = await open(wrong);
    expect(screenText(r)).toContain('Not quite');
    expect(screenText(r)).toContain('I saved it to Fix my mistakes for you');
    await wait(2000);
    const saved = Object.values(useMistakesStore.getState().items);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ paperId: 'GCE_OL|battle|ol-math', wrongCount: 1, label: 'Quiz battle', question: { prompt: 'Solve 2x = 4', correct: 1 } });
    expect(resolveMistakes('GCE_OL', useMistakesStore.getState().items)).toHaveLength(1);
  });

  const finished = (over: Partial<RoomState> = {}) =>
    roomState({
      room: room({ status: 'finished' }),
      final: {
        sessionId: 's1',
        winnerTeam: null,
        standings: [
          { ...standing, pid: 'p1', name: 'Ada', avatar: null, you: true, rank: 1, score: 420, correct: 2, wrong: 0, unanswered: 1, accuracy: 67, avgMs: 4200, longestStreak: 2, awards: ['most_improved', 'speed_demon'] },
          { ...standing, pid: 'p2', name: 'Ben', avatar: null, you: false, rank: 2, score: 200, correct: 2, wrong: 1, accuracy: 67, avgMs: 9000, longestStreak: 2 },
          { ...standing, pid: 'p3', name: 'Cy', avatar: null, you: false, rank: 3, score: 100, correct: 1, wrong: 2, accuracy: 33, avgMs: 9000, longestStreak: 1 },
        ],
        rewards: [{ kind: 'game', xp: 31, coins: 40 }],
      },
      ...over,
    });
  const asked = { explanation: 'Because.', points: 0, speedBonus: 0, streakBonus: 0, responseMs: 1000, asked: true };
  const DETAIL = {
    questions: [
      { ...asked, index: 0, prompt: 'One?', options: ['a', 'b'], correct: 0, choice: 0, isCorrect: true, rank: 3 },
      { ...asked, index: 1, prompt: 'Two?', options: ['a', 'b'], correct: 0, choice: null, isCorrect: false, rank: 2 },
      { ...asked, index: 2, prompt: 'Three?', options: ['a', 'b'], correct: 1, choice: 1, isCorrect: true, rank: 1 },
    ],
  };

  it('ends on a podium, adds the rewards once, saves what was missed, and offers another battle', async () => {
    useAcademicStore.setState({ profile: { path: 'GCE_OL' } as never });
    mockApi.game.mockResolvedValue(DETAIL as never);
    mockApi.rewards.mockResolvedValue({ unclaimed: [{ id: '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', kind: 'game', xp: 31, coins: 40, answered: 3, correct: 3, level: 'GCE_OL', sessionId: 's1' }], coins: 40, games: 1, wins: 1, achievements: [] });
    mockApi.ack.mockResolvedValue(1);
    const r = await open(finished());
    await flush();
    for (const s of ['You are the champion', 'You won by 220 points', 'Ben', 'Cy']) expect(screenText(r)).toContain(s);
    expect(mockApi.ack).toHaveBeenCalledTimes(1);
    const saved = Object.values(useMistakesStore.getState().items);
    expect(saved.map((m) => m.question?.prompt)).toEqual(['Two?']);

    await press(button(r, 'See my rewards'));
    for (const s of ['+31 XP', '+40', 'Most improved', 'from 3rd to 1st', 'Speed Demon', '2 of 3', '1 question to look at again', 'Saved in Fix my mistakes']) expect(screenText(r)).toContain(s);

    mockApi.rematch.mockResolvedValue(ans(roomState({ now: iso(60_000) })));
    await press(button(r, 'Play again'));
    await press(byLabel(r, /^Harder/));
    await press(button(r, 'Start the next battle'));
    expect(mockApi.rematch).toHaveBeenCalledWith(ID, 'harder', undefined);
    expect(screenText(r)).toContain('2 of 2 ready');
  });

  it('adds the XP of a game once, however often the room is opened again', async () => {
    mockApi.rewards.mockResolvedValue({ unclaimed: [{ id: '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f', kind: 'game', xp: 31, coins: 40, answered: 3, correct: 3, level: 'GCE_OL', sessionId: 's1' }], coins: 40, games: 1, wins: 1, achievements: [] });
    mockApi.ack.mockResolvedValue(1);
    await open(finished());
    act(() => mounted.splice(0).forEach((x) => x.unmount()));
    await open(finished());
    expect(useUserStore.getState().totalXp).toBe(31);
  });

  it('does not put a mistake back that was fixed after the game', async () => {
    useAcademicStore.setState({ profile: { path: 'GCE_OL' } as never });
    mockApi.game.mockResolvedValue(DETAIL as never);
    await open(finished());
    expect(Object.keys(useMistakesStore.getState().items)).toHaveLength(1);
    useMistakesStore.setState({ items: {} });
    act(() => mounted.splice(0).forEach((x) => x.unmount()));
    await open(finished());
    expect(Object.keys(useMistakesStore.getState().items)).toHaveLength(0);
  });

  it('brings the winners on one at a time, and says no name early', async () => {
    mockCalm = false;
    const r = await open(roomState({ room: room({ status: 'next', phaseEndsAt: iso(900) }), question: { index: 2, total: 3 } }));
    mockApi.state.mockResolvedValue(ans(finished({ now: iso(1000) })));
    await wait(1600);
    expect(screenText(r)).toContain('Here come the winners');
    expect(screenText(r)).not.toContain('champion');
    await wait(900);
    expect(screenText(r)).toContain('Third place: Cy');
    await wait(1600);
    expect(screenText(r)).toContain('Second place: Ben');
    await wait(4200);
    expect(screenText(r)).toContain('You are the champion');
  });

  it('names the winning team', async () => {
    const s = finished({ room: room({ status: 'finished', mode: 'teams' }), teams: { red: { score: 420, players: 1 }, blue: { score: 300, players: 2 } } });
    s.final!.winnerTeam = 'red';
    s.final!.standings.forEach((x, i) => (x.team = i ? 'blue' : 'red'));
    const r = await open(s);
    expect(screenText(r)).toContain('Team Red wins');
    expect(screenText(r)).toContain('Your team won by 120 points');
    expect(screenText(r)).toContain('You brought in 420 points');
  });

  it('puts the lights out when the connection is lost, and back on when it returns', async () => {
    const r = await open(roomState());
    mockApi.state.mockRejectedValue(new QuizRoomError(0, 'offline', 'offline'));
    await wait(12_000);
    expect(screenText(r)).toContain('The lights went out');
    mockApi.state.mockResolvedValue(ans(roomState({ now: iso(20_000) })));
    await press(button(r, 'Try again now'));
    await flush();
    expect(screenText(r)).toContain('You are back');
    expect(screenText(r)).toContain('2 of 2 ready');
  });

  it('closes the curtain when the room ends, and when the student was removed', async () => {
    const r = await open(roomState({ room: room({ status: 'closed', closedReason: 'host_ended' }) }));
    expect(screenText(r)).toContain('The show is over');
    expect(screenText(r)).toContain('The host ended the room.');
    mockApi.state.mockRejectedValue(new QuizRoomError(403, 'removed', 'removed'));
    const gone = render(<RoomScreen />);
    await flush();
    expect(screenText(gone)).toContain('You were removed');
  });

  it('speaks French all the way', async () => {
    useSettingsStore.setState({ language: 'fr' });
    const r = await open(finished());
    expect(screenText(r)).toContain('Tu es champion·ne');
    expect(screenText(r)).toContain('Gagné de 220 points');
    await press(button(r, 'Mes récompenses'));
    expect(screenText(r)).toContain('Plus belle remontée');
  });
});
