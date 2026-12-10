import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import JourneyIntroScreen from '@/app/(auth)/journey';
import SignUpScreen from '@/app/(auth)/sign-up';
import AvatarScreen from '@/app/(auth)/avatar';
import SubjectsScreen from '@/app/(auth)/subjects';
import { finishSignUp } from '@/auth/finish';
import { ACCOUNT_ROUTE, AVATAR_ROUTE, JOURNEY_ROUTE, journeyPercent, journeySteps, resumeRoutes, type JourneyAnswers } from '@/data/onboarding';
import { useAcademicStore } from '@/store/academic';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
    // Screens are always focused here: the effect runs like a mount effect.
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    Redirect: ({ href }: { href: string }) => `REDIRECT ${href}`,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/auth/config', () => ({ accountsEnabled: false }));
// The form's account logic has its own tests (auth-controllers.test.tsx); only the screen's frame is checked here.
jest.mock('@/auth/useSignUpController', () => ({
  useSignUpController: () => ({ step: 'form', signedInEmail: null, busy: false, error: null, codeEmail: '', submit: jest.fn(), verify: jest.fn(), resend: jest.fn(), backToForm: jest.fn() }),
}));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = (element: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(element);
  });
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, text: string) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text))[0];
  if (!found) throw new Error(`no pressable with text "${text}"`);
  act(() => found.props.onPress());
};

const HND: JourneyAnswers = { family: 'hnd', level: null, status: null };

beforeEach(() => {
  useOnboardingStore.getState().reset();
  useSessionStore.setState({ logInNext: false });
  mockPush.mockClear();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});

describe('where a student who left part-way through picks up', () => {
  it('reopens the screen they were on, with the earlier steps behind it', () => {
    expect(resumeRoutes(HND, 'specialty')).toEqual([JOURNEY_ROUTE.path, JOURNEY_ROUTE.year, JOURNEY_ROUTE.specialty]);
    expect(resumeRoutes({ family: 'gce', level: 'a', status: 'preparing' }, 'target')).toEqual([JOURNEY_ROUTE.path, JOURNEY_ROUTE.level, JOURNEY_ROUTE.status, JOURNEY_ROUTE.target]);
  });

  it('brings them back to account creation when that is where they stopped', () => {
    expect(resumeRoutes(HND, 'avatar')).toEqual([...journeySteps(HND).map((s) => JOURNEY_ROUTE[s]), AVATAR_ROUTE]);
    expect(resumeRoutes(HND, 'account')).toEqual([...journeySteps(HND).map((s) => JOURNEY_ROUTE[s]), AVATAR_ROUTE, ACCOUNT_ROUTE]);
  });

  it('has nothing to resume before the first answer, and starts a changed branch from its first step', () => {
    expect(resumeRoutes({ family: null, level: null, status: null }, 'path')).toEqual([]);
    expect(resumeRoutes(HND, null)).toEqual([]);
    // They were on the A Level status step, then went back and chose O Level: there is no status step any more.
    expect(resumeRoutes({ family: 'gce', level: 'o', status: null }, 'status')).toEqual([JOURNEY_ROUTE.path]);
  });
});

describe('the onboarding draft on the phone', () => {
  it('is saved with the app storage, including the screen the student was on', async () => {
    const s = useOnboardingStore.getState();
    s.setFamily('hnd');
    s.setYear('hnd-2');
    s.earn('path');
    s.setAt('specialty');
    const saved = JSON.parse((await AsyncStorage.getItem('boshplus-onboarding')) ?? '{}');
    expect(saved.state).toMatchObject({ family: 'hnd', year: 'hnd-2', at: 'specialty', earnedSteps: ['path'] });
  });

  it('comes back after the app restarts', async () => {
    // A fresh start of the app: nothing in memory, the draft only on the phone.
    useOnboardingStore.setState({ family: null, level: null, status: null, at: null });
    await AsyncStorage.setItem('boshplus-onboarding', JSON.stringify({ version: 2, state: { family: 'gce', level: 'a', status: 'retaking', subjects: [], earnedSteps: ['path', 'level'], granted: false, at: 'status' } }));
    await useOnboardingStore.persist.rehydrate();
    expect(useOnboardingStore.getState()).toMatchObject({ family: 'gce', level: 'a', status: 'retaking', at: 'status' });
  });

  it('is cleared once sign-up turns it into the profile, keeping the setup XP bookkeeping', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('gce');
    s.setLevel('o');
    s.earn('path');
    s.setAvatar('pilot');
    s.setAt('account');
    finishSignUp({ name: 'Ada Lovelace', email: 'ada@example.com' });
    expect(useAcademicStore.getState().profile?.path).toBe('GCE_OL');
    expect(useUserStore.getState().avatar).toBe('pilot');
    expect(useOnboardingStore.getState()).toMatchObject({ family: null, level: null, avatar: null, at: null, granted: true, earnedSteps: ['path'] });
  });

  it('is cleared when the student signs out (the phone forgets them)', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('bts');
    s.setAt('year');
    wipeLocalAccountData();
    expect(useOnboardingStore.getState()).toMatchObject({ family: null, at: null, earnedSteps: [] });
  });
});

