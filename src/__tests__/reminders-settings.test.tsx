import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, Linking } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { RemindersRows } from '@/components/settings/RemindersRows';
import type { ReminderPermission, ReminderPlatform } from '@/reminders/platform';
import { useSettingsStore } from '@/store/settings';

jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() } }));
// The real library is never touched: the rows only ever talk to the platform they are given.
jest.mock('@/reminders/platform', () => ({ reminderPlatform: {}, installForegroundPolicy: jest.fn(async () => {}) }));

function fakePhone(permission: ReminderPermission) {
  const state = { permission, requestAnswer: 'granted' as ReminderPermission, requests: 0 };
  const platform: ReminderPlatform = {
    permission: async () => state.permission,
    request: async () => {
      state.requests += 1;
      state.permission = state.requestAnswer;
      return state.permission;
    },
    replace: async () => {},
    cancel: async () => {},
    scheduledIds: async () => [],
  };
  return { platform, state };
}

const mounted: ReactTestRenderer[] = [];
const render = async (platform: ReminderPlatform) => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<RemindersRows platform={platform} />);
  });
  mounted.push(renderer);
  return renderer;
};

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const switchLabelled = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onValueChange === 'function')[0]!;
const chip = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const flip = async (r: ReactTestRenderer, label: string, on: boolean) => {
  await act(async () => {
    switchLabelled(r, label).props.onValueChange(on);
  });
};

const reset = () => useSettingsStore.setState({ language: 'en', reminders: false, reminderMinutes: 18 * 60, streakAlert: false });

describe('the reminder controls in Settings', () => {
  let alert: jest.SpiedFunction<typeof Alert.alert>;
  let openSettings: jest.SpiedFunction<typeof Linking.openSettings>;

  beforeEach(() => {
    reset();
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    // React Native's own mock of Linking is already a mock function, so a spy on it keeps counting across tests unless it is cleared.
    openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    openSettings.mockClear();
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
    jest.restoreAllMocks();
  });

  it('starts with both reminders off and no times to choose from', async () => {
    const r = await render(fakePhone('undetermined').platform);
    expect(switchLabelled(r, 'Study reminder').props.value).toBe(false);
    expect(switchLabelled(r, 'Streak alert').props.value).toBe(false);
    expect(chip(r, '6:00 pm')).toBeUndefined();
    expect(textOf(r.root)).not.toContain('Remind me at');
  });

  it('switches the daily reminder on when the phone allows it, and then offers times, with 6 pm chosen', async () => {
    const { platform, state } = fakePhone('granted');
    const r = await render(platform);
    await flip(r, 'Study reminder', true);
    expect(useSettingsStore.getState().reminders).toBe(true);
    expect(state.requests).toBe(0);
    expect(textOf(r.root)).toContain('Remind me at');
    for (const label of ['7:00 am', '12:30 pm', '4:00 pm', '6:00 pm', '9:00 pm']) expect(chip(r, label)).toBeDefined();
    expect(chip(r, '6:00 pm')!.props.accessibilityState).toEqual({ selected: true });
    expect(chip(r, '9:00 pm')!.props.accessibilityState).toEqual({ selected: false });
  });

  it('changes the time when another one is chosen', async () => {
    const r = await render(fakePhone('granted').platform);
    await flip(r, 'Study reminder', true);
    await act(async () => {
      chip(r, '9:00 pm')!.props.onPress();
    });
    expect(useSettingsStore.getState().reminderMinutes).toBe(21 * 60);
    expect(chip(r, '9:00 pm')!.props.accessibilityState).toEqual({ selected: true });
    expect(chip(r, '6:00 pm')!.props.accessibilityState).toEqual({ selected: false });
  });

  it('asks the phone the first time, and turns the reminder on only if the student says yes', async () => {
    const yes = fakePhone('undetermined');
    const r1 = await render(yes.platform);
    await flip(r1, 'Study reminder', true);
    expect(yes.state.requests).toBe(1);
    expect(useSettingsStore.getState().reminders).toBe(true);

    act(() => {
      reset();
    });
    const no = fakePhone('undetermined');
    no.state.requestAnswer = 'denied';
    const r2 = await render(no.platform);
    await flip(r2, 'Study reminder', true);
    expect(no.state.requests).toBe(1);
    expect(useSettingsStore.getState().reminders).toBe(false);
    expect(alert).toHaveBeenCalledWith('Notifications are off', expect.stringContaining('allow notifications'), expect.any(Array));
  });

  it('does not ask again after a refusal, and leads the student to the phone\'s settings instead', async () => {
    const { platform, state } = fakePhone('denied');
    const r = await render(platform);
    await flip(r, 'Study reminder', true);
    expect(state.requests).toBe(0);
    expect(useSettingsStore.getState().reminders).toBe(false);
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Open settings']);
    await act(async () => {
      buttons[1].onPress?.();
    });
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  it('handles the streak alert the same way', async () => {
    const ok = fakePhone('granted');
    const r1 = await render(ok.platform);
    await flip(r1, 'Streak alert', true);
    expect(useSettingsStore.getState().streakAlert).toBe(true);
    // It has no time of its own to choose.
    expect(textOf(r1.root)).not.toContain('Remind me at');

    act(() => {
      reset();
    });
    const refused = fakePhone('denied');
    const r2 = await render(refused.platform);
    await flip(r2, 'Streak alert', true);
    expect(useSettingsStore.getState().streakAlert).toBe(false);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('switches off without needing any permission, and hides the times', async () => {
    useSettingsStore.setState({ reminders: true, streakAlert: true });
    const { platform, state } = fakePhone('granted');
    const r = await render(platform);
    expect(chip(r, '6:00 pm')).toBeDefined();
    await flip(r, 'Study reminder', false);
    await flip(r, 'Streak alert', false);
    expect(useSettingsStore.getState()).toMatchObject({ reminders: false, streakAlert: false });
    expect(state.requests).toBe(0);
    expect(chip(r, '6:00 pm')).toBeUndefined();
  });

  describe('when notifications are off in the phone\'s own settings', () => {
    it('says so, and opens the phone\'s settings, for a reminder that is switched on', async () => {
      useSettingsStore.setState({ reminders: true });
      const r = await render(fakePhone('denied').platform);
      expect(textOf(r.root)).toContain('Notifications are off for BoshPlus in your phone settings');
      const hint = r.root.findAll((n) => n.props.accessibilityRole === 'link' && typeof n.props.onPress === 'function')[0];
      await act(async () => {
        hint.props.onPress();
      });
      expect(openSettings).toHaveBeenCalledTimes(1);
    });

    it('stays quiet when nothing is switched on, or when the phone allows notifications', async () => {
      const off = await render(fakePhone('denied').platform);
      expect(textOf(off.root)).not.toContain('phone settings');
      act(() => {
        useSettingsStore.setState({ reminders: true });
      });
      const on = await render(fakePhone('granted').platform);
      expect(textOf(on.root)).not.toContain('phone settings');
    });
  });

  it('speaks French, with 24-hour times, when the student chose French', async () => {
    useSettingsStore.setState({ language: 'fr', reminders: true });
    const r = await render(fakePhone('granted').platform);
    const text = textOf(r.root);
    expect(text).toContain('Rappel de révision');
    expect(text).toContain('Alerte de série');
    expect(chip(r, '18 h 00')!.props.accessibilityState).toEqual({ selected: true });
    expect(chip(r, '7 h 00')).toBeDefined();
  });
});
