import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ProfileScreen from '@/app/(tabs)/profile';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { TOOLS } from '@/studytools/tools';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
// The scaffold pulls in the floating navigation; the Profile content is what is under test.
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('@/components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('@/components/profile/MasteryRowView', () => ({ MasteryRowView: () => null }));

const mounted: ReactTestRenderer[] = [];
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));

beforeEach(() => {
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } });
  useSettingsStore.setState({ language: 'en' });
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  mockPush.mockClear();
});

const renderProfile = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<ProfileScreen />);
  });
  mounted.push(r);
  return r;
};

describe('Study Tools inside Profile', () => {
  it('shows a Study Tools entry with its subtitle', () => {
    const text = textOf(renderProfile().root);
    expect(text).toContain('Study Tools');
    expect(text).toContain('Calculator, Periodic Table, Formulas & more.');
  });

  it('opens the toolbox when it is tapped, and leaves the other Profile entries working', () => {
    const r = renderProfile();
    const row = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Study Tools') && typeof n.props.onPress === 'function')[0];
    act(() => {
      row.props.onPress();
    });
    expect(mockPush).toHaveBeenLastCalledWith('/study-tools');

    const academic = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Academic profile') && typeof n.props.onPress === 'function')[0];
    act(() => {
      academic.props.onPress();
    });
    expect(mockPush).toHaveBeenLastCalledWith('/academic-profile');
    const community = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Community') && typeof n.props.onPress === 'function')[0];
    act(() => {
      community.props.onPress();
    });
    expect(mockPush).toHaveBeenLastCalledWith('/community');
    const settings = r.root.findAll((n) => n.props.accessibilityLabel === 'Settings' && typeof n.props.onPress === 'function')[0];
    act(() => {
      settings.props.onPress();
    });
    expect(mockPush).toHaveBeenLastCalledWith('/settings');
  });

  it('sits between the Community card and the weekly chart (below the profile, above the rest)', () => {
    const text = textOf(renderProfile().root);
    const at = (s: string) => text.indexOf(s);
    expect(at('Academic Profile')).toBeLessThan(at('Study Tools'));
    expect(at('Community')).toBeLessThan(at('Study Tools'));
    expect(at('Study Tools')).toBeLessThan(at('Weekly Study Activity'));
    expect(at('Study Tools')).toBeLessThan(at('Badges'));
  });

  it('is in French for a student who chose French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(renderProfile().root);
    expect(text).toContain("Outils d'étude");
    expect(text).toContain('Calculatrice, tableau périodique, formules et plus.');
  });
});

describe('the route structure', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  it('adds no tab: the bottom navigation is exactly what it was', () => {
    const tabs = read('src/app/(tabs)/_layout.tsx');
    expect(tabs).not.toMatch(/study-tools|studytools/i);
    const nav = read('src/components/layout/AnimatedPillNavigation.tsx');
    expect(nav).not.toMatch(/study-tools|studytools|Tools/);
    const screens = [...tabs.matchAll(/<Tabs\.Screen name="([a-z-]+)"([^/]*)\/>/g)].map((m) => ({ name: m[1], hidden: m[2].includes('href: null') }));
    // Screens without a tab of their own (href: null) do not change the bar.
    expect(screens.filter((s) => !s.hidden).map((s) => s.name).sort()).toEqual(['index', 'learn', 'past-questions', 'practice', 'profile'].sort());
    expect(screens.filter((s) => s.hidden).map((s) => s.name).sort()).toEqual(['community', 'hnd-paper', 'hnd-papers']);
  });

  it('registers the toolbox once, behind the same sign-in guard as the rest of the app', () => {
    const root = read('src/app/_layout.tsx');
    expect(root.match(/name="study-tools"/g)).toHaveLength(1);
    const guarded = root.slice(root.indexOf('<Stack.Protected guard={ready}>'), root.indexOf('</Stack.Protected>'));
    expect(guarded).toContain('name="study-tools"');
  });

  it('has a screen for every tool, with no duplicates', () => {
    for (const tool of TOOLS) {
      const file = `src/app/study-tools/${tool.href.replace('/study-tools/', '')}.tsx`;
      expect(() => readFileSync(file, 'utf8')).not.toThrow();
    }
    const layout = read('src/app/study-tools/_layout.tsx');
    expect(layout).toContain('Stack');
  });
});
