import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import Circuit from '@/app/study-tools/practical/circuit';
import EndPoint from '@/app/study-tools/practical/endpoint';
import PracticalLab from '@/app/study-tools/practical/index';
import Notebook from '@/app/study-tools/practical/notebook';
import Qualitative from '@/app/study-tools/practical/qualitative';
import Reading from '@/app/study-tools/practical/reading';
import Titration from '@/app/study-tools/practical/titration';
import Uncertainty from '@/app/study-tools/practical/uncertainty';
import { usePracticalStore } from '@/lab/store';
import { useUserStore } from '@/store/user';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(async () => ({ uri: 'file:///notebook.pdf' })) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));

const mounted: ReactTestRenderer[] = [];
const render = (element: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(element);
  });
  mounted.push(r);
  return r;
};
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const pressable = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || (n.props.accessibilityLabel === undefined && textOf(n) === label)))[0];
const press = (r: ReactTestRenderer, label: string, times = 1) => {
  for (let i = 0; i < times; i += 1) {
    const node = pressable(r, label);
    if (!node) throw new Error(`nothing to press labelled "${label}"`);
    act(() => {
      node.props.onPress();
    });
  }
};
const type = (r: ReactTestRenderer, label: string, value: string) => {
  const node = r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0];
  if (!node) throw new Error(`no field labelled "${label}"`);
  act(() => {
    node.props.onChangeText(value);
  });
};

beforeEach(() => {
  // Math.random = 0.5: the flask needs 24.00 cm³ and the burette is refilled to 0.75 every time.
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
  usePracticalStore.getState().reset();
  useUserStore.setState({ totalXp: 0 });
  mockPush.mockClear();
});
afterEach(() => {
  act(() => {
    mounted.splice(0).forEach((r) => r.unmount());
  });
  jest.restoreAllMocks();
});

