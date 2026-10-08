import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, Linking } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import SettingsScreen from '@/app/settings';
import { LEGAL } from '@/legal/documents';
import { useScanStore } from '@/store/scan';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
const mockPlaySound = jest.fn();
let mockAccounts = false;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '9.9.9' } } }));
jest.mock('@/auth/config', () => ({
  get accountsEnabled() {
    return mockAccounts;
  },
}));
// The account card talks to Clerk; its own behaviour is tested elsewhere (account-actions.test.ts).
jest.mock('@/components/profile/AccountCard', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AccountCard: () => <Text>ACCOUNT CARD</Text> };
});
jest.mock('@/components/settings/PhoneVoiceInfo', () => ({ PhoneVoiceInfo: () => null }));
// The reminder controls have their own tests (reminders-settings.test.tsx) and would reach for the notifications library.
jest.mock('@/components/settings/RemindersRows', () => ({ RemindersRows: () => null }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() } }));
jest.mock('@/lib/sounds', () => ({ playSound: (...args: unknown[]) => mockPlaySound(...args) }));

const mounted: ReactTestRenderer[] = [];
/** Runs an action inside act and discards what it returns: the persisted settings store's setters return a promise, which act would wait for. */
const run = (action: () => unknown) =>
  act(() => {
    action();
  });
const render = () => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(<SettingsScreen />);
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

describe('the Settings screen', () => {
  beforeEach(() => {
    mockAccounts = false;
    useSettingsStore.setState({ language: 'en', aiConsent: false, analytics: false, naturalVoice: true, soundEffects: true, ollieTips: true, tutorMode: 'guided' });
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
    jest.restoreAllMocks();
    mockPush.mockClear();
    mockPlaySound.mockClear();
  });

  it('groups everything under clear headings, with the version at the bottom', () => {
    const text = screenText(render());
    for (const heading of ['Settings', 'Your account', 'Language', 'AI & privacy', 'Voice & sounds', 'Study', 'About', 'Version 9.9.9']) expect(text).toContain(heading);
    expect(text).toContain('Professor Ollie');
  });

  it('is written in French when the student chose French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = screenText(render());
    for (const heading of ['Paramètres', 'IA et confidentialité', 'Voix et sons', 'Études', 'À propos', 'Nous contacter']) expect(text).toContain(heading);
    expect(text).not.toContain('Voice & sounds');
  });

  it('changes the language when a language is chosen', () => {
    const r = render();
    run(() => pressableWith(r, 'Français').props.onPress());
    expect(useSettingsStore.getState().language).toBe('fr');
    expect(screenText(r)).toContain('Paramètres');
  });

  it('turns the choices on and off, and plays a sound when sound effects are switched on', () => {
    const r = render();
    run(() => switchLabelled(r, 'AI features').props.onValueChange(true));
    run(() => switchLabelled(r, 'Share anonymous usage statistics').props.onValueChange(true));
    run(() => switchLabelled(r, 'Hints first').props.onValueChange(false));
    run(() => switchLabelled(r, "Ollie's tips").props.onValueChange(false));
    expect(useSettingsStore.getState()).toMatchObject({ aiConsent: true, analytics: true, tutorMode: 'direct', ollieTips: false });

    run(() => switchLabelled(r, 'Sound effects').props.onValueChange(false));
    expect(mockPlaySound).not.toHaveBeenCalled();
    run(() => switchLabelled(r, 'Sound effects').props.onValueChange(true));
    expect(mockPlaySound).toHaveBeenCalledWith('correct');
    expect(useSettingsStore.getState().soundEffects).toBe(true);
  });

  it('opens the Privacy Policy and the Terms, and the mail app for "Contact us"', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const r = render();
    run(() => pressableWith(r, 'Privacy Policy').props.onPress());
    run(() => pressableWith(r, 'Terms of Service').props.onPress());
    expect(mockPush.mock.calls).toEqual([['/privacy'], ['/terms']]);
    run(() => pressableWith(r, 'Contact us').props.onPress());
    expect(open).toHaveBeenCalledWith(`mailto:${LEGAL.contactEmail}`);
  });

  it('shows the address instead when no mail app can be opened', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no mail app'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render();
    await act(async () => pressableWith(r, 'Contact us').props.onPress());
    expect(alert).toHaveBeenCalledWith('Contact us', LEGAL.contactEmail);
  });

  it('asks before deleting AI chats and scans, and clears the scans only when confirmed', () => {
    useScanStore.setState({ history: [{ id: 's1', text: 'x + 1 = 2', topic: 'Algebra', at: 1 }] });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render();
    run(() => pressableWith(r, 'Delete my AI chats and scans').props.onPress());
    expect(useScanStore.getState().history).toHaveLength(1);
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    run(() => buttons.find((b) => b.style === 'destructive')?.onPress?.());
    expect(useScanStore.getState().history).toHaveLength(0);
  });

  describe('the account section', () => {
    it('shows the real account card when accounts are switched on', () => {
      mockAccounts = true;
      const text = screenText(render());
      expect(text).toContain('ACCOUNT CARD');
      expect(text).not.toContain('Log back in with the same email');
    });

    it('without accounts, offers the old log out, which asks first and then signs out', () => {
      useSessionStore.setState({ signedIn: true });
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const r = render();
      expect(screenText(r)).not.toContain('ACCOUNT CARD');
      run(() => pressableWith(r, 'Log out').props.onPress());
      expect(useSessionStore.getState().signedIn).toBe(true);
      const buttons = alert.mock.calls[0]?.[2] ?? [];
      run(() => buttons.find((b) => b.style === 'destructive')?.onPress?.());
      expect(useSessionStore.getState().signedIn).toBe(false);
    });
  });
});
