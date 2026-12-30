import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, AppState, Share } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import StudyRoomLobby from '@/app/study-tools/room';
import RoomJoinScreen from '@/app/study-tools/room-join';
import RoomLiveRoute from '@/app/study-tools/room-live';
import { roomApi, RoomError, type RoomApi, type RoomJson } from '@/rooms/api';
import { roomAlertPlatform, type RoomAlertPlatform } from '@/rooms/alertsPlatform';
import { useRoomStats } from '@/rooms/store';
import { useRemoteRoom, type RoomView } from '@/rooms/useRoom';
import { useLabStore } from '@/studytools/game/store';

const ID = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
let mockAccount: string | null = 'user_me';
/** The fake server: the module's `roomApi`, every call a mock. */
const mockApi = roomApi as unknown as { [K in keyof RoomApi]: jest.MockedFunction<RoomApi[K]> };
/** The phone's notifications, every call a mock. */
const mockAlerts = roomAlertPlatform as unknown as { [K in keyof RoomAlertPlatform]: jest.MockedFunction<RoomAlertPlatform[K]> };
/** What the app was told about being in front or not (a locked phone says 'background'). */
let appStateHandlers: ((state: string) => void)[] = [];
const setAppState = (state: string) => act(() => appStateHandlers.forEach((h) => h(state)));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
// The study-time counter has its own tests (study-time-screen.test.tsx); here it would only add timers.
jest.mock('@/lib/useStudyTimer', () => ({ useStudyTimer: () => undefined }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/hooks/use-keyboard-height', () => ({ useKeyboardHeight: () => 0 }));
jest.mock('@/rooms/useAccount', () => ({ useAccountId: () => mockAccount }));
jest.mock('@/rooms/alertsPlatform', () => ({
  roomAlertPlatform: { permission: jest.fn(), request: jest.fn(), replace: jest.fn(), cancel: jest.fn() },
}));
jest.mock('@/rooms/api', () => {
  const actual = jest.requireActual('@/rooms/api') as typeof import('@/rooms/api');
  const fn = () => jest.fn();
  return { ...actual, roomApi: { create: fn(), join: fn(), state: fn(), start: fn(), stop: fn(), cheer: fn(), leave: fn(), mine: fn() } };
});

/** A room as the server would answer, with the server's clock at `nowMs`. */
const answer = (over: Partial<RoomJson> = {}, offsetMs = 0): { room: RoomJson; offsetMs: number } => ({
  offsetMs,
  room: {
    id: ID,
    code: 'K7M3QP',
    subject: 'general',
    focusSec: 1500,
    breakSec: 300,
    rounds: 4,
    startedAt: null,
    owner: true,
    members: [
      { name: 'Ada', level: 3, here: true, you: true, owner: true, cheer: null, cheerAt: null },
      { name: 'Ben', level: 2, here: true, you: false, owner: false, cheer: null, cheerAt: null },
    ],
    ...over,
  },
});

// Some tests move the clock by half an hour a few seconds at a time: give them room when the machine is busy.
jest.setTimeout(60_000);

const mounted: ReactTestRenderer[] = [];
const render = (element: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(element);
  });
  mounted.push(r);
  return r;
};
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const pressLabel = async (r: ReactTestRenderer, label: string) => {
  const node = r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  if (!node) throw new Error(`nothing labelled "${label}"`);
  await act(async () => {
    node.props.onPress();
  });
};
const pressWords = async (r: ReactTestRenderer, words: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(words)).slice(-1)[0];
  if (!node) throw new Error(`nothing says "${words}"`);
  await act(async () => {
    node.props.onPress();
  });
};
const settle = async (ms = 0) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
    // Let the answers of the fake server (a few promise hops each) land.
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
};

/** Time passing the way it does on a phone: a few seconds at a time, with the server answering in between. */
const passTime = async (ms: number, step = 10_000) => {
  for (let left = ms; left > 0; left -= step) await settle(Math.min(step, left));
};

