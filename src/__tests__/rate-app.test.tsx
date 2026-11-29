import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import RateAppScreen from '@/app/rate-app';
import { MAX_DISMISSALS, MIN_ACTIVE_DAYS, shouldAskRating, SNOOZE_DAYS, type RatingState } from '@/lib/rating';
import { useRatingStore } from '@/store/rating';
import { useSettingsStore } from '@/store/settings';

const mockBack = jest.fn();
let mockStars = '0';
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }), useLocalSearchParams: () => ({ stars: mockStars }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), error: jest.fn() } }));
const mockSend = jest.fn<(input: unknown) => Promise<null | 'offline'>>();
jest.mock('@/lib/feedback', () => ({ FEEDBACK_TOPICS: ['lessons', 'questions', 'ollie', 'papers', 'speed', 'other'], sendFeedback: (input: unknown) => mockSend(input) }));
const mockReview = jest.fn<() => Promise<boolean>>();
jest.mock('@/lib/store-review', () => ({ openStoreReview: () => mockReview(), storeName: () => 'appStore' }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<RateAppScreen />);
  });
  mounted.push(r);
  return r;
};
const press = async (r: ReactTestRenderer, label: string) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0];
  if (!found) throw new Error(`nothing to press: ${label}`);
  await act(async () => {
    await found.props.onPress();
  });
};

const fresh: RatingState = { status: 'new', dismissals: 0, dismissedOn: null };

beforeEach(() => {
  mockBack.mockClear();
  mockSend.mockReset();
  mockReview.mockReset();
  mockStars = '0';
  useSettingsStore.setState({ language: 'en' });
  useRatingStore.setState(fresh);
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('when Home asks for a rating', () => {
  it('asks only after a finished day, once the app has been used on a few days', () => {
    expect(shouldAskRating({ state: fresh, today: '2026-11-11', activeDays: MIN_ACTIVE_DAYS, dayComplete: true })).toBe(true);
    expect(shouldAskRating({ state: fresh, today: '2026-11-11', activeDays: MIN_ACTIVE_DAYS, dayComplete: false })).toBe(false);
    expect(shouldAskRating({ state: fresh, today: '2026-11-11', activeDays: MIN_ACTIVE_DAYS - 1, dayComplete: true })).toBe(false);
  });

  it('never asks again after a rating or a note, and waits a month after "Not now"', () => {
    const base = { today: '2026-11-11', activeDays: 10, dayComplete: true };
    expect(shouldAskRating({ ...base, state: { ...fresh, status: 'rated' } })).toBe(false);
    expect(shouldAskRating({ ...base, state: { ...fresh, status: 'sent' } })).toBe(false);
    expect(shouldAskRating({ ...base, state: { status: 'new', dismissals: 1, dismissedOn: '2026-11-01' } })).toBe(false);
    expect(shouldAskRating({ ...base, today: '2026-12-31', state: { status: 'new', dismissals: 1, dismissedOn: '2026-11-01' } })).toBe(SNOOZE_DAYS <= 60);
    expect(shouldAskRating({ ...base, today: '2027-06-01', state: { status: 'new', dismissals: MAX_DISMISSALS, dismissedOn: '2026-11-01' } })).toBe(false);
  });
});

describe('the rating sheet', () => {
  it('keeps Continue off until a star is picked, and says what each star means', async () => {
    const r = render();
    expect(textOf(r.root)).toContain('Tap a star to rate');
    const cont = r.root.findAll((n) => n.props.accessibilityLabel === 'Continue' && n.props.accessibilityState)[0];
    expect(cont.props.accessibilityState.disabled).toBe(true);
    await press(r, '3 stars');
    expect(textOf(r.root)).toContain('It is okay');
  });

  it('sends 1 to 3 stars to a private note for the team, and thanks the student', async () => {
    mockStars = '2';
    mockSend.mockResolvedValue(null);
    const r = render();
    await press(r, 'Continue');
    expect(textOf(r.root)).toContain('What should we fix first?');
    expect(textOf(r.root)).toContain('Only the BoshPlus team sees this');
    await press(r, 'Quiz questions');
    await press(r, 'Send feedback');
    expect(mockSend).toHaveBeenCalledWith({ stars: 2, topics: ['questions'], note: '' });
    expect(textOf(r.root)).toContain('Your note is on its way');
    expect(useRatingStore.getState().status).toBe('sent');
    expect(mockReview).not.toHaveBeenCalled();
  });

  it('keeps the form and says why when the note could not be sent', async () => {
    mockStars = '1';
    mockSend.mockResolvedValue('offline');
    const r = render();
    await press(r, 'Continue');
    await press(r, 'Lessons');
    await press(r, 'Send feedback');
    expect(textOf(r.root)).toContain('No connection');
    expect(useRatingStore.getState().status).toBe('new');
  });

  it('invites 4 or 5 stars to the store', async () => {
    mockStars = '5';
    mockReview.mockResolvedValue(true);
    const r = render();
    await press(r, 'Continue');
    expect(textOf(r.root)).toContain("That made Ollie’s day!");
    await press(r, 'Rate on the App Store');
    expect(mockReview).toHaveBeenCalled();
    expect(useRatingStore.getState().status).toBe('rated');
    expect(mockBack).toHaveBeenCalled();
  });

  it('"Not now" closes it for a while without rating', async () => {
    const r = render();
    await press(r, 'Not now');
    expect(useRatingStore.getState().dismissals).toBe(1);
    expect(useRatingStore.getState().status).toBe('new');
    expect(mockBack).toHaveBeenCalled();
  });
});
