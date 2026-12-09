import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PracticalBrief from '@/app/study-tools/practical/brief';
import PracticalLab from '@/app/study-tools/practical/index';
import PlotScreen from '@/app/study-tools/practical/plot';
import TitrationScreen from '@/app/study-tools/practical/redox';
import ScopeScreen from '@/app/study-tools/practical/scope';
import StepsScreen from '@/app/study-tools/practical/steps';
import TestsScreen from '@/app/study-tools/practical/tests';
import { rigFor } from '@/components/lab/PlotRigs';
import { CATALOGUE, findPractical, practicalsFor } from '@/lab/catalogue';
import { analyse, findPlot, PLOT_PRACTICALS, plotRows, sucroseWaterPotential } from '@/lab/plot';
import { findTitration, isConcordant, newSample, TITRATIONS, trialOutcome } from '@/lab/redox';
import { findScope, SCOPE_PRACTICALS } from '@/lab/scope';
import { findSteps, STEPS_PRACTICALS } from '@/lab/steps';
import { usePracticalStore } from '@/lab/store';
import { findTube, TUBE_PRACTICALS } from '@/lab/tests';
import { useUserStore } from '@/store/user';

const mockParams: { id?: string } = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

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
const pressable = (r: ReactTestRenderer, label: string) =>
  r.root.findAll((n) => typeof n.props.onPress === 'function' && !n.props.disabled && (n.props.accessibilityLabel === label || (n.props.accessibilityLabel === undefined && textOf(n) === label)))[0];
const press = (r: ReactTestRenderer, label: string) => {
  const node = pressable(r, label);
  if (!node) throw new Error(`nothing to press labelled "${label}"`);
  act(() => {
    node.props.onPress();
  });
};
const pressStarting = (r: ReactTestRenderer, start: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(start))[0];
  if (!node) throw new Error(`nothing to press starting "${start}"`);
  act(() => {
    node.props.onPress();
  });
};

beforeEach(() => {
  usePracticalStore.getState().reset();
  useUserStore.setState({ totalXp: 0 });
  mockPush.mockClear();
  delete mockParams.id;
});
afterEach(() => {
  act(() => {
    mounted.splice(0).forEach((r) => r.unmount());
  });
});

describe('the catalogue', () => {
  it('lists every Form 5 and Upper Sixth practical once, each with something to open', () => {
    expect(CATALOGUE.length).toBe(52);
    expect(new Set(CATALOGUE.map((p) => p.id)).size).toBe(CATALOGUE.length);
    for (const p of CATALOGUE) {
      const href = String(p.href);
      if (href.includes('?id=')) {
        const data = { titration: findTitration, tube: findTube, plot: findPlot, scope: findScope, steps: findSteps }[p.engine](p.id);
        expect({ id: p.id, found: !!data }).toEqual({ id: p.id, found: true });
      }
    }
    expect(practicalsFor('o', 'chemistry').map((p) => p.title)).toContain('Acid–alkali titration');
    expect(findPractical('o-acid-alkali')?.href).toBe('/study-tools/practical/titration');
  });

  it('has no engine data that the catalogue cannot reach', () => {
    const ids = new Set(CATALOGUE.map((p) => p.id));
    for (const p of [...PLOT_PRACTICALS, ...TUBE_PRACTICALS, ...TITRATIONS, ...SCOPE_PRACTICALS, ...STEPS_PRACTICALS]) expect(ids.has(p.id)).toBe(true);
  });
});