describe('Practical Lab screens', () => {
  it('shows the lab home with the challenge, skills and Chemistry practicals', () => {
    const r = render(<PracticalLab />);
    const text = screenText(r);
    expect(text).toContain('Hit the titration end point within one drop');
    expect(text).toContain('Your practical skills');
    expect(text).toContain('Full titration');
    press(r, 'Full titration. Bench to marking · 25 min');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/practical/titration');
  });

  it('runs a whole titration and Ollie marks it 11/11', () => {
    const r = render(<Titration />);
    // Set-up: one wrong answer is explained, then the right ones.
    press(r, 'Distilled water only');
    expect(screenText(r)).toContain('dilute the acid');
    press(r, 'The hydrochloric acid');
    press(r, 'Next step');
    press(r, 'A 25.0 cm³ volumetric pipette');
    press(r, 'Next step');
    press(r, '2 or 3 drops');
    press(r, 'Next step');
    expect(screenText(r)).toContain('Step 4 of 7');

    for (let i = 0; i < 4; i += 1) {
      type(r, 'Initial burette reading in cubic centimetres', '0.75');
      press(r, 'Record the initial reading');
      press(r, '+1.00 cm³', 23);
      press(r, 'Stop: it is colourless');
      expect(screenText(r)).toContain('still pink');
      press(r, '+1.00 cm³');
      press(r, 'Stop: it is colourless');
      type(r, 'Final burette reading in cubic centimetres', '24.75');
      press(r, 'Record the final reading');
    }
    expect(screenText(r)).toContain('Choose two precautions');
    press(r, 'Place a white tile under the flask to see the colour change');
    press(r, 'Add the acid drop by drop near the end point');
    press(r, 'Next: results table');

    press(r, 'Titre 1: 24.00 cubic centimetres. Not used');
    press(r, 'Titre 2: 24.00 cubic centimetres. Not used');
    press(r, 'Titre 3: 24.00 cubic centimetres. Not used');
    type(r, 'Mean titre in cubic centimetres', '24.00');
    press(r, 'Next: calculate');
    type(r, 'Moles of hydrochloric acid', '2.400e-3');
    type(r, 'Moles of sodium hydroxide', '0.002400');
    type(r, 'Concentration of sodium hydroxide in moles per cubic decimetre', '0.0960');
    press(r, 'Hand in to Ollie');

    const text = screenText(r);
    expect(text).toContain('/ 11');
    expect(text).toContain('Full marks');
    const entry = usePracticalStore.getState().entries[0];
    expect(entry).toMatchObject({ kind: 'titration', score: 11, max: 11, summary: 'mean titre 24.00 cm³' });
    expect(usePracticalStore.getState().lastTitre).toBe(24);
    expect(useUserStore.getState().totalXp).toBe(36);
  });

  it('trains the end point and gives the daily challenge once', () => {
    const r = render(<EndPoint />);
    press(r, '+1.00 cm³', 24);
    press(r, 'Stop and record');
    expect(screenText(r)).toContain('Perfect end point: 24.00 cm³');
    expect(useUserStore.getState().totalXp).toBe(50);
    press(r, 'Refill');
    press(r, '+1.00 cm³', 24);
    press(r, 'Stop and record');
    expect(useUserStore.getState().totalXp).toBe(60);
  });

  it('drills burette readings', () => {
    const r = render(<Reading />);
    expect(screenText(r)).toContain('What is the final burette reading');
    // 0.5 gives a reading of 24.50 on a burette window from 24.0.
    press(r, '24.50 cm³');
    expect(screenText(r)).toContain('Exactly right!');
    expect(usePracticalStore.getState().skills.reading).toEqual([1]);
  });

  it('finds the hidden ion and records it in the notebook', () => {
    const r = render(<Qualitative />);
    expect(screenText(r)).toContain('Solution X is');
    // With Math.random = 0.5 the unknown is the third ion: copper(II).
    press(r, 'NaOH(aq), a few drops');
    press(r, 'Pale blue precipitate');
    press(r, 'copper(II)');
    expect(screenText(r)).toContain('Correct: copper(II)');
    expect(usePracticalStore.getState().entries[0]).toMatchObject({ kind: 'qualitative', summary: 'X was Cu²⁺', score: 3 });
  });

  it('builds the circuit and checks R', () => {
    const r = render(<Circuit />);
    press(r, 'Spot across R: empty. Tap to change');
    press(r, 'Spot across R: ammeter. Tap to change');
    press(r, 'Spot in the main loop: empty. Tap to change');
    press(r, 'Switch on and check');
    expect(screenText(r)).toContain('Correct! Now read the meters');
    const text = screenText(r);
    const [, amps] = /A: ([\d.]+) A/.exec(text)!;
    const [, volts] = /V: ([\d.]+) V/.exec(text)!;
    type(r, 'Resistance of R in ohms', (Number(volts) / Number(amps)).toPrecision(2));
    press(r, 'Check R');
    expect(screenText(r)).toContain('4/4 marks');
  });

  it('works out uncertainty and runs the drill', () => {
    const r = render(<Uncertainty />);
    expect(screenText(r)).toContain('0.65%');
    expect(screenText(r)).toContain('0.0965 ± 0.0006');
    press(r, 'Practise 5 uncertainty questions');
    expect(screenText(r)).toContain('Question 1');
  });

  it('lists notebook entries and shares them as a PDF', async () => {
    usePracticalStore.getState().addEntry({ kind: 'circuit', title: 'Resistance of a resistor', subject: 'physics', score: 4, max: 4, summary: 'R = 6.0 Ω', details: [] });
    const r = render(<Notebook />);
    expect(screenText(r)).toContain('Resistance of a resistor');
    const share = pressable(r, 'Share with my teacher (PDF)');
    await act(async () => {
      await share.props.onPress();
    });
    const sharing = jest.requireMock('expo-sharing') as { shareAsync: jest.Mock };
    expect(sharing.shareAsync).toHaveBeenCalled();
  });
});
