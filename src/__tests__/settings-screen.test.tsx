import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, Linking } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import AboutSettings from '@/app/settings/about';
import AccountSettings from '@/app/settings/account';
import AiPrivacySettings from '@/app/settings/ai-privacy';
import AlertsSettings from '@/app/settings/alerts';
import LanguageSettings from '@/app/settings/language';
import SettingsHub from '@/app/settings';
import StudySettings from '@/app/settings/study';
import VoiceSettings from '@/app/settings/voice';
import { LEGAL } from '@/legal/documents';
import { useAcademicStore } from '@/store/academic';
import { useScanStore } from '@/store/scan';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

const mockPush = jest.fn();
const mockPlaySound = jest.fn();
let mockAccounts = false;
let mockOwner = false;

jest.mock('@/lib/speech', () => ({ speak: jest.fn(async () => {}), stopSpeaking: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '9.9.9' } } }));
jest.mock('@/auth/config', () => ({
  get accountsEnabled() {
    return mockAccounts;
  },
}));
jest.mock('@/moderation/useIsAdmin', () => ({ useIsAdmin: () => mockOwner }));
// The account card talks to Clerk; its own behaviour is tested elsewhere (account-actions.test.ts).
jest.mock('@/components/profile/AccountCard', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AccountCard: () => <Text>ACCOUNT CARD</Text> };
});
jest.mock('@/components/settings/PhoneVoiceInfo', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { PhoneVoiceInfo: () => <Text>PHONE VOICE</Text> };
});
// The reminder controls have their own tests (reminders-settings.test.tsx) and would reach for the notifications library.
jest.mock('@/components/settings/RemindersRows', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { RemindersRows: () => <Text>REMINDERS</Text> };
});
jest.mock('@/components/settings/PushAlertsRow', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { PushAlertsRow: () => <Text>PUSH ROW</Text> };
});
jest.mock('@/reminders', () => ({ remindersSupported: true }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() } }));
jest.mock('@/lib/sounds', () => ({ playSound: (...args: unknown[]) => mockPlaySound(...args), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));

const mounted: ReactTestRenderer[] = [];
/** Runs an action inside act and discards what it returns: the persisted settings store’s setters return a promise, which act would wait for. */
const run = (action: () => unknown) =>
  act(() => {
    action();
  });
const render = (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(element);
  });
  mounted.push(renderer);
  return renderer;
};

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
/** The outermost pressable whose visible text contains `text`. */
const pressableWith = (r: ReactTestRenderer, text: string) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text), { deep: true })[0];
  if (!found) throw new Error(`no pressable with text "${text}"`);
  return found;
};
const switchLabelled = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onValueChange === 'function')[0];

beforeEach(() => {
  mockAccounts = false;
  mockOwner = false;
  useSettingsStore.setState({ language: 'en', aiConsent: false, analytics: false, naturalVoice: true, soundEffects: true, ollieTips: true, tutorMode: 'guided', reminders: false, streakAlert: false, pushAlerts: false });
  useUserStore.setState({ name: 'Ada', email: null, avatar: null, totalXp: 1250 });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
  jest.restoreAllMocks();
  mockPush.mockClear();
  mockPlaySound.mockClear();
});

describe('the Settings hub', () => {
  it('shows who the student is, then the choices in groups, with what is chosen now', () => {
    const text = screenText(render(<SettingsHub />));
    for (const heading of ['Settings', 'Ada', 'Account & backup', 'Your studies', 'Academic profile', 'Hints first', 'Study & tutor', 'Look and sound', 'Language', 'Sound effects', 'Voice & sounds', 'On this phone', 'Alerts & reminders', 'AI & privacy', 'About BoshPlus', 'Contact us', 'Log out']) expect(text).toContain(heading);
    expect(text).toContain('English');
    expect(text).toContain('Version 9.9.9');
    expect(text).not.toContain('Moderation');
  });

  it('says on or off for alerts, voice and AI as they are now, and changes the language in place', () => {
    const r = render(<SettingsHub />);
    expect(screenText(r)).toMatch(/Alerts & reminders.*Off/s);
    act(() => {
      useSettingsStore.setState({ reminders: true, aiConsent: true });
    });
    expect(screenText(r)).toMatch(/Alerts & reminders.*On/s);
    run(() => r.root.findAll((n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'Français' && typeof n.props.onPress === 'function')[0].props.onPress());
    expect(useSettingsStore.getState().language).toBe('fr');
  });

  it('opens the right screen from each row', () => {
    const r = render(<SettingsHub />);
    const cases: [string, string][] = [
      ['Account & backup', '/settings/account'],
      ['Alerts & reminders', '/settings/alerts'],
      ['Study & tutor', '/settings/study'],
      ['Voice & sounds', '/settings/voice'],
      ['AI & privacy', '/settings/ai-privacy'],
      ['About BoshPlus', '/settings/about'],
      ['Academic profile', '/academic-profile'],
    ];
    for (const [text, path] of cases) {
      mockPush.mockClear();
      run(() => pressableWith(r, text).props.onPress());
      expect(mockPush).toHaveBeenCalledWith(path);
    }
  });

  it('opens the account from the student’s own card at the top', () => {
    const r = render(<SettingsHub />);
    run(() => pressableWith(r, 'Ada').props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/settings/account');
  });

  it('asks before logging out', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<SettingsHub />);
    run(() => pressableWith(r, 'Log out').props.onPress());
    expect(alert).toHaveBeenCalledWith('Log out?', expect.any(String), expect.any(Array));
  });

  it('opens the mail app for "Contact us", or shows the address when none can be opened', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
    const r = render(<SettingsHub />);
    run(() => pressableWith(r, 'Contact us').props.onPress());
    expect(open).toHaveBeenCalledWith(`mailto:${LEGAL.contactEmail}`);
    open.mockRejectedValueOnce(new Error('no mail app'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await act(async () => pressableWith(r, 'Contact us').props.onPress());
    expect(alert).toHaveBeenCalledWith('Contact us', LEGAL.contactEmail);
  });

  it('shows Moderation to the owner only', () => {
    mockOwner = true;
    const r = render(<SettingsHub />);
    expect(screenText(r)).toContain('Moderation');
    run(() => pressableWith(r, 'Moderation').props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/moderation');
  });

  it('is written in French when the student chose French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = screenText(render(<SettingsHub />));
    for (const heading of ['Paramètres', 'Compte et sauvegarde', 'Alertes et rappels', 'Voix et sons', 'IA et confidentialité', 'À propos de BoshPlus', 'Nous contacter']) expect(text).toContain(heading);
    expect(text).not.toContain('Voice & sounds');
  });
});

describe('Language', () => {
  it('lists each language in itself, ticks the chosen one and changes it at once', () => {
    const r = render(<LanguageSettings />);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityState?.selected === true)).not.toHaveLength(0);
    run(() => pressableWith(r, 'Français').props.onPress());
    expect(useSettingsStore.getState().language).toBe('fr');
    expect(screenText(r)).toContain('Langue');
  });
});