let iconWarnings: string[] = [];
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-10-12T09:00:00Z') });
  iconWarnings = [];
  jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes('[Icon] Unknown')) iconWarnings.push(String(args[0]));
  });
  mockParams = {};
  mockAccount = 'user_me';
  Object.values(mockApi).forEach((f) => f.mockReset());
  Object.values(mockAlerts).forEach((f) => f.mockReset());
  mockAlerts.permission.mockResolvedValue('granted');
  mockAlerts.request.mockResolvedValue('granted');
  mockAlerts.replace.mockResolvedValue(undefined);
  mockAlerts.cancel.mockResolvedValue(undefined);
  appStateHandlers = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, handler: (s: string) => void) => {
    appStateHandlers.push(handler);
    return { remove: () => void (appStateHandlers = appStateHandlers.filter((h) => h !== handler)) };
  }) as never);
  mockApi.state.mockResolvedValue(answer());
  mockApi.mine.mockResolvedValue(null);
  mockApi.leave.mockResolvedValue(undefined);
  useRoomStats.getState().reset();
  useLabStore.getState().reset();
});
afterEach(() => {
  expect(iconWarnings).toEqual([]);
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  [mockPush, mockReplace].forEach((m) => m.mockClear());
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the lobby', () => {
  it('offers a room with friends, studying alone and joining with a code, and says what a room is', async () => {
    const r = render(<StudyRoomLobby />);
    await settle();
    const text = screenText(r);
    for (const t of ['Open the room', 'Study alone', 'I have a code', 'Up to 8 students', 'no chat']) expect(text).toContain(t);
    expect(text).toContain('4 rounds · 1 h 55 min');
  });

  it('makes a room with the chosen lengths and goes into it', async () => {
    mockApi.create.mockResolvedValue(answer());
    const r = render(<StudyRoomLobby />);
    await settle();
    await pressLabel(r, 'Focus for 45 minutes');
    await pressLabel(r, 'Break of 10 minutes');
    await pressLabel(r, '3 rounds');
    expect(screenText(r)).toContain('45:00');
    await pressWords(r, 'Open the room');
    await settle();
    expect(mockApi.create).toHaveBeenCalledWith({ subject: 'general', focusMin: 45, breakMin: 10, rounds: 3 });
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/room-live', params: { id: ID } });
  });

  it('studies alone without an account and without the server', async () => {
    mockAccount = null;
    const r = render(<StudyRoomLobby />);
    await settle();
    expect(screenText(r)).toContain('Sign in to your BoshPlus account to study with friends');
    const friends = r.root.findAll((n) => n.props.accessibilityState?.disabled === true && textOf(n).includes('Open the room'));
    expect(friends.length).toBeGreaterThan(0);
    await pressWords(r, 'Study alone');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/room-live', params: { solo: '1', f: '25', b: '5', r: '4', s: 'general' } });
    expect(mockApi.mine).not.toHaveBeenCalled();
  });

  it('joins with a typed code, and says what went wrong in plain words', async () => {
    mockApi.join.mockRejectedValueOnce(new RoomError(404, 'not_found', 'That room is not there any more. Check the code, or start a new one.'));
    const r = render(<RoomJoinScreen />);
    await settle();
    const input = r.root.findAll((n) => n.props.accessibilityLabel === 'Room code' && typeof n.props.onChangeText === 'function')[0];
    act(() => input.props.onChangeText('k7m 3qp'));
    await pressWords(r, 'Go in');
    await settle();
    expect(mockApi.join).toHaveBeenCalledWith('K7M3QP');
    expect(screenText(r)).toContain('No open room has this code');
    expect(mockPush).not.toHaveBeenCalled();
    act(() => input.props.onChangeText('K7M3QP'));

    mockApi.join.mockResolvedValueOnce(answer());
    await pressWords(r, 'Go in');
    await settle();
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/room-live', params: { id: ID } });
  });

  it('takes a student back to the room they are already in', async () => {
    mockApi.mine.mockResolvedValue(ID);
    const r = render(<StudyRoomLobby />);
    await settle();
    expect(screenText(r)).toContain('You are in a room');
    await pressLabel(r, 'Go back to your room');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/room-live', params: { id: ID } });
  });
});

