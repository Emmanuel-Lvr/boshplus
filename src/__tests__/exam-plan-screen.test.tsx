import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import StudyPlanScreen from '@/app/study-plan';
import { TodayCard } from '@/components/home/TodayCard';
import { planItemLabel } from '@/lib/plan-labels';
import { dayKey } from '@/lib/progress';
import { nextItem } from '@/lib/exam-plan';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { getSubject } from '@/academic/subjects';
import { translate } from '@/i18n';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <><View>{header as never}</View><View>{children as never}</View></> };
});

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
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
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};
const setExam = (days: number | null) =>
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math', 'al-physics'], ...(days === null ? {} : { examDate: inDays(days) }) });

beforeEach(() => {
  mockPush.mockClear();
  wipeLocalAccountData();
  useStudyLog.getState().reset();
  useRevisionStore.getState().reset();
  useMistakesStore.setState({ items: {} });
  useUserStore.setState({ lessonsDone: [] });
  useSettingsStore.setState({ language: 'en' });
  setExam(70);
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('the plan from the real stores', () => {
  function Probe({ onPlan }: { onPlan: (p: ReturnType<typeof useExamPlan>) => void }) {
    onPlan(useExamPlan());
    return null;
  }
  const planNow = () => {
    let plan: ReturnType<typeof useExamPlan> = null;
    render(<Probe onPlan={(p) => (plan = p)} />);
    return plan as ReturnType<typeof useExamPlan>;
  };

  it('is there with an exam date and gone without one', () => {
    expect(planNow()).toMatchObject({ daysLeft: 70, phase: 'revision' });
    act(() => {
      setExam(null);
    });
    expect(planNow()).toBeNull();
  });
  it('plans the student\'s own subjects only', () => {
    const own = ['al-math', 'al-physics'].map((id) => getSubject(id)!.name);
    const subjects = new Set(planNow()!.weeks.flatMap((w) => w.days).flatMap((d) => d.items).map((i) => i.subject).filter((n): n is string => !!n));
    expect(subjects.size).toBeGreaterThan(0);
    for (const name of subjects) expect(own).toContain(name);
  });
  it('names real lessons, and moves on to the next one when a lesson is finished', () => {
    const first = planNow()!.today!.items.find((i) => i.kind === 'lesson');
    if (!first?.lessonId) return; // a path whose subjects have no lessons yet plans practice instead
    useUserStore.setState({ lessonsDone: [first.lessonId] });
    const after = planNow()!.today!.items.find((i) => i.kind === 'lesson' && i.subjectId === first.subjectId);
    expect(after?.lessonId).not.toBe(first.lessonId);
  });
  it('counts today\'s study so far', () => {
    useStudyLog.getState().setMinutes(dayKey(), 12);
    expect(planNow()!.today!.studied).toBe(12);
  });
  it('opens each kind of item in the right place', () => {
    expect(planItemHref({ kind: 'lesson', subjectId: 'x', subject: 'X', lessonId: 'l1', title: 'T', minutes: 20 })).toEqual({ pathname: '/lesson', params: { id: 'l1' } });
    expect(planItemHref({ kind: 'review', subjectId: null, subject: null, minutes: 10 })).toEqual({ pathname: '/revise' });
    expect(planItemHref({ kind: 'mistakes', subjectId: null, subject: null, minutes: 10 })).toEqual({ pathname: '/mistakes' });
    expect(planItemHref({ kind: 'paper', subjectId: 'x', subject: 'X', minutes: 60 })).toEqual({ pathname: '/(tabs)/past-questions' });
    expect(planItemHref({ kind: 'practice', subjectId: null, subject: null, minutes: 10 })).toEqual({ pathname: '/quiz' });
    expect(planItemHref({ kind: 'practice', subjectId: 'x', subject: 'X', minutes: 10 })).toEqual({ pathname: '/(tabs)/practice' });
    expect(planItemHref({ kind: 'exam', subjectId: null, subject: null, minutes: 0 })).toBeNull();
  });
  it('words every kind of item in both languages', () => {
    const kinds = ['lesson', 'practice', 'catchup', 'review', 'mistakes', 'paper', 'exam'] as const;
    for (const language of ['en', 'fr'] as const) {
      const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(language, key, vars);
      for (const kind of kinds) expect(planItemLabel({ kind, subjectId: 'x', subject: 'Maths', title: 'Limits', minutes: 10 }, t)).not.toMatch(/\{|plan\./);
    }
    expect(planItemLabel({ kind: 'practice', subjectId: null, subject: null, minutes: 10 }, (k, v) => translate('en', k, v))).toBe('Practice questions');
  });
});

describe('the study plan screen', () => {
  it('shows the countdown, the phase, today and the week', () => {
    const text = textOf(render(<StudyPlanScreen />).root);
    expect(text).toContain('70 days to your exam');
    expect(text).toContain('Revision phase');
    expect(text).toContain('Today');
    expect(text).toContain('Week 1 of');
    expect(text).toContain('Review cards');
    expect(text).toContain('The plan adapts');
  });
  it('starts the next thing on today\'s list', () => {
    const r = render(<StudyPlanScreen />);
    press(r, (n) => textOf(n).includes('Start'));
    expect(mockPush).toHaveBeenCalledTimes(1);
    const first = nextItem(
      (() => {
        let plan: ReturnType<typeof useExamPlan> = null;
        function P() {
          plan = useExamPlan();
          return null;
        }
        render(<P />);
        return (plan as ReturnType<typeof useExamPlan>)!.today;
      })(),
    )!;
    expect(mockPush.mock.calls[0][0]).toEqual(planItemHref(first));
  });
  it('says the day is done when today\'s study covers the plan', () => {
    useStudyLog.getState().setMinutes(dayKey(), 300);
    const text = textOf(render(<StudyPlanScreen />).root);
    expect(text).toContain("Today's plan is done");
  });
  it('turns the weeks with the arrows', () => {
    const r = render(<StudyPlanScreen />);
    expect(textOf(r.root)).toContain('Week 1 of');
    press(r, (n) => n.props.accessibilityLabel === 'Next week');
    expect(textOf(r.root)).toContain('Week 2 of');
    press(r, (n) => n.props.accessibilityLabel === 'Previous week');
    expect(textOf(r.root)).toContain('Week 1 of');
  });
  it('asks for an exam date when there is none, and goes to set it', () => {
    act(() => {
      setExam(null);
    });
    const r = render(<StudyPlanScreen />);
    expect(textOf(r.root)).toContain('Set your exam date');
    press(r, (n) => textOf(n).includes('Set exam date'));
    expect(mockPush).toHaveBeenCalledWith('/academic-profile');
  });
  it('is written in French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(render(<StudyPlanScreen />).root);
    expect(text).toContain('70 jours avant ton examen');
    expect(text).toContain("Plan d'étude");
  });
});

describe('the Today card with a plan', () => {
  it('starts the next item of today\'s plan', () => {
    const r = render(<TodayCard />);
    let plan: ReturnType<typeof useExamPlan> = null;
    function P() {
      plan = useExamPlan();
      return null;
    }
    render(<P />);
    const next = nextItem((plan as ReturnType<typeof useExamPlan>)!.today)!;
    const label = planItemLabel(next, (k, v) => translate('en', k, v));
    expect(textOf(r.root)).toContain(label);
    press(r, (n) => textOf(n).includes(label));
    expect(mockPush).toHaveBeenCalledWith(planItemHref(next));
  });
  it('links to the plan from its header', () => {
    const r = render(<TodayCard />);
    press(r, (n) => textOf(n).startsWith('Plan'));
    expect(mockPush).toHaveBeenCalledWith('/study-plan');
  });
  it('opens the plan once the day\'s plan is done', () => {
    useStudyLog.getState().setMinutes(dayKey(), 300);
    const r = render(<TodayCard />);
    press(r, (n) => textOf(n).includes('Goal met: see your week'));
    expect(mockPush).toHaveBeenCalledWith('/study-plan');
  });
  it('keeps the old button without an exam date', () => {
    act(() => {
      setExam(null);
    });
    const r = render(<TodayCard />);
    expect(textOf(r.root)).not.toContain('Plan');
    press(r, (n) => textOf(n).includes('Keep studying'));
    expect(mockPush).toHaveBeenCalledWith('/learn');
  });
});
