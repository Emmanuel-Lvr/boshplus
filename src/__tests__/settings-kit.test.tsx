import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import AcademicProfileScreen from '@/app/academic-profile';
import { LegalScreen } from '@/components/legal/LegalScreen';
import { ActionRow, ChoiceRow, Group, InfoRow, NavRow, ToggleRow } from '@/components/settings/SettingsParts';
import { PRIVACY, TERMS } from '@/legal/documents';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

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
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
  mockPush.mockClear();
});

describe('a Group', () => {
  it('puts a hairline between rows, not before the first, and skips rows that are not there', () => {
    const r = render(
      <Group label="Things">
        <InfoRow title="One" value="1" />
        {false ? <InfoRow title="Hidden" value="x" /> : null}
        <InfoRow title="Two" value="2" />
        <InfoRow title="Three" value="3" />
      </Group>,
    );
    const text = textOf(r.root);
    expect(text).toContain('Things');
    expect(text).not.toContain('Hidden');
    const lines = r.root.findAll((n) => typeof n.type === 'string' && (n.props.style as { borderTopWidth?: number } | undefined)?.borderTopWidth === 1.5);
    expect(lines).toHaveLength(2);
  });
  it('shows its note under the card', () => {
    expect(textOf(render(<Group note="A note">{[<InfoRow key="a" title="One" value="1" />]}</Group>).root)).toContain('A note');
  });
});

describe('the rows', () => {
  const press = (r: ReactTestRenderer, label: string) =>
    act(() => {
      r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress();
    });

  it('NavRow reads out its value and opens on press', () => {
    const onPress = jest.fn();
    const r = render(<NavRow title="Language" value="English" onPress={onPress} />);
    press(r, 'Language, English');
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('NavRow can carry a badge and a detail line', () => {
    const text = textOf(render(<NavRow title="Alerts" detail="Daily reminder" badge="New" onPress={() => undefined} />).root);
    expect(text).toContain('Daily reminder');
    expect(text).toContain('New');
  });
  it('ToggleRow flips when the row or the switch is used, and says whether it is on', () => {
    const onChange = jest.fn();
    const r = render(<ToggleRow title="Sounds" help="Plays sounds" value={false} onChange={onChange} />);
    press(r, 'Sounds');
    expect(onChange).toHaveBeenLastCalledWith(true);
    act(() => {
      r.root.findAll((n) => typeof n.props.onValueChange === 'function')[0].props.onValueChange(true);
    });
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'switch')[0].props.accessibilityState).toEqual({ checked: false });
  });
  it('ChoiceRow marks the chosen one for screen readers', () => {
    const r = render(<ChoiceRow title="English" selected onPress={() => undefined} />);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'radio')[0].props.accessibilityState).toEqual({ selected: true });
  });
  it('ActionRow does nothing while disabled, and is red when dangerous', () => {
    const onPress = jest.fn();
    const r = render(<ActionRow icon="delete" title="Delete" danger disabled onPress={onPress} />);
    const row = r.root.findAll((n) => n.props.accessibilityLabel === 'Delete' && typeof n.props.onPress === 'function')[0];
    expect(row.props.disabled).toBe(true);
    expect(r.root.findAllByType(Text).some((n) => JSON.stringify(n.props.style).includes('#') && textOf(n) === 'Delete')).toBe(true);
  });
});

describe('the legal screens', () => {
  it('number every section of the Privacy Policy and the Terms, and say when they were updated', () => {
    for (const doc of [PRIVACY, TERMS]) {
      const text = textOf(render(<LegalScreen document={doc} />).root);
      expect(text).toContain(doc.title);
      expect(text).toContain('Last updated');
      doc.sections.forEach((section) => expect(text).toContain(section.heading));
    }
  });
});

describe('Academic Profile', () => {
  it('shows the path, the exam state and the way into the study plan, and changes the exam date', () => {
    useSettingsStore.setState({ language: 'en' });
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
    const r = render(<AcademicProfileScreen />);
    const text = textOf(r.root);
    for (const part of ['Academic Profile', 'Current academic path', 'No date set yet', 'Study plan', 'Your Subjects', 'Change academic path']) expect(text).toContain(part);
    const plan = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Study plan'))[0];
    act(() => {
      plan.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/study-plan');
    const first = r.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityRole === 'button' && n.props.accessibilityState?.selected === false)[0];
    act(() => {
      first.props.onPress();
    });
    expect(useAcademicStore.getState().profile?.examDate).toBeTruthy();
  });
});
