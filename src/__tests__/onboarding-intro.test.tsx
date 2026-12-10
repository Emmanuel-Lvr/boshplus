import { readFileSync } from 'fs';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { unstable_settings } from '@/app/(auth)/_layout';
import IntroLabScreen from '@/app/(auth)/intro-lab';
import IntroPathScreen from '@/app/(auth)/intro-path';
import IntroPractiseScreen from '@/app/(auth)/intro-practise';
import IntroStreakScreen from '@/app/(auth)/intro-streak';
import IntroTutorScreen from '@/app/(auth)/intro-tutor';
import WelcomeScreen from '@/app/(auth)/welcome';
import { STRINGS } from '@/i18n/strings';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: mockBack, canGoBack: () => true }),
  Redirect: ({ href }: { href: string }) => `REDIRECT ${href}`,
  useFocusEffect: () => undefined,
}));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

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
const pressWhere = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};
const press = (r: ReactTestRenderer, text: string) => pressWhere(r, (n) => textOf(n).includes(text));
const pressLabel = (r: ReactTestRenderer, label: string) => pressWhere(r, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label));

beforeEach(() => {
  useOnboardingStore.getState().reset();
  useSessionStore.setState({ logInNext: false });
  useSettingsStore.setState({ language: 'en' });
  mockPush.mockClear();
  mockBack.mockClear();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});

describe('the onboarding intro', () => {
  it('starts at the Welcome screen', () => {
    // A student who is not ready is sent to Welcome by the root layout; Welcome also sits below any later onboarding step.
    expect(unstable_settings.anchor).toBe('welcome');
    expect(readFileSync(require.resolve('@/app/_layout'), 'utf8')).toMatch(/<Stack\.Protected guard=\{ready\} redirectTo="\/welcome">/);
  });

  it('walks Welcome → path → Ollie → practice → lab → streak → "Hi, I\'m Ollie"', () => {
    press(render(<WelcomeScreen />), 'GET STARTED');
    press(render(<IntroPathScreen />), 'CONTINUE');
    press(render(<IntroTutorScreen />), 'CONTINUE');
    press(render(<IntroPractiseScreen />), 'CONTINUE');
    press(render(<IntroLabScreen />), 'CONTINUE');
    press(render(<IntroStreakScreen />), 'LET’S START');
    expect(mockPush.mock.calls.map((c) => c[0])).toEqual(['/(auth)/intro-path', '/(auth)/intro-tutor', '/(auth)/intro-practise', '/(auth)/intro-lab', '/(auth)/intro-streak', '/(auth)/journey']);
  });

  it('skips to the last slide, goes back a step, and has no Skip on the last slide', () => {
    const r = render(<IntroPathScreen />);
    press(r, 'Skip');
    expect(mockPush).toHaveBeenCalledWith('/(auth)/intro-streak');
    pressLabel(r, 'Back');
    expect(mockBack).toHaveBeenCalled();
    expect(textOf(r.root)).not.toContain('REDIRECT');
    expect(textOf(render(<IntroStreakScreen />).root)).not.toContain('Skip');
  });

  it('shows which of the six slides the student is on', () => {
    const r = render(<IntroTutorScreen />);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Step 3 of 6').length).toBeGreaterThan(0);
    expect(render(<IntroLabScreen />).root.findAll((n) => n.props.accessibilityLabel === 'Step 5 of 6').length).toBeGreaterThan(0);
  });

  it('lets a student with an account log in from Welcome', () => {
    press(render(<WelcomeScreen />), 'Log in');
    expect(mockPush).toHaveBeenCalledWith('/(auth)/log-in');
  });

  it('switches the intro to French and back', () => {
    const r = render(<WelcomeScreen />);
    pressWhere(r, (n) => textOf(n) === 'FR');
    expect(useSettingsStore.getState().language).toBe('fr');
    expect(textOf(r.root)).toContain('COMMENCER');
    pressWhere(r, (n) => textOf(n) === 'EN');
    expect(useSettingsStore.getState().language).toBe('en');
    expect(textOf(r.root)).toContain('GET STARTED');
  });

  it('sends a student who stopped part-way through the setup on to "Hi, I\'m Ollie", which offers to pick up', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('hnd');
    s.setAt('year');
    expect(textOf(render(<WelcomeScreen />).root)).toBe('REDIRECT /(auth)/journey');
  });

  it('goes straight on to Log In after "Sign in again"', () => {
    useSessionStore.setState({ logInNext: true });
    render(<WelcomeScreen />);
    expect(mockPush).toHaveBeenCalledWith('/(auth)/log-in');
    expect(useSessionStore.getState().logInNext).toBe(false);
  });
});