describe('the intro screen', () => {
  it('starts fresh when there is nothing to come back to', () => {
    const r = render(<JourneyIntroScreen />);
    expect(textOf(r.root)).toContain("Let’s build it");
    expect(textOf(r.root)).not.toContain('Pick up where you left off');
  });

  it('offers to pick up where the student left off, reopening each step in order', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('hnd');
    s.setYear('hnd-1');
    s.setAt('specialty');
    const r = render(<JourneyIntroScreen />);
    press(r, 'Pick up where you left off');
    expect(mockPush.mock.calls.map((c) => c[0])).toEqual([JOURNEY_ROUTE.path, JOURNEY_ROUTE.year, JOURNEY_ROUTE.specialty]);
    expect(useOnboardingStore.getState().family).toBe('hnd');
  });

  it('can start over, clearing the answers', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('hnd');
    s.setAt('year');
    const r = render(<JourneyIntroScreen />);
    press(r, 'Start over');
    expect(useOnboardingStore.getState()).toMatchObject({ family: null, at: null });
    expect(mockPush).toHaveBeenCalledWith(JOURNEY_ROUTE.path);
  });

  it('goes straight on to Log In after "Sign in again"', () => {
    useSessionStore.setState({ logInNext: true });
    render(<JourneyIntroScreen />);
    expect(mockPush).toHaveBeenCalledWith('/(auth)/log-in');
    expect(useSessionStore.getState().logInNext).toBe(false);
  });
});

describe('one header for the whole journey', () => {
  it('gives the subjects step the same header as the others, and records it as the step to resume at', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('gce');
    s.setLevel('o');
    s.earn('path');
    s.earn('level');
    const r = render(<SubjectsScreen />);
    const text = textOf(r.root);
    expect(r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && /^Setup \d+% done$/.test(n.props.accessibilityLabel))).not.toHaveLength(0);
    expect(text).toContain('XP');
    expect(text).not.toMatch(/Step \d+ of \d+/);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Go back' && typeof n.props.onPress === 'function')).toHaveLength(1);
    expect(useOnboardingStore.getState().at).toBe('subjects');
  });

  it('lets Skip on the subjects step go on to account creation, keeping what was picked', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('gce');
    s.setLevel('o');
    const r = render(<SubjectsScreen />);
    const skip = r.root.findAll((n) => n.props.accessibilityLabel === 'Skip the rest of personalisation')[0];
    act(() => skip.props.onPress());
    expect(mockPush).toHaveBeenCalledWith(AVATAR_ROUTE);
  });

  it('asks for a picture after the subjects and before the account, remembering the choice', () => {
    useOnboardingStore.getState().setFamily('hnd');
    const r = render(<AvatarScreen />);
    expect(useOnboardingStore.getState().at).toBe('avatar');
    press(r, 'Scientist');
    expect(useOnboardingStore.getState().avatar).toBe('scientist');
    press(r, 'Continue');
    expect(mockPush).toHaveBeenCalledWith(ACCOUNT_ROUTE);
  });

  it('keeps Ollie when the student moves on without choosing', () => {
    useOnboardingStore.getState().setFamily('hnd');
    const r = render(<AvatarScreen />);
    press(r, 'Continue');
    expect(useOnboardingStore.getState().avatar).toBe('ollie');
  });

  it('puts the avatar screen between the last step and the full bar', () => {
    expect(journeyPercent('avatar', HND)).toBeGreaterThan(journeyPercent('subjects', HND));
    expect(journeyPercent('avatar', HND)).toBeLessThan(100);
  });

  it('shows sign-up as the last step of the same flow, without the separate "Create Account" bar', () => {
    useOnboardingStore.getState().setFamily('hnd');
    const r = render(<SignUpScreen />);
    const text = textOf(r.root);
    expect(text).toContain('LAST STEP');
    expect(text).not.toContain('Create Account');
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'header' && n.props.accessibilityLabel === 'Join the Quest.')).not.toHaveLength(0);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Skip the rest of personalisation')).toHaveLength(0);
    expect(useOnboardingStore.getState().at).toBe('account');
  });

  it('fills the bar on the account step, and only there', () => {
    expect(journeyPercent('account', HND)).toBe(100);
    expect(journeyPercent('subjects', HND)).toBeLessThan(100);
  });
});