describe('a room kept on the server', () => {
  const open = async () => {
    mockParams = { id: ID };
    const r = render(<RoomLiveRoute />);
    await settle();
    return r;
  };

  it('shows the timer waiting, the code, and who is at the desks', async () => {
    const r = await open();
    const text = screenText(r);
    expect(text).toContain('Start the timer');
    expect(text).toContain('25:00');
    expect(text).toContain('K7M3QP');
    expect(text).toContain('You');
    expect(text).toContain('Ben');
    const labels = r.root.findAll((n) => typeof n.props.label === 'string').map((n) => n.props.label);
    expect(labels).toContain('Ada, you, here, level 3, made the room');
    expect(labels).toContain('Ben, here, level 2');
  });

  it('lets the owner start it, and counts down from the server\'s clock', async () => {
    const started = new Date('2026-10-12T09:00:00Z');
    const running = answer({ startedAt: started.toISOString() });
    mockApi.start.mockImplementation(async () => {
      // From now on the server says the timer is running.
      mockApi.state.mockResolvedValue(running);
      return running;
    });
    const r = await open();
    await pressWords(r, 'Start the timer');
    await settle();
    expect(mockApi.start).toHaveBeenCalledWith(ID);
    expect(screenText(r)).toContain('Focus');
    await passTime(61_000);
    expect(screenText(r)).toMatch(/23:[45]\d/);
  });

  it('follows the server clock even when this phone\'s clock is wrong', async () => {
    // The server says it is 10 minutes after the phone: a room started "now" on the server is already 10 minutes in.
    const startedAt = new Date(Date.now() + 0).toISOString();
    mockApi.state.mockResolvedValue(answer({ startedAt }, 600_000));
    const r = await open();
    expect(screenText(r)).toContain('15:00');
  });

  it('shows who is not the owner a waiting message instead of a Start button', async () => {
    mockApi.state.mockResolvedValue(answer({ owner: false, members: [{ name: 'Ben', level: 2, here: true, you: false, owner: true, cheer: null, cheerAt: null }, { name: 'Ada', level: 3, here: true, you: true, owner: false, cheer: null, cheerAt: null }] }));
    const r = await open();
    expect(screenText(r)).toContain('Ben will start the timer');
    expect(screenText(r)).not.toContain('Start the timer');
  });

  it('shows a cheer from someone else once, and sends your own', async () => {
    mockApi.state.mockResolvedValue(
      answer({ startedAt: '2026-10-12T08:55:00.000Z', members: [{ name: 'Ada', level: 3, here: true, you: true, owner: true, cheer: null, cheerAt: null }, { name: 'Ben', level: 2, here: true, you: false, owner: false, cheer: 'fire', cheerAt: '2026-10-12T08:59:58.000Z' }] }),
    );
    mockApi.cheer.mockResolvedValue(answer({ startedAt: '2026-10-12T08:55:00.000Z' }));
    const r = await open();
    expect(screenText(r)).toContain('Ben: On fire');
    await settle(4000);
    expect(screenText(r)).not.toContain('Ben: On fire');
    await settle(7000);
    expect(screenText(r)).not.toContain('Ben: On fire');
    await pressLabel(r, 'Cheer: Well done');
    expect(mockApi.cheer).toHaveBeenCalledWith(ID, 'clap');
  });

  it('sends a cheer to one friend after a tap on their desk, and rests for three seconds', async () => {
    const seat = '7a8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a22';
    const running = answer({ startedAt: '2026-10-12T08:55:00.000Z', members: [{ name: 'Ada', level: 3, here: true, you: true, owner: true, cheer: null, cheerAt: null, seat: ID }, { name: 'Ben', level: 2, here: true, you: false, owner: false, cheer: null, cheerAt: null, seat, avatar: 'coder' }] });
    mockApi.state.mockResolvedValue(running);
    mockApi.cheer.mockResolvedValue(running);
    const r = await open();
    expect(screenText(r)).toContain('Tap a desk to choose one friend');
    await pressLabel(r, 'Ben, focusing, level 2');
    expect(screenText(r)).toContain('Cheer for Ben');
    await pressLabel(r, 'Cheer: Star');
    expect(mockApi.cheer).toHaveBeenLastCalledWith(ID, 'star', seat);
    const star = () => r.root.findAll((n) => n.props.accessibilityLabel === 'Cheer: Star' && 'disabled' in n.props)[0];
    expect(star().props.disabled).toBe(true);
    await settle(3100);
    expect(star().props.disabled).toBe(false);
    // The next one is for everybody again.
    await pressLabel(r, 'Cheer: Star');
    expect(mockApi.cheer).toHaveBeenLastCalledWith(ID, 'star');
  });

  it('says nothing when one friend cheers another', async () => {
    const members = (cheerSeat: string | null) => [{ name: 'Ada', level: 3, here: true, you: true, owner: true, cheer: null, cheerAt: null, seat: 'a' }, { name: 'Ben', level: 2, here: true, you: false, owner: false, cheer: 'fire' as const, cheerAt: '2026-10-12T08:59:58.000Z', seat: 'b', cheerSeat }, { name: 'Cho', level: 2, here: true, you: false, owner: false, cheer: null, cheerAt: null, seat: 'c' }];
    mockApi.state.mockResolvedValue(answer({ startedAt: '2026-10-12T08:55:00.000Z', members: members('c') }));
    const r = await open();
    expect(screenText(r)).not.toContain('Ben: On fire');
    mockApi.state.mockResolvedValue(answer({ startedAt: '2026-10-12T08:55:00.000Z', members: members('a').map((m) => (m.name === 'Ben' ? { ...m, cheerAt: '2026-10-12T09:00:03.000Z' } : m)) }));
    await settle(6500);
    expect(screenText(r)).toContain('Ben: On fire');
  });

  it('says who came, who went away and who left', async () => {
    const [ada, ben] = answer().room.members;
    const cho = { ...ben, name: 'Cho' };
    const r = await open();
    mockApi.state.mockResolvedValue(answer({ members: [ada, ben, cho] }));
    await settle(6100);
    expect(screenText(r)).toContain('Cho is here');
    mockApi.state.mockResolvedValue(answer({ members: [ada, { ...ben, here: false }, cho] }));
    await settle(6100);
    expect(screenText(r)).toContain('Ben is away for now');
    expect(screenText(r)).toContain('Ben · away');
    mockApi.state.mockResolvedValue(answer({ members: [ada, cho] }));
    await settle(6100);
    expect(screenText(r)).toContain('Ben left the room');
    await settle(5000);
    expect(screenText(r)).not.toContain('Ben');
  });

  it('keeps counting and says there is no signal when the connection drops, then carries on', async () => {
    const r = await open();
    mockApi.state.mockRejectedValue(new RoomError(0, 'offline', 'No connection'));
    await settle(6500);
    expect(screenText(r)).toContain('No signal');
    expect(screenText(r)).toContain('Ben');
    mockApi.state.mockResolvedValue(answer());
    await settle(6500);
    expect(screenText(r)).not.toContain('No signal');
    expect(screenText(r)).toContain('You are back');
  });

  it('says the room has ended when the server no longer has the student in it', async () => {
    const r = await open();
    mockApi.state.mockRejectedValue(new RoomError(404, 'not_member', 'You are not in that room any more.'));
    await settle(6500);
    expect(screenText(r)).toContain('This room has ended');
  });

  it('leaves the room after asking', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = await open();
    await pressLabel(r, 'Leave the room');
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      await buttons.find((b) => b.text === 'Leave')?.onPress?.();
    });
    expect(mockApi.leave).toHaveBeenCalledWith(ID);
  });
});