describe('Study & tutor', () => {
  it('turns hints and Ollie’s tips on and off', () => {
    const r = render(<StudySettings />);
    run(() => switchLabelled(r, 'Hints first').props.onValueChange(false));
    run(() => switchLabelled(r, "Ollie’s tips").props.onValueChange(false));
    expect(useSettingsStore.getState()).toMatchObject({ tutorMode: 'direct', ollieTips: false });
  });
  it('can be switched by pressing the whole row', () => {
    const r = render(<StudySettings />);
    run(() => pressableWith(r, "Ollie’s tips").props.onPress());
    expect(useSettingsStore.getState().ollieTips).toBe(false);
  });
});

describe('Voice & sounds', () => {
  it('shows the phone voice, and plays a sound only when sound effects are switched on', () => {
    const r = render(<VoiceSettings />);
    expect(screenText(r)).toContain('PHONE VOICE');
    run(() => switchLabelled(r, 'Sound effects').props.onValueChange(false));
    expect(mockPlaySound).not.toHaveBeenCalled();
    run(() => switchLabelled(r, 'Sound effects').props.onValueChange(true));
    expect(mockPlaySound).toHaveBeenCalledWith('correct');
    expect(useSettingsStore.getState().soundEffects).toBe(true);
    run(() => switchLabelled(r, 'Natural voice').props.onValueChange(false));
    expect(useSettingsStore.getState().naturalVoice).toBe(false);
  });
});

describe('AI & privacy', () => {
  it('turns AI features and usage statistics on and off', () => {
    const r = render(<AiPrivacySettings />);
    run(() => switchLabelled(r, 'AI features').props.onValueChange(true));
    run(() => switchLabelled(r, 'Share anonymous usage statistics').props.onValueChange(true));
    expect(useSettingsStore.getState()).toMatchObject({ aiConsent: true, analytics: true });
  });
  it('asks before deleting AI chats and scans, and clears the scans only when confirmed', () => {
    useScanStore.setState({ history: [{ id: 's1', text: 'x + 1 = 2', topic: 'Algebra', at: 1 }] });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<AiPrivacySettings />);
    run(() => pressableWith(r, 'Delete my AI chats and scans').props.onPress());
    expect(useScanStore.getState().history).toHaveLength(1);
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    run(() => buttons.find((b) => b.style === 'destructive')?.onPress?.());
    expect(useScanStore.getState().history).toHaveLength(0);
  });
  it('opens the Privacy Policy', () => {
    const r = render(<AiPrivacySettings />);
    run(() => pressableWith(r, 'Privacy Policy').props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/privacy');
  });
});

describe('Alerts & reminders', () => {
  it('has the reminders and the community alerts', () => {
    const text = screenText(render(<AlertsSettings />));
    expect(text).toContain('REMINDERS');
    expect(text).toContain('PUSH ROW');
    expect(text).toContain('Community');
  });
});

describe('About', () => {
  it('shows the version and opens the legal pages and the mail app', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const r = render(<AboutSettings />);
    expect(screenText(r)).toContain('9.9.9');
    run(() => pressableWith(r, 'Privacy Policy').props.onPress());
    run(() => pressableWith(r, 'Terms of Service').props.onPress());
    expect(mockPush.mock.calls).toEqual([['/privacy'], ['/terms']]);
    run(() => pressableWith(r, 'Contact us').props.onPress());
    expect(open).toHaveBeenCalledWith(`mailto:${LEGAL.contactEmail}`);
  });
});

describe('Account & backup', () => {
  it('shows the real account card when accounts are switched on', () => {
    mockAccounts = true;
    const text = screenText(render(<AccountSettings />));
    expect(text).toContain('ACCOUNT CARD');
    expect(text).not.toContain('Log back in with the same email');
  });

  it('without accounts, offers the old log out, which asks first and then signs out', () => {
    useSessionStore.setState({ signedIn: true });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<AccountSettings />);
    expect(screenText(r)).not.toContain('ACCOUNT CARD');
    run(() => pressableWith(r, 'Log out').props.onPress());
    expect(useSessionStore.getState().signedIn).toBe(true);
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    run(() => buttons.find((b) => b.style === 'destructive')?.onPress?.());
    expect(useSessionStore.getState().signedIn).toBe(false);
  });
});
