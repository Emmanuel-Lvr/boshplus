import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ExamTargetScreen from '@/app/(auth)/exam-target';
import LearningPathScreen from '@/app/(auth)/path';
import LevelStatusScreen from '@/app/(auth)/status';
import SubjectsScreen from '@/app/(auth)/subjects';
import YearScreen from '@/app/(auth)/year';
import { JOURNEY_ROUTE } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/sounds', () => ({ playEvent: jest.fn(), playSound: jest.fn() }));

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
/** Presses the control whose spoken label starts with `label`. */
const press = (r: ReactTestRenderer, label: string) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label))[0];
  if (!found) throw new Error(`nothing labelled "${label}"`);
  act(() => found.props.onPress());
};
const cardLabel = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('PLAYER CARD'))[0]?.props.accessibilityLabel as string;

beforeEach(() => {
  useOnboardingStore.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  mockPush.mockClear();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});

describe('setup: the player card fills as the student answers', () => {
  it('puts the exam on the card and pays the step once, however often the answer changes', () => {
    const r = render(<LearningPathScreen />);
    expect(cardLabel(r)).toBe('PLAYER CARD');
    press(r, 'GCE O & A Level');
    expect(cardLabel(r)).toContain('GCE');
    press(r, 'HND');
    press(r, 'BTS');
    expect(useOnboardingStore.getState()).toMatchObject({ family: 'bts', earnedSteps: ['path'] });
    expect(cardLabel(r)).toContain('BTS');
    press(r, 'Continue');
    expect(mockPush).toHaveBeenCalledWith(JOURNEY_ROUTE.year);
  });

  it('writes the A Level status into the card header and has Ollie answer it', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('gce');
    s.setLevel('a');
    const r = render(<LevelStatusScreen />);
    expect(textOf(r.root)).toContain('NEW');
    press(r, 'Retaking');
    expect(useOnboardingStore.getState().status).toBe('retaking');
    const text = textOf(r.root);
    expect(text).toContain('RETAKING');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Good call. Past papers first, so you see what the examiners want.')).not.toHaveLength(0);
  });

  it('puts the HND year in the header', () => {
    useOnboardingStore.getState().setFamily('hnd');
    const r = render(<YearScreen />);
    press(r, 'HND 2');
    expect(useOnboardingStore.getState().year).toBe('hnd-2');
    expect(textOf(r.root)).toContain('HND 2');
  });

  it('lets a student without a date go on, marked "Date later"', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('gce');
    s.setLevel('o');
    const r = render(<ExamTargetScreen />);
    const notSure = r.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Not sure yet')[0];
    act(() => notSure.props.onPress());
    expect(useOnboardingStore.getState()).toMatchObject({ examHorizon: 'undecided' });
    expect(useOnboardingStore.getState().earnedSteps).toContain('target');
    expect(mockPush).toHaveBeenCalledWith(JOURNEY_ROUTE.subjects);
    expect(cardLabel(r)).toContain('Date later');
  });

  it('shows each picked subject on the card before it is saved', () => {
    const s = useOnboardingStore.getState();
    s.setFamily('gce');
    s.setLevel('o');
    const r = render(<SubjectsScreen />);
    press(r, 'Physics');
    press(r, 'Biology');
    expect(cardLabel(r)).toContain('2 subjects picked');
    press(r, 'Physics');
    expect(cardLabel(r)).toContain('1 subject picked');
    expect(useOnboardingStore.getState().subjects).toEqual([]);
  });

  it('speaks French when the student chose French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const r = render(<LearningPathScreen />);
    expect(textOf(r.root)).toContain('Quel examen');
    expect(cardLabel(r)).toBeUndefined();
    expect(textOf(r.root)).toContain('CARTE DE JOUEUR');
  });
});
