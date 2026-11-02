import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { PaperShareCard, paperVerdict, StreakShareCard } from '@/components/share/ShareCard';
import { ShareCardButton } from '@/components/share/ShareCardButton';
import { useSettingsStore } from '@/store/settings';

const mockCapture = jest.fn(async (..._args: unknown[]) => 'file:///tmp/card.png');
const mockShare = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('react-native-view-shot', () => ({ captureRef: (...args: unknown[]) => mockCapture(...args) }));
jest.mock('expo-sharing', () => ({ shareAsync: (...args: unknown[]) => mockShare(...args) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
};
const pressLabel = async (r: ReactTestRenderer, label: string) => {
  // The tightest match, so "Share" is not "Share my result".
  const found = r.root
    .findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(label))
    .sort((x, y) => textOf(x).length - textOf(y).length)[0];
  if (!found) throw new Error(`no button "${label}"`);
  await act(async () => {
    await found.props.onPress();
  });
};

beforeEach(() => {
  mockCapture.mockClear();
  mockShare.mockClear();
  useSettingsStore.setState({ language: 'en' });
});
afterEach(() => {
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
});

describe('the share cards', () => {
  it('uses the same score bands as the results screen', () => {
    expect([paperVerdict(100), paperVerdict(80), paperVerdict(79), paperVerdict(50), paperVerdict(49), paperVerdict(0)]).toEqual(['great', 'great', 'good', 'good', 'keep', 'keep']);
  });

  it('shows the paper, the score and a kind verdict, in the student’s language', () => {
    const en = textOf(render(<PaperShareCard paper="Physics · O Level · 2019" correct={7} total={10} />).root);
    expect(en).toContain('Physics · O Level · 2019');
    expect(en).toContain('7/10');
    expect(en).toContain('Good effort!');
    expect(en).toContain('boshplus.vercel.app');

    useSettingsStore.setState({ language: 'fr' });
    const fr = textOf(render(<PaperShareCard paper="Physics · O Level · 2019" correct={3} total={10} />).root);
    expect(fr).toContain('Je continue à m’entraîner !');
    expect(fr).not.toContain('Still practising');
  });

  it('shows the streak in days', () => {
    const text = textOf(render(<StreakShareCard days={15} />).root);
    expect(text).toContain('15');
    expect(text).toContain('DAY STREAK');
    expect(text).toContain('15 days of study in a row');
  });
});

describe('the share button', () => {
  it('opens a preview first, then shares a 9 : 16 picture of the card', async () => {
    const r = render(<ShareCardButton label="Share my result" card={<StreakShareCard days={10} />} cardLabel="Your streak card" />);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Your streak card')).toHaveLength(0);

    await pressLabel(r, 'Share my result');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Your streak card').length).toBeGreaterThan(0);
    expect(mockCapture).not.toHaveBeenCalled();

    await pressLabel(r, 'Share');
    expect(mockCapture).toHaveBeenCalledTimes(1);
    expect(mockCapture.mock.calls[0][1]).toMatchObject({ format: 'jpg', height: expect.any(Number) });
    const { width, height } = mockCapture.mock.calls[0][1] as { width: number; height: number };
    expect(height / width).toBeCloseTo(16 / 9);
    expect(mockShare).toHaveBeenCalledWith('file:///tmp/card.png', expect.objectContaining({ mimeType: 'image/jpeg' }));

    await pressLabel(r, 'Close');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Your streak card')).toHaveLength(0);
  });

  it('says so kindly when the picture cannot be made', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockCapture.mockRejectedValueOnce(new Error('no window'));
    const r = render(<ShareCardButton label="Share my streak" card={<StreakShareCard days={5} />} cardLabel="Your streak card" />);
    await pressLabel(r, 'Share my streak');
    await pressLabel(r, 'Share');
    expect(mockShare).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Could not share the picture', 'Please try again.');
    alert.mockRestore();
  });
});
