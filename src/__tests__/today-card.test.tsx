import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { TodayCard } from '@/components/home/TodayCard';
import { dayKey } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<TodayCard />);
  });
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};
const card = (due: string) => ({ due, interval: 1, ease: 2.5, reps: 1, lapses: 0, born: '2026-10-01', last: '2026-10-01' });

beforeEach(() => {
  mockPush.mockClear();
  useStudyLog.getState().reset();
  useRevisionStore.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('the Today card', () => {
  it('shows the day against its target and offers to keep studying', () => {
    useStudyLog.getState().setMinutes(dayKey(), 10);
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Today');
    expect(text).toContain('of 25 min');
    expect(text).toContain('15 min to go');
    press(r, (n) => textOf(n).includes('Keep studying'));
    expect(mockPush).toHaveBeenCalledWith('/learn');
  });

  it('puts due review cards first', () => {
    useRevisionStore.setState({ cards: { a: card('2026-01-01'), b: card('2026-01-02'), c: card('2999-01-01') } });
    const r = render();
    expect(textOf(r.root)).toContain('2 to review');
    press(r, (n) => textOf(n).includes('Review 2 cards'));
    expect(mockPush).toHaveBeenCalledWith('/revise');
  });

  it('says so with one card, and ignores cards not due yet', () => {
    useRevisionStore.setState({ cards: { a: card('2026-01-01'), c: card('2999-01-01') } });
    expect(textOf(render().root)).toContain('Review 1 card');
  });

  it('celebrates a met target and points to the week', () => {
    useStudyLog.getState().setMinutes(dayKey(), 40);
    const r = render();
    expect(textOf(r.root)).toContain("Today's goal met");
    press(r, (n) => textOf(n).includes('Goal met: see your week'));
    expect(mockPush).toHaveBeenCalledWith('/study-time');
  });

  it('shows the days left to the exam, when there is one', () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 30);
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: dayKey(soon) });
    expect(textOf(render().root)).toContain('Exam in 30 days');
  });

  it('sums up last week when there was one, and opens the study time screen from it', () => {
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);
    useStudyLog.getState().setMinutes(dayKey(lastWeek), 90);
    const r = render();
    expect(textOf(r.root)).toContain('Last week: 1h 30m');
    press(r, (n) => textOf(n).includes('Last week'));
    expect(mockPush).toHaveBeenCalledWith('/study-time');
  });

  it('is written in French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(render().root);
    expect(text).toContain("Aujourd'hui");
    expect(text).toContain('sur 25 min');
  });
});
