import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LogInScreen from '@/app/(auth)/log-in';
import SignUpScreen from '@/app/(auth)/sign-up';
import YouAreInScreen from '@/app/you-are-in';
import { EMAIL_TAKEN_ERROR, NETWORK_ERROR, TOO_MANY_ERROR } from '@/auth/errors';
import { finishSignUp } from '@/auth/finish';
import type { LogInController } from '@/auth/useLogInController';
import type { SignUpController } from '@/auth/useSignUpController';
import { AuthProblem } from '@/components/auth/AuthMoments';
import { PlayerCard } from '@/components/auth/PlayerCard';
import { lockLevel } from '@/components/auth/PasswordStrength';
import { dayKey } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useOnboardingStore } from '@/store/onboarding';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useLocalSearchParams: () => mockParams,
    Redirect: ({ href }: { href: string }) => `REDIRECT ${href}`,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/auth/config', () => ({ accountsEnabled: true }));
jest.mock('@/auth/useSocialSignIn', () => ({ useSocialSignIn: () => ({ available: false, busy: null, error: null, start: jest.fn() }) }));

// The controllers have their own tests (auth-controllers.test.tsx); here each screen is shown in the state it is given.
let mockSignUp: Partial<SignUpController> = {};
let mockLogIn: Partial<LogInController> = {};
jest.mock('@/auth/useSignUpController', () => ({
  useSignUpController: () => ({ step: 'form', signedInEmail: null, signedInName: null, signedInVia: null, busy: false, error: null, codeEmail: '', submit: jest.fn(), verify: jest.fn(), resend: jest.fn(), backToForm: jest.fn(), ...mockSignUp }),
}));
jest.mock('@/auth/useLogInController', () => ({
  useLogInController: () => ({
    step: 'form',
    busy: false,
    error: null,
    email: '',
    restoreFailed: false,
    logIn: jest.fn(),
    verifyCode: jest.fn(),
    resendCode: jest.fn(),
    forgotPassword: jest.fn(),
    sendResetCode: jest.fn(),
    verifyReset: jest.fn(),
    resendReset: jest.fn(),
    saveNewPassword: jest.fn(),
    back: jest.fn(),
    retryRestore: jest.fn(),
    ...mockLogIn,
  }),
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
/** The nearest pressable whose text says this (buttons carry their label as text). */
const pressText = (r: ReactTestRenderer, text: string) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text));
  if (!found.length) throw new Error(`no button "${text}"`);
  act(() => found[found.length - 1].props.onPress());
};
const labelled = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label));

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockReplace.mockClear();
  mockParams = {};
  mockSignUp = {};
  mockLogIn = {};
  wipeLocalAccountData();
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
  jest.useRealTimers();
});

describe('the player card', () => {
  it('waits for a name with a dashed space, and shows the XP waiting on it', () => {
    const r = render(<PlayerCard name="" exam="GCE A/L" avatar={null} xp={40} />);
    expect(textOf(r.root)).toContain('Your name');
    expect(textOf(r.root)).toContain('+40 XP WAITING');
    expect(textOf(r.root)).toContain('GCE A/L · Level 1');
  });

  it('shows the first name, and SAVED instead of the XP once the account is made', () => {
    const r = render(<PlayerCard name="Amara Ndip" exam="GCE A/L" avatar={null} xp={40} saved />);
    expect(textOf(r.root)).toContain('Amara');
    expect(textOf(r.root)).not.toContain('Ndip');
    expect(textOf(r.root)).toContain('SAVED');
    expect(textOf(r.root)).not.toContain('XP WAITING');
  });
});

describe('the lock meter', () => {
  it('locks only from 8 characters, and is strong with a number and mixed case or a long password', () => {
    expect(lockLevel('Ab1!')).toBe(0);
    expect(lockLevel('revision')).toBe(1);
    expect(lockLevel('revision9')).toBe(2);
    expect(lockLevel('Revision9')).toBe(3);
  });
});

