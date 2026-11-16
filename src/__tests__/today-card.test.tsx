import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { TodayCard } from '@/components/home/TodayCard';
import { missionTasks } from '@/data/home';
import { dayKey } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
// Which cards are in the student's deck is decided by the deck builder (tested on its own): set it directly here. The schedule is real.
const mockDeck: string[] = [];
jest.mock('@/srs/deck', () => ({ revisionDeck: () => mockDeck.map((id) => ({ id })) }));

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
  mockDeck.length = 0;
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
  it('shows the day against its target, and opens the study time from its link', () => {
    useStudyLog.getState().setMinutes(dayKey(), 10);
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Today');
    expect(text).toContain('of 25 min');
    expect(text).toContain('15 min to go');
    press(r, (n) => textOf(n).includes('Study time'));
    expect(mockPush).toHaveBeenCalledWith('/study-time');
  });

  it('has no big button of its own: what to do next is the Up next card\'s job', () => {
    const r = render();
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'button')).toHaveLength(0);
    expect(textOf(r.root)).not.toContain('Keep studying');
  });

  it('counts the review cards that are due, and ignores cards not due yet', () => {
    mockDeck.push('a', 'b', 'c');
    useRevisionStore.setState({ cards: { a: card('2026-01-01'), b: card('2026-01-02'), c: card('2999-01-01') } });
    expect(textOf(render().root)).toContain('2 to review');
  });

  it('ignores schedules kept from another path: only cards Revise can open are counted', () => {
    mockDeck.push('a');
    useRevisionStore.setState({ cards: { a: card('2026-01-01'), old1: card('2026-01-01'), old2: card('2026-01-02') } });
    expect(textOf(render().root)).toContain('1 to review');
    mockDeck.length = 0;
    expect(textOf(render().root)).not.toContain('to review');
  });

  it('celebrates a met target', () => {
    useStudyLog.getState().setMinutes(dayKey(), 40);
    expect(textOf(render().root)).toContain("Today's goal met");
  });

  it('leaves the exam countdown to the greeting above it', () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 30);
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: dayKey(soon) });
    expect(textOf(render().root)).not.toContain('Exam in 30 days');
  });

  it('lists the day\'s quests with how many are done; an open quest starts, a finished one does not', () => {
    const onTask = jest.fn();
    const tasks = missionTasks({ xp: 50, questions: 4, lessons: 1 }, true, true, { streak: 3, goal: 10 });
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<TodayCard tasks={tasks} xpToday={50} onTask={onTask} />);
    });
    mounted.push(r);
    const text = textOf(r.root);
    expect(text).toContain('1 of 2 quests');
    expect(text).toContain('+50 XP');
    // The streak quest is not repeated here: the streak has its own place at the top of Home.
    expect(text).not.toContain('Keep your streak');
    expect(text).toContain('4 / 10');
    press(r, (n) => n.props.accessibilityLabel?.startsWith('Answer 10 practice questions'));
    expect(onTask).toHaveBeenCalledWith('questions');
    expect(r.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel?.startsWith('Complete 1 lesson'))).toHaveLength(0);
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