describe('measure and plot', () => {
  const answer = (id: string) => {
    const p = findPlot(id)!;
    return p.result(analyse(p, plotRows(p)));
  };

  it('gets the textbook values from the line of best fit', () => {
    expect(answer('o-hooke').line).toMatch(/= 25 N m⁻¹$/);
    expect(answer('o-refraction').line).toMatch(/= 1\.5\d$/);
    expect(answer('o-lens').line).toMatch(/f = 1[45]\.\d cm/);
    expect(answer('a-grating').line).toMatch(/= 58\d nm$/);
    expect(answer('a-capacitor').line).toMatch(/= 4[67]\.?\d? s$/);
    expect(answer('o-osmosis').line).toMatch(/0\.(29|30|31) mol dm⁻³/);
    expect(answer('o-enzymes').line).toContain('40 °C');
    expect(answer('a-catalase').line).toContain('pH 7');
  });

  it('gives the same readings every time, rounded to what the instrument reads', () => {
    for (const p of PLOT_PRACTICALS) {
      const a = plotRows(p);
      expect(plotRows(p)).toEqual(a);
      for (const row of a) expect(Number.isFinite(row.r)).toBe(true);
    }
    expect(plotRows(findPlot('o-cooling')!).every((r) => Math.abs(r.r * 2 - Math.round(r.r * 2)) < 1e-9)).toBe(true);
  });

  it('reads the water potential off the sucrose table', () => {
    expect(sucroseWaterPotential(0.3)).toBe(-860);
    expect(sucroseWaterPotential(0.35)).toBeCloseTo(-990, 0);
  });

  it('fills the table and graph a reading at a time, then gives the answer and XP once', () => {
    mockParams.id = 'o-hooke';
    const r = render(<PlotScreen />);
    expect(screenText(r)).toContain('Hooke’s law');
    expect(screenText(r)).toContain('5 more readings to go');
    for (let i = 0; i < 5; i += 1) press(r, 'Add 100 g');
    expect(screenText(r)).toContain('SPRING CONSTANT · +15 XP');
    expect(screenText(r)).toContain('= 25 N m⁻¹');
    expect(usePracticalStore.getState().xpTotal).toBe(15);
    expect(usePracticalStore.getState().entries[0]).toMatchObject({ kind: 'plot', title: 'Hooke’s law' });
  });

  it('opens every plot practical without falling over', () => {
    for (const p of PLOT_PRACTICALS) {
      mockParams.id = p.id;
      const r = render(<PlotScreen />);
      expect(screenText(r)).toContain(findPractical(p.id)!.title);
    }
  });
});

describe('lab benches for measure and plot', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('times a reading: the stop button waits until the cross is gone', () => {
    jest.useFakeTimers();
    mockParams.id = 'o-rate';
    const r = render(<PlotScreen />);
    press(r, 'Add acid: start');
    expect(pressable(r, 'Cross gone: stop')).toBeUndefined();
    act(() => {
      jest.advanceTimersByTime(9000);
    });
    expect(screenText(r)).toContain('Now! Take the reading.');
    press(r, 'Cross gone: stop');
    expect(screenText(r)).toContain('3 more readings to go');
  });

  it('only records the image once the screen is moved to the sharp spot', () => {
    mockParams.id = 'o-lens';
    const r = render(<PlotScreen />);
    expect(pressable(r, 'Sharp: record')).toBeUndefined();
    for (let i = 0; i < 40 && !pressable(r, 'Sharp: record'); i += 1) press(r, 'Closer');
    press(r, 'Sharp: record');
    expect(screenText(r)).toMatch(/\d more readings? to go/);
  });

  it('can finish every plot practical through its own bench', () => {
    jest.useFakeTimers();
    for (const p of PLOT_PRACTICALS) {
      usePracticalStore.getState().reset();
      mockParams.id = p.id;
      const r = render(<PlotScreen />);
      const info = rigFor(p.id);
      for (let step = 0; step < plotRows(p).length - 1; step += 1) {
        if (info.mode === 'timed') {
          press(r, info.startLabel!);
          act(() => {
            jest.advanceTimersByTime(9000);
          });
          press(r, info.stopLabel!);
        } else if (info.mode === 'adjust') {
          const record = p.id === 'o-lens' ? 'Sharp: record' : 'Level: record';
          const move = p.id === 'o-lens' ? 'Closer' : 'In';
          for (let i = 0; i < 40 && !pressable(r, record); i += 1) press(r, move);
          press(r, record);
        } else press(r, p.next);
      }
      expect(usePracticalStore.getState().entries[0]).toMatchObject({ kind: 'plot' });
    }
  });
});