describe('focus blocks that count', () => {
  /** Reads a room's view from the hook, so the test can see the timer and the toast. */
  function Probe({ onView }: { onView: (v: RoomView) => void }) {
    onView(useRemoteRoom(ID, mockApi as RoomApi));
    return null;
  }
  const watch = async (startedAgoSec: number) => {
    let view!: RoomView;
    const startedAt = new Date(Date.now() - startedAgoSec * 1000).toISOString();
    mockApi.state.mockImplementation(async () => answer({ startedAt }));
    render(<Probe onView={(v) => (view = v)} />);
    await settle();
    return () => view;
  };

  it('counts a block the student was there for from the start, once, and pays the Lab', async () => {
    const view = await watch(5);
    expect(view().timer.phase).toBe('focus');
    await passTime(1_500_000);
    expect(view().timer.phase).toBe('break');
    expect(useRoomStats.getState().blocks).toBe(1);
    expect(useRoomStats.getState().minutesByDay[Object.keys(useRoomStats.getState().minutesByDay)[0]]).toBe(25);
    expect(useLabStore.getState().totals.focus).toBe(1);
    expect(view().finishedBlock).toMatchObject({ block: 0, xp: 5 });
    // The toast goes away on its own, and the same block never pays twice.
    await passTime(8000);
    expect(view().finishedBlock).toBeNull();
    expect(useRoomStats.getState().blocks).toBe(1);
  });

  it('does not count a block the student joined late (more than a fifth of the way in)', async () => {
    const view = await watch(900);
    expect(view().timer.phase).toBe('focus');
    await passTime(700_000);
    expect(view().timer.phase).toBe('break');
    expect(useRoomStats.getState().blocks).toBe(0);
    expect(useLabStore.getState().totals.focus ?? 0).toBe(0);
  });

  it('still counts a block when the phone was locked during it (the student was there for its start)', async () => {
    const view = await watch(5);
    await passTime(60_000);
    setAppState('background');
    // The phone is locked for the rest of the block, then the screen comes back after the break has begun.
    await act(async () => {
      jest.setSystemTime(Date.now() + 1_450_000);
    });
    setAppState('active');
    await passTime(10_000);
    expect(view().timer.phase).toBe('break');
    expect(useRoomStats.getState().blocks).toBe(1);
    expect(useLabStore.getState().totals.focus).toBe(1);
  });

  it('counts a block when the signal dropped but the screen stayed on', async () => {
    const view = await watch(5);
    mockApi.state.mockRejectedValue(new RoomError(0, 'offline', 'No connection'));
    await passTime(1_500_000);
    expect(view().timer.phase).toBe('break');
    expect(view().reconnecting).toBe(true);
    expect(useRoomStats.getState().blocks).toBe(1);
  });

  it('does not count a block of an earlier run when the timer was started again', async () => {
    let startedAt = new Date(Date.now() - 5000).toISOString();
    mockApi.state.mockImplementation(async () => answer({ startedAt }));
    let view!: RoomView;
    render(<Probe onView={(v) => (view = v)} />);
    await settle();
    await passTime(100_000);
    // The owner stops and starts the timer again: a fresh run, 20 minutes "ahead" of where this phone's first block was.
    startedAt = new Date(Date.now() - 1_400_000).toISOString();
    await passTime(10_000);
    expect(view.timer.phase).toBe('focus');
    // That run's first block was already well under way when this phone first saw it: not counted.
    await passTime(200_000);
    expect(useRoomStats.getState().blocks).toBe(0);
  });
});

