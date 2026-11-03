import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { existsSync, readFileSync } from 'node:fs';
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
    const tap = (label: string) => {
      const row = r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
      if (!row) throw new Error(`no row ${label}`);
      act(() => {
        row.props.onPress();
      });
    };
    tap('Study Tools');
    expect(mockPush).toHaveBeenLastCalledWith('/study-tools');
    tap('Academic profile');
    expect(mockPush).toHaveBeenLastCalledWith('/academic-profile');
    tap('Community');
    expect(mockPush).toHaveBeenLastCalledWith('/community');
    // Settings is the gear in the header.
    const header = r.root.findAll((n) => typeof n.props.onOpenSettings === 'function')[0];
    act(() => {
      header.props.onOpenSettings();
    });
    expect(mockPush).toHaveBeenLastCalledWith('/settings');
  });

  it('sits in the More list with the academic profile and the community, after the week, mastery and badges', () => {
    const text = textOf(renderProfile().root);
    const at = (s: string) => text.indexOf(s);
    expect(at('This Week')).toBeGreaterThan(-1);
    expect(at('This Week')).toBeLessThan(at('Badges'));
    expect(at('Badges')).toBeLessThan(at('More'));
    expect(at('More')).toBeLessThan(at('Academic profile'));
    expect(at('Academic profile')).toBeLessThan(at('Community'));
    expect(at('Community')).toBeLessThan(at('Study Tools'));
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
    const screens = [...tabs.matchAll(/<Tabs\.Screen name="([a-z-]+)"/g)].map((m) => m[1]);
    expect(screens.sort()).toEqual(['community', 'hnd-paper', 'hnd-papers', 'index', 'learn', 'paper-library', 'past-questions', 'practice', 'profile']);
    // Since SDK 58, `href: null` hides the route itself and the navigator sends the student back to Home: never use it here.
    expect(tabs).not.toMatch(/href:\s*null/);
    // The bar draws only its own five destinations, so the other screens get no button.
    const bar = read('src/components/layout/TabBar.tsx');
    expect([...bar.matchAll(/route: '([a-z-]+)'/g)].map((m) => m[1]).sort()).toEqual(['index', 'learn', 'past-questions', 'practice', 'profile']);
  });

  it('registers the toolbox once, behind the same sign-in guard as the rest of the app', () => {
    const root = read('src/app/_layout.tsx');
    expect(root.match(/name="study-tools"/g)).toHaveLength(1);
    const guarded = root.slice(root.indexOf('<Stack.Protected guard={ready}'), root.indexOf('</Stack.Protected>'));
    expect(guarded).toContain('name="study-tools"');
  });

  it('has a screen for every tool, with no duplicates', () => {
    for (const tool of TOOLS) {
      const name = tool.href.replace('/study-tools/', '');
      // A tool is one screen (calculator.tsx) or a folder of them (rooms/index.tsx).
      expect(existsSync(`src/app/study-tools/${name}.tsx`) || existsSync(`src/app/study-tools/${name}/index.tsx`)).toBe(true);
    }
    const layout = read('src/app/study-tools/_layout.tsx');
    expect(layout).toContain('Stack');
  });
});

describe('the This Week card on Profile', () => {
  it('shows the streak, the XP and the study time of the week, with one chart, and links to the study time', () => {
    const r = renderProfile();
    const text = textOf(r.root);
    expect(text).toContain('This Week');
    expect(text).toContain('Day streak');
    expect(text).toContain('XP earned');
    expect(text).toContain('Studied');
    expect(text).not.toContain('Weekly Study Activity');
    const link = r.root.findAll((n) => n.props.accessibilityRole === 'link' && textOf(n).startsWith('Study time') && typeof n.props.onPress === 'function')[0];
    act(() => {
      link.props.onPress();
    });
    expect(mockPush).toHaveBeenLastCalledWith('/study-time');
  });

  it('opens the study plan from the More list', () => {
    const r = renderProfile();
    const row = r.root.findAll((n) => n.props.accessibilityLabel === 'AI Study Plan' && typeof n.props.onPress === 'function')[0];
    act(() => {
      row.props.onPress();
    });
    expect(mockPush).toHaveBeenLastCalledWith('/study-plan');
  });
});