describe('test-tube analysis', () => {
  it('fills the results table as each observation is picked', () => {
    mockParams.id = 'o-flame';
    const r = render(<TestsScreen />);
    // The observations only come once the test is done.
    expect(pressable(r, 'A. Golden-yellow flame')).toBeUndefined();
    press(r, 'Hold it in the flame');
    press(r, 'A. Golden-yellow flame');
    expect(screenText(r)).toContain('Na⁺ present');
    press(r, 'K⁺');
    press(r, 'Hold it in the flame');
    press(r, 'A. Golden-yellow flame');
    expect(screenText(r)).toContain('INCORRECT');
    press(r, 'B. Lilac flame');
    expect(screenText(r)).toContain('K⁺ present');
    expect(screenText(r)).toContain('2 / 4 DONE');
    expect(usePracticalStore.getState().xpTotal).toBe(10);
  });

  it('has one right observation for every test, always among the options', () => {
    for (const p of TUBE_PRACTICALS) {
      for (const t of p.tests) {
        expect(t.correct).toBeGreaterThanOrEqual(0);
        expect(t.correct).toBeLessThan(t.options.length);
        expect(new Set(t.options).size).toBe(t.options.length);
      }
      mockParams.id = p.id;
      const r = render(<TestsScreen />);
      expect(screenText(r)).toContain(findPractical(p.id)!.title);
    }
  });
});

describe('test-tube steps', () => {
  it('adds the reagent a drop at a time, then in excess, before asking what was seen', () => {
    mockParams.id = 'o-cations';
    const r = render(<TestsScreen />);
    expect(pressable(r, 'Add in excess')).toBeUndefined();
    press(r, 'Add a drop');
    press(r, 'Add a drop');
    expect(screenText(r)).toContain('2 DROPS');
    expect(pressable(r, 'C. Light blue precipitate, insoluble in excess')).toBeUndefined();
    press(r, 'Add in excess');
    expect(pressable(r, 'Add a drop')).toBeUndefined();
    press(r, 'C. Light blue precipitate, insoluble in excess');
    expect(screenText(r)).toContain('Cu²⁺ present');
  });
});

describe('titration', () => {
  it('marks an end point early, good or overshot, and two trials within 0.10 cm³ as concordant', () => {
    expect(trialOutcome(23.95, 24.0)).toBe('early');
    expect(trialOutcome(24.05, 24.0)).toBe('good');
    expect(trialOutcome(24.15, 24.0)).toBe('over');
    expect(isConcordant(24.05, 24.15)).toBe(true);
    expect(isConcordant(24.05, 24.2)).toBe(false);
  });

  it('works out the answer from the mean titre', () => {
    expect(findTitration('a-redox')!.answer(24.0)).toContain('0.0960 mol dm⁻³');
    expect(findTitration('a-iodine')!.answer(24.0)).toContain('0.0480 mol dm⁻³');
    expect(findTitration('a-back')!.answer(21.3)).toMatch(/9\d\.\d % pure/);
  });

  it('gives a rough titre a little above the true one, and each trial its own end within a drop', () => {
    for (const tp of TITRATIONS) {
      const s = newSample(tp);
      expect(s.rough).toBeGreaterThan(s.titre);
      for (const e of s.ends) expect(Math.abs(e - s.titre)).toBeLessThanOrEqual(0.05 + 1e-9);
    }
  });

  it('opens each titration with its tip and its equation', () => {
    for (const tp of TITRATIONS) {
      mockParams.id = tp.id;
      const r = render(<TitrationScreen />);
      expect(screenText(r)).toContain(tp.equation);
      expect(screenText(r)).toContain('Mark end point');
    }
  });
});

