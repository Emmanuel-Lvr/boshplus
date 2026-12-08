import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import FoodTests from '@/app/study-tools/practical/food-tests';
import PendulumScreen from '@/app/study-tools/practical/pendulum';
import Planning from '@/app/study-tools/practical/planning';
import Stations from '@/app/study-tools/practical/stations';
import { FOOD_TESTS, foodChoices, observationFor, randomSample } from '@/lab/food';
import { gFromGradient, gradientThroughOrigin, LENGTHS, markPendulum, period, SWINGS, type PendulumRow } from '@/lab/pendulum';
import { markPlan, PLANS } from '@/lab/planning';
import { markStation, newStations } from '@/lab/stations';
import { usePracticalStore } from '@/lab/store';
import { useUserStore } from '@/store/user';

const mockParams: { plan?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const seeded = (seed = 5) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

const mounted: ReactTestRenderer[] = [];
const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
};
const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const press = (r: ReactTestRenderer, label: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || (n.props.accessibilityLabel === undefined && textOf(n) === label)))[0];
  if (!node) throw new Error(`nothing to press labelled "${label}"`);
  act(() => {
    node.props.onPress();
  });
};
const type = (r: ReactTestRenderer, label: string, value: string) => {
  const node = r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0];
  if (!node) throw new Error(`no field "${label}"`);
  act(() => {
    node.props.onChangeText(value);
  });
};