describe('the try-it moments', () => {
  it('says hello and counts taps on Ollie', () => {
    const r = render(<WelcomeScreen />);
    expect(textOf(r.root)).toContain('Hi! I’m Ollie. Shall we study together?');
    expect(textOf(r.root)).toContain('+10 XP');
    pressLabel(r, 'Tap Ollie');
    expect(textOf(r.root)).toContain('+1 XP');
    expect(textOf(r.root)).toContain('+11 XP');
  });

  it('finishes the glowing stage on the path and unlocks the next one', () => {
    const r = render(<IntroPathScreen />);
    expect(textOf(r.root)).toContain('TAP TO START');
    expect(textOf(r.root)).toContain('2/5 stages done');
    pressLabel(r, 'Try it: start');
    expect(textOf(r.root)).toContain('+10 XP · DONE');
    expect(textOf(r.root)).toContain('3/5 stages done');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Unlocked: The discriminant').length).toBeGreaterThan(0);
  });

  it('swaps in another sample question from the chips, including one in French', () => {
    const r = render(<IntroTutorScreen />);
    expect(textOf(r.root)).toContain('b² − 4ac');
    press(r, 'Biology');
    expect(textOf(r.root)).toContain('osmosis');
    press(r, 'En français');
    expect(textOf(r.root)).toContain('loi d’Ohm');
  });

  it('marks the sample question right or wrong, with the reason', () => {
    const r = render(<IntroPractiseScreen />);
    expect(textOf(r.root)).toContain('12:40');
    press(r, 'Oxygen');
    expect(textOf(r.root)).toContain('INCORRECT');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Marked wrong').length).toBeGreaterThan(0);
    press(r, 'Carbon dioxide');
    expect(textOf(r.root)).toContain('CORRECT ANSWER');
    expect(textOf(r.root)).toContain('+10 XP');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Marked correct').length).toBeGreaterThan(0);
  });

  it('steps through the titration to a reading, and starts again', () => {
    const r = render(<IntroLabScreen />);
    expect(textOf(r.root)).toContain('TAKE A READING');
    press(r, 'Next step');
    press(r, 'Next step');
    expect(textOf(r.root)).toContain('READING 23.40 cm³');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Flask: turned pink').length).toBeGreaterThan(0);
    press(r, 'Start again');
    expect(textOf(r.root)).toContain('TAKE A READING');
  });

  it('completes the sample week when today is tapped', () => {
    const r = render(<IntroStreakScreen />);
    expect(textOf(r.root)).toContain('TAP TODAY');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === '4 DAY STREAK').length).toBeGreaterThan(0);
    pressLabel(r, 'Try it: mark today');
    expect(textOf(r.root)).toContain('TODAY: DONE');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === '5 DAY STREAK').length).toBeGreaterThan(0);
  });
});

describe('the intro text', () => {
  it('is written in English and French, with a seven-letter week in each', () => {
    const keys = Object.keys(STRINGS.en).filter((k) => k.startsWith('intro.')) as (keyof typeof STRINGS.en)[];
    expect(keys.length).toBeGreaterThan(40);
    keys.forEach((k) => expect(STRINGS.fr[k]).toBeTruthy());
    expect(STRINGS.en['intro.streakWeek']).toHaveLength(7);
    expect(STRINGS.fr['intro.streakWeek']).toHaveLength(7);
  });
});
