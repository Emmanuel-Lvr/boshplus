import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { createElement as mockElement } from 'react';
import { AccessibilityInfo, Text, View as MockView } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { AnimatedPillNavigation } from '@/components/layout/AnimatedPillNavigation';
import { GlassSurface } from '@/components/ui/glass';

// The native modules do not exist under Jest: stand-ins that render as named host elements, so a test can tell which one drew.
const mockGlass = { liquid: true, api: true, throws: false };
jest.mock('expo-glass-effect', () => ({
  GlassView: (props: object) => mockElement('GlassView', props),
  isLiquidGlassAvailable: () => {
    if (mockGlass.throws) throw new Error('Cannot find native module ExpoGlassEffect');
    return mockGlass.liquid;
  },
  isGlassEffectAPIAvailable: () => mockGlass.api,
}));
// The swipe gesture is native; the taps (what these tests press) go straight to the items.
jest.mock('react-native-gesture-handler', () => {
  const chain: unknown = new Proxy(function () {}, { get: () => chain, apply: () => chain });
  return {
    Gesture: { Pan: () => chain },
    GestureDetector: ({ children }: { children: unknown }) => children,
    GestureHandlerRootView: MockView,
  };
});
jest.mock('expo-blur', () => ({ BlurView: (props: object) => mockElement('BlurView', props) }));
// The tab icons' font is loaded from the app bundle, which Jest does not have: the icons render as named elements.
jest.mock('@expo/vector-icons', () => ({ Ionicons: Object.assign((props: object) => mockElement('Ionicons', props), { glyphMap: {} }) }));

const mounted: ReactTestRenderer[] = [];
async function render(node: React.ReactElement) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(node);
  });
  mounted.push(r);
  return r;
}
const kinds = (r: ReactTestRenderer) => ({
  glass: r.root.findAll((n) => (n.type as unknown) === 'GlassView').length,
  blur: r.root.findAll((n) => (n.type as unknown) === 'BlurView').length,
});

let reduceTransparency = false;
let reduceListener: ((on: boolean) => void) | undefined;

beforeEach(() => {
  Object.assign(mockGlass, { liquid: true, api: true, throws: false });
  reduceTransparency = false;
  reduceListener = undefined;
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockImplementation(async () => reduceTransparency);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((_name: string, handler: (on: boolean) => void) => {
    reduceListener = handler;
    return { remove: () => undefined };
  }) as never);
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.restoreAllMocks();
});

describe('GlassSurface on iOS', () => {
  it('is Apple\'s real glass view when Liquid Glass is available', async () => {
    const r = await render(
      <GlassSurface radius={20} interactive tint="#3d5afe33">
        <Text>inside</Text>
      </GlassSurface>,
    );
    expect(kinds(r)).toEqual({ glass: 1, blur: 0 });
    const view = r.root.findByType('GlassView' as never);
    expect(view.props.isInteractive).toBe(true);
    expect(view.props.tintColor).toBe('#3d5afe33');
    expect(view.props.glassEffectStyle).toBe('regular');
    expect(JSON.stringify(r.toJSON())).toContain('inside');
  });

  it('falls back to a blur before iOS 26', async () => {
    mockGlass.liquid = false;
    const r = await render(<GlassSurface><Text>x</Text></GlassSurface>);
    expect(kinds(r)).toEqual({ glass: 0, blur: 1 });
  });

  it('falls back when the OS build lacks the glass API (some iOS 26 betas)', async () => {
    mockGlass.api = false;
    expect(kinds(await render(<GlassSurface />))).toEqual({ glass: 0, blur: 1 });
  });

  it('falls back instead of crashing when the native module is missing from the build', async () => {
    mockGlass.throws = true;
    expect(kinds(await render(<GlassSurface />))).toEqual({ glass: 0, blur: 1 });
  });

  it('falls back, almost opaque, while Reduce Transparency is on, and follows the setting live', async () => {
    reduceTransparency = true;
    const r = await render(<GlassSurface />);
    expect(kinds(r)).toEqual({ glass: 0, blur: 1 });
    const style = JSON.stringify(r.root.findByType('BlurView' as never).props.style);
    expect(style).toContain('0.96');

    await act(async () => reduceListener?.(false));
    expect(kinds(r)).toEqual({ glass: 1, blur: 0 });
  });

  it('keeps a control\'s old look on the fallback only', async () => {
    mockGlass.liquid = false;
    const r = await render(<GlassSurface fallbackColor="#fff" fallbackStyle={{ borderWidth: 2 }} />);
    expect(JSON.stringify(r.root.findByType('BlurView' as never).props.style)).toContain('"borderWidth":2');
  });
});

describe('platform split', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  const dir = 'src/components/ui/glass/';

  it('never pulls the iOS-only module into the Android / web files', () => {
    for (const file of ['GlassSurface.tsx', 'useNativeGlass.ts', 'fallback.tsx', 'types.ts', 'index.ts']) {
      expect(read(dir + file)).not.toContain('expo-glass-effect');
    }
    expect(read(dir + 'GlassSurface.ios.tsx')).toContain('expo-glass-effect');
    expect(read(dir + 'useNativeGlass.ios.ts')).toContain('expo-glass-effect');
  });

  it('the Android file is the translucent fallback and never claims to be native glass', () => {
    const android = read(dir + 'GlassSurface.tsx');
    expect(android).toContain('FallbackSurface');
    expect(read(dir + 'useNativeGlass.ts')).toMatch(/return false/);
  });
});

describe('the floating pill navigation', () => {
  const items = [
    { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { key: 'learn', label: 'Learn', icon: 'school-outline', activeIcon: 'school' },
    { key: 'practice', label: 'Practice', icon: 'flash-outline', activeIcon: 'flash' },
    { key: 'papers', label: 'Papers', icon: 'documents-outline', activeIcon: 'documents' },
    { key: 'profile', label: 'Profile', icon: 'person-circle-outline', activeIcon: 'person-circle' },
  ] as const;

  it('floats on real Liquid Glass and still selects tabs, with the selected one marked for screen readers', async () => {
    const onItemSelected = jest.fn();
    const r = await render(<AnimatedPillNavigation items={items} currentIndex={0} onItemSelected={onItemSelected} />);
    expect(kinds(r).glass).toBe(1);
    const tabs = r.root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function');
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(['Home', 'Learn', 'Practice', 'Papers', 'Profile']);
    expect(tabs[0].props.accessibilityState).toEqual({ selected: true });
    expect(tabs[2].props.accessibilityState).toEqual({ selected: false });
    act(() => tabs[2].props.onPress());
    expect(onItemSelected).toHaveBeenCalledWith(2);
  });

  it('is the blur pill, with all five destinations, where there is no Liquid Glass', async () => {
    mockGlass.liquid = false;
    const r = await render(<AnimatedPillNavigation items={items} currentIndex={3} onItemSelected={() => undefined} />);
    expect(kinds(r)).toEqual({ glass: 0, blur: 1 });
    const tabs = r.root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function');
    expect(tabs).toHaveLength(5);
    expect(tabs[3].props.accessibilityState).toEqual({ selected: true });
  });
});