beforeEach(() => {
  usePracticalStore.getState().reset();
  useUserStore.setState({ totalXp: 0 });
  delete mockParams.plan;
});
afterEach(() => {
  act(() => {
    mounted.splice(0).forEach((r) => r.unmount());
  });
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('pendulum', () => {
  const rows: PendulumRow[] = LENGTHS.map((l) => ({ length: l, time: Math.round(period(l) * SWINGS * 10) / 10, counted: SWINGS }));
  it('recovers g from a perfect set of timings', () => {
    const k = gradientThroughOrigin(rows);
    expect(k).toBeCloseTo(4.02, 1);
    expect(gFromGradient(k)).toBeCloseTo(9.81, 1);
  });
  it('marks 5/5 for right working to 3 s.f., and carries a wrong gradient forward', () => {
    const k = gradientThroughOrigin(rows);
    expect(markPendulum(rows, k.toFixed(2), gFromGradient(Number(k.toFixed(2))).toFixed(2)).total).toBe(5);
    const m = markPendulum(rows, '5.00', (39.48 / 5).toFixed(2));
    expect(m.notes[1].ok).toBe(false);
    expect(m.notes[2].ok).toBe(true);
  });
  it('loses timing marks for stopping on the wrong swing', () => {
    expect(markPendulum(rows.map((r, i) => (i < 3 ? { ...r, counted: 21 } : r)), '4', '9.87').notes[0].ok).toBe(false);
  });
});

describe('food tests', () => {
  it('always has something present and something absent', () => {
    const rng = seeded();
    for (let i = 0; i < 100; i += 1) {
      const n = Object.values(randomSample(rng)).filter(Boolean).length;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThan(4);
    }
  });
  it('offers both real outcomes among the choices', () => {
    for (const t of FOOD_TESTS) {
      const c = foodChoices(t.id, seeded());
      expect(c).toContain(t.positive);
      expect(c).toContain(t.negative);
      expect(new Set(c).size).toBe(c.length);
    }
    expect(observationFor('sugar', true)).toBe('blue to brick-red precipitate');
  });
});

describe('planning', () => {
  it('gives full marks to the model plan and none for a muddled one', () => {
    for (const plan of PLANS) {
      const placed = Object.fromEntries(plan.chips.map((c) => [c.text, c.slot]));
      expect(markPlan(plan, placed, plan.extras.filter((e) => e.right).map((e) => e.text)).total).toBe(7);
      const muddled = Object.fromEntries(plan.chips.map((c) => [c.text, 'controlled' as const]));
      expect(markPlan(plan, muddled, plan.extras.filter((e) => !e.right).map((e) => e.text)).total).toBe(0);
    }
  });
});

describe('exam stations', () => {
  it('marks the value and its precision for each station', () => {
    const s = newStations(seeded(9));
    expect(markStation(s[0], s[0].answer.toFixed(1))).toMatchObject({ value: true, precise: true });
    expect(markStation(s[0], s[0].answer.toFixed(2))).toMatchObject({ value: true, precise: false });
    expect(markStation(s[1], s[1].answer.toFixed(2))).toMatchObject({ value: true, precise: true });
    expect(markStation(s[1], (s[1].answer + 0.5).toFixed(2)).value).toBe(false);
    expect(markStation(s[2], s[2].answer.toPrecision(3))).toMatchObject({ value: true, precise: true });
    expect(markStation(s[3], s[3].answer.toPrecision(2))).toMatchObject({ value: true, precise: true });
  });
});

describe('stage 2 screens', () => {
  it('times the pendulum with the stopwatch and fills the table', () => {
    jest.useFakeTimers();
    const r = render(<PendulumScreen />);
    press(r, 'Start timing 0.20 m');
    act(() => {
      jest.advanceTimersByTime(period(0.2) * SWINGS * 1000 + 200);
    });
    expect(screenText(r)).toContain(String(SWINGS));
    press(r, `Stop at ${SWINGS} swings`);
    expect(screenText(r)).toContain('0.20');
    expect(screenText(r)).toContain('Start timing 0.40 m');
  });

  it('runs all four food tests and marks them 8/8', () => {
    // Starch and protein present, reducing sugar and lipid absent; later calls only shuffle choices.
    jest.spyOn(Math, 'random').mockReturnValueOnce(0.2).mockReturnValueOnce(0.7).mockReturnValueOnce(0.2).mockReturnValueOnce(0.7).mockReturnValue(0.3);
    const r = render(<FoodTests />);
    const steps: [string, string][] = [
      ['orange-brown to blue-black', 'Present'],
      ['stays blue', 'Not present'],
      ['blue to purple', 'Present'],
      ['stays clear', 'Not present'],
    ];
    for (const [obs, conclusion] of steps) {
      press(r, 'Add the reagent');
      press(r, obs);
      press(r, conclusion);
    }
    expect(screenText(r)).toContain('8/8 marks');
    expect(usePracticalStore.getState().entries[0]).toMatchObject({ kind: 'food', score: 8, summary: 'starch and protein' });
  });

  it('sorts the variables, chooses the extras and hands in a 7/7 plan', () => {
    mockParams.plan = 'pondweed';
    const r = render(<Planning />);
    const plan = PLANS[1];
    const label = { independent: 'I change (independent)', dependent: 'I measure (dependent)', controlled: 'I keep the same (controlled)' } as const;
    const slotNode = (slot: keyof typeof label) => r.root.findAll((n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`${label[slot]}:`))[0];
    for (const c of plan.chips.filter((x) => x.slot !== 'none')) {
      press(r, c.text);
      act(() => {
        slotNode(c.slot as keyof typeof label).props.onPress();
      });
    }
    press(r, 'Next: what else does the plan need?');
    for (const e of plan.extras.filter((x) => x.right)) press(r, e.text);
    press(r, 'Hand in to Ollie');
    expect(screenText(r)).toContain('7/7 marks');
    expect(screenText(r)).toContain('A full plan:');
  });

  it('starts the exam stations under exam rules', () => {
    const r = render(<Stations />);
    expect(screenText(r)).toContain('Exam rules');
    press(r, 'Start the exam');
    expect(screenText(r)).toContain('Station 1 of 4');
    type(r, 'Answer for Vernier calipers', '23.4');
    press(r, 'Next station');
    expect(screenText(r)).toContain('Station 2 of 4');
  });
});