describe('when something goes wrong', () => {
  it('says no connection kindly, gives a short break after too many tries, and leaves an email in use to its own sheet', () => {
    expect(textOf(render(<AuthProblem error={NETWORK_ERROR} onRetry={() => {}} />).root)).toContain('No connection right now');
    expect(textOf(render(<AuthProblem error={TOO_MANY_ERROR} />).root)).toContain('Time for a quick break');
    expect(render(<AuthProblem error={EMAIL_TAKEN_ERROR} />).toJSON()).toBeNull();
    expect(textOf(render(<AuthProblem error="Something went wrong. Please try again." />).root)).toContain('Something went wrong');
  });
});

describe('sign-up', () => {
  it('builds the player card as the student types, with the setup XP on the button', () => {
    useOnboardingStore.setState({ earnedSteps: ['path', 'level'] as never, granted: false });
    const r = render(<SignUpScreen />);
    const text = textOf(r.root);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'header' && n.props.accessibilityLabel === 'Join the Quest.')).not.toHaveLength(0);
    expect(text).toContain('PLAYER CARD');
    expect(text).toContain('Your name');
    expect(text).toMatch(/Claim \+\d+ XP and save my card/);
  });

  it('offers Log in instead when the email already has an account', () => {
    mockSignUp = { error: EMAIL_TAKEN_ERROR };
    const r = render(<SignUpScreen />);
    expect(textOf(r.root)).toContain('We’ve Met Before!');
    pressText(r, 'Log in instead');
    expect(mockPush).toHaveBeenCalledWith('/(auth)/log-in');
  });

  it('asks for the code to unlock the card', () => {
    mockSignUp = { step: 'code', codeEmail: 'amara@example.com' };
    const r = render(<SignUpScreen />);
    const text = textOf(r.root);
    expect(text).toContain('Check your');
    expect(text).toContain('6 secret digits');
    expect(text).toContain('I sent 6 secret digits to');
    expect(text).toContain('Unlock my card');
  });
});

describe('log-in', () => {
  it('welcomes the student back, with the streak waiting only when this phone knows it', () => {
    expect(textOf(render(<LogInScreen />).root)).not.toContain('streak is waiting');
    // Studied yesterday: the streak is still alive today (a fixed date would break the test as the calendar moves on).
    useUserStore.setState({ streak: 12, lastActive: dayKey(new Date(Date.now() - 86_400_000)) });
    const text = textOf(render(<LogInScreen />).root);
    expect(text).toContain('Welcome back');
    expect(text).toContain('Your 12-day streak is waiting.');
  });

  it('after a wrong password, says so kindly and offers a new password', () => {
    mockLogIn = { error: 'That email and password don’t match. Check them and try again.' };
    const r = render(<LogInScreen />);
    const text = textOf(r.root);
    expect(text).toContain('Not quite.');
    expect(text).toContain('Forgot it? Make a new one');
    expect(text).toContain('Try again');
  });

  it('walks the forgotten password as three stops', () => {
    mockLogIn = { step: 'resetEmail' };
    expect(labelled(render(<LogInScreen />), 'Three stops')[0].props.accessibilityLabel).toContain('stop 1');
    mockLogIn = { step: 'newPassword' };
    const r = render(<LogInScreen />);
    expect(labelled(r, 'Three stops')[0].props.accessibilityLabel).toContain('stop 3');
    expect(textOf(r.root)).toContain('Pick a new');
    expect(r.root.findAll((n) => n.props.placeholder === 'Type it again')).toHaveLength(0);
  });
});

describe('you’re in', () => {
  it('shows the saved card and the XP that was paid, then goes to the first lesson', () => {
    useUserStore.setState({ name: 'Amara' });
    mockParams = { xp: '40' };
    const r = render(<YouAreInScreen />);
    const text = textOf(r.root);
    expect(text).toContain('You’re In, Amara!');
    expect(text).toContain('+40 XP');
    expect(text).toContain('SAVED');
    pressText(r, 'Go to my first lesson');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/learn');
  });

  it('pays the setup XP once, and says how much', () => {
    useOnboardingStore.setState({ earnedSteps: ['path', 'level'] as never, granted: false });
    const first = finishSignUp({ name: 'Amara', email: 'amara@example.com' });
    expect(first).toBeGreaterThan(0);
    expect(finishSignUp({ name: 'Amara', email: 'amara@example.com' })).toBe(0);
  });
});