describe('alerts with the screen off', () => {
  const open = async () => {
    mockParams = { id: ID };
    const r = render(<RoomLiveRoute />);
    await settle();
    return r;
  };

  it('schedules every coming change of phase when the timer is running', async () => {
    mockApi.state.mockResolvedValue(answer({ startedAt: new Date(Date.now() - 10_000).toISOString() }));
    await open();
    expect(mockAlerts.replace).toHaveBeenCalledTimes(1);
    const planned = mockAlerts.replace.mock.calls[0][0];
    expect(planned.map((a) => a.title)).toEqual(['Break time', 'Back to focus', 'Break time', 'Back to focus', 'Break time', 'Back to focus', 'Session finished']);
    // The first goes in about 24 min 50 s, in the phone's clock.
    expect(planned[0].at.getTime() - Date.now()).toBeGreaterThan(1_480_000);
    expect(planned[0].at.getTime() - Date.now()).toBeLessThan(1_495_000);
  });

  it('uses the phone\'s clock for the time of the alert even when the server\'s is ahead', async () => {
    // The server's clock is 10 minutes ahead of the phone; the room was started 10 s ago on the server's clock.
    mockApi.state.mockResolvedValue(answer({ startedAt: new Date(Date.now() + 600_000 - 10_000).toISOString() }, 600_000));
    await open();
    const planned = mockAlerts.replace.mock.calls[0][0];
    expect(planned[0].at.getTime() - Date.now()).toBeGreaterThan(1_480_000);
    expect(planned[0].at.getTime() - Date.now()).toBeLessThan(1_495_000);
  });

  it('schedules nothing while the timer waits, and does not ask on its own', async () => {
    await open();
    expect(mockAlerts.replace).not.toHaveBeenCalled();
    expect(mockAlerts.request).not.toHaveBeenCalled();
  });

  it('asks the phone for permission when the owner starts the timer, then schedules', async () => {
    mockAlerts.permission.mockResolvedValue('undetermined');
    mockAlerts.request.mockImplementation(async () => {
      mockAlerts.permission.mockResolvedValue('granted');
      return 'granted';
    });
    const running = answer({ startedAt: new Date().toISOString() });
    mockApi.start.mockImplementation(async () => {
      mockApi.state.mockResolvedValue(running);
      return running;
    });
    const r = await open();
    expect(screenText(r)).toContain('Tell me when it is break time');
    await pressWords(r, 'Start the timer');
    await settle();
    expect(mockAlerts.request).toHaveBeenCalledTimes(1);
    expect(mockAlerts.replace).toHaveBeenCalled();
    expect(screenText(r)).not.toContain('Tell me when it is break time');
  });

  it('says so when the student has turned alerts off in the phone, and schedules nothing', async () => {
    mockAlerts.permission.mockResolvedValue('denied');
    mockApi.state.mockResolvedValue(answer({ startedAt: new Date().toISOString() }));
    const r = await open();
    expect(screenText(r)).toContain('Alerts are off for BoshPlus in your phone settings');
    expect(mockAlerts.replace).not.toHaveBeenCalled();
  });

  it('removes the alerts when the owner stops the timer, and when the student leaves', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockApi.state.mockResolvedValue(answer({ startedAt: new Date().toISOString() }));
    const r = await open();
    expect(mockAlerts.replace).toHaveBeenCalled();
    // The server now says the timer is stopped.
    mockApi.state.mockResolvedValue(answer({ startedAt: null }));
    await passTime(7000);
    expect(mockAlerts.cancel).toHaveBeenCalled();
    mockAlerts.cancel.mockClear();
    await pressLabel(r, 'Leave the room');
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      await buttons.find((b) => b.text === 'Leave')?.onPress?.();
    });
    expect(mockAlerts.cancel).toHaveBeenCalled();
  });

  it('removes the alerts of a room that has ended', async () => {
    mockApi.state.mockResolvedValue(answer({ startedAt: new Date().toISOString() }));
    await open();
    mockAlerts.cancel.mockClear();
    mockApi.state.mockRejectedValue(new RoomError(404, 'not_member', 'gone'));
    await passTime(7000);
    expect(mockAlerts.cancel).toHaveBeenCalled();
  });
});