describe('microscope and drawing', () => {
  it('warns against the coarse knob at ×40 and works out the magnification', () => {
    mockParams.id = 'o-onion';
    const r = render(<ScopeScreen />);
    press(r, '×40 objective');
    press(r, 'Coarse knob');
    press(r, 'Turn the coarse knob up');
    expect(screenText(r)).toContain('the coarse knob can drive the lens into the slide');
    press(r, 'Fine knob');
    expect(screenText(r)).toContain('BLURRY');
    for (let i = 0; i < 40 && !screenText(r).includes('SHARP'); i += 1) press(r, 'Turn the fine knob up');
    expect(screenText(r)).toContain('Sharp.');
    // The drawing rules are the student's own checklist.
    expect(screenText(r)).toContain(`0 OF ${findScope('o-onion')!.rules.length}`);
    press(r, findScope('o-onion')!.rules[0]);
    expect(screenText(r)).toContain(`1 OF ${findScope('o-onion')!.rules.length}`);
    expect(screenText(r)).toContain('50 ÷ 0.25 = ×200');
  });

  it('opens every microscope practical', () => {
    for (const sp of SCOPE_PRACTICALS) {
      mockParams.id = sp.id;
      const r = render(<ScopeScreen />);
      expect(screenText(r)).toContain(sp.calc.title);
    }
  });
});

describe('step by step', () => {
  it('opens the next step only after the quick check is right, and gives XP at the end', () => {
    const sp = findSteps('o-crystals')!;
    mockParams.id = sp.id;
    const r = render(<StepsScreen />);
    for (const s of sp.steps) {
      expect(screenText(r)).toContain(s.title);
      const right = s.opts[s.correct];
      pressStarting(r, `${['A', 'B', 'C'].find((l) => pressable(r, `${l}. ${right}`))}. ${right}`);
      press(r, s === sp.steps[sp.steps.length - 1] ? 'Finish' : 'Next step');
    }
    expect(screenText(r)).toContain('PRACTICAL DONE · +20 XP');
    expect(screenText(r)).toContain(sp.done.title);
  });

  it('opens every step-by-step practical', () => {
    for (const sp of STEPS_PRACTICALS) {
      mockParams.id = sp.id;
      const r = render(<StepsScreen />);
      expect(screenText(r)).toContain(sp.lead.line);
    }
  });
});

describe('the lab home', () => {
  it('lists the practicals by level, subject and engine, and opens one', () => {
    const r = render(<PracticalLab />);
    expect(screenText(r)).toContain('Form 5 Chemistry');
    expect(screenText(r)).toContain('Test-tube analysis');
    press(r, 'A Level, Upper Sixth');
    expect(screenText(r)).toContain('Upper Sixth Chemistry');
    // A practical opens its briefing first (its apparatus in 3D), and Start goes on to the engine.
    press(r, 'Redox: KMnO₄ into iron(II). Self-indicating: stop at the first pale pink. Apparatus in 3D.');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/practical/brief?id=a-redox');
  });

  it('briefs a practical with its apparatus in 3D, then starts it', () => {
    mockParams.id = 'a-redox';
    const r = render(<PracticalBrief />);
    const text = screenText(r);
    expect(text).toContain('Apparatus in 3D');
    expect(text).toContain('Burette and conical flask');
    expect(text).toContain('Pipette');
    expect(text).toContain('What you’ll do');
    press(r, 'Pipette, 25.0 cm³ bulb pipette. Open in 3D.');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/lab3d/pipette');
    press(r, 'Start the practical');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/practical/redox?id=a-redox');
    delete mockParams.id;
  });

  it('offers to pick up the practical opened last', () => {
    usePracticalStore.getState().markOpened('a-graticule', 'Looking at ×400, in focus.');
    const r = render(<PracticalLab />);
    expect(screenText(r)).toContain('Pick up where you left off');
    expect(screenText(r)).toContain('Eyepiece graticule');
    press(r, 'Continue');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/practical/scope?id=a-graticule');
  });
});