describe('inviting a friend', () => {
  it('shares the code and a link that opens the lobby with it filled in', async () => {
    const shared = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    mockParams = { id: ID };
    const r = render(<RoomLiveRoute />);
    await settle();
    await pressLabel(r, 'Share the room code');
    expect(shared).toHaveBeenCalledWith({ message: expect.stringContaining('boshplus://study-tools/room?code=K7M3QP') });
    expect(shared.mock.calls[0][0]).toMatchObject({ message: expect.stringContaining('code K7M3QP') });
  });

  it('opens the lobby from a link with the code ready, and joins on one press', async () => {
    mockParams = { code: 'k7m3qp' };
    mockApi.join.mockResolvedValue(answer());
    const r = render(<StudyRoomLobby />);
    await settle();
    expect(screenText(r)).toContain('You are invited to a study room');
    for (const l of 'K7M3QP') expect(screenText(r)).toContain(l);
    await pressWords(r, 'Go in');
    await settle();
    expect(mockApi.join).toHaveBeenCalledWith('K7M3QP');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/room-live', params: { id: ID } });
  });

  it('ignores a link whose code is not a code', async () => {
    mockParams = { code: 'hello' };
    const r = render(<StudyRoomLobby />);
    await settle();
    expect(screenText(r)).not.toContain('You are invited');
  });
});

describe('a room whose owner is away', () => {
  it('says so while the timer waits, instead of just "waiting"', async () => {
    mockApi.state.mockResolvedValue(
      answer({ owner: false, members: [{ name: 'Ben', level: 2, here: false, you: false, owner: true, cheer: null, cheerAt: null }, { name: 'Ada', level: 3, here: true, you: true, owner: false, cheer: null, cheerAt: null }] }),
    );
    mockParams = { id: ID };
    const r = render(<RoomLiveRoute />);
    await settle();
    expect(screenText(r)).toContain('Ben is away from the room. The timer starts when they are back.');
  });
});

describe('studying alone', () => {
  it('runs the same timer on the phone, with nobody else and no server', async () => {
    mockParams = { solo: '1', f: '15', b: '5', r: '2', s: 'general' };
    const r = render(<RoomLiveRoute />);
    await settle();
    let text = screenText(r);
    expect(text).toContain('Studying alone');
    expect(text).toContain('15:00');
    expect(text).not.toContain('Room code');
    expect(text).not.toContain('Cheer for');
    await pressWords(r, 'Start the timer');
    await settle(5000);
    expect(screenText(r)).toMatch(/14:5\d/);
    expect(mockApi.state).not.toHaveBeenCalled();
    // Out of range lengths in the link fall back to the defaults.
    act(() => r.unmount());
    mounted.pop();
    mockParams = { solo: '1', f: '7', b: '99', r: '40' };
    text = screenText(render(<RoomLiveRoute />));
    expect(text).toContain('25:00');
    expect(text).toContain('6 rounds');
  });

  it('counts a block it was running for, with the app in front', async () => {
    mockParams = { solo: '1', f: '15', b: '5', r: '1', s: 'general' };
    const r = render(<RoomLiveRoute />);
    await settle();
    await pressWords(r, 'Start the timer');
    await passTime(15 * 60_000 + 6000);
    expect(screenText(r)).toContain('The round is done');
    expect(screenText(r)).toContain('15 minutes of focus');
    expect(useRoomStats.getState().blocks).toBe(1);
    expect(useLabStore.getState().totals.focus).toBe(1);
  });
});
