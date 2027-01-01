import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import TutorScreen from '@/app/tutor';
import { STRINGS } from '@/i18n/strings';
import { useAcademicStore } from '@/store/academic';
import { useSavedCards } from '@/store/savedCards';
import { useSettingsStore } from '@/store/settings';
import { threadOf, useTutorStore } from '@/store/tutor';
import { useTopicPractice } from '@/store/topicPractice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('@/components/smartscan/LatexView', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { LatexView: ({ label }: { label: string }) => createElement(Text, null, `KATEX: ${label}`) };
});
jest.mock('@/hooks/use-voice-input', () => ({ useVoiceInput: () => ({ state: 'idle', toggle: jest.fn(), cancel: jest.fn(), getLevel: () => 0 }) }));
jest.mock('@/hooks/use-keyboard-height', () => ({ useKeyboardHeight: () => 0 }));
jest.mock('@/lib/useStudyTimer', () => ({ useStudyTimer: () => undefined }));
jest.mock('@/lib/consent', () => ({ ensureAiConsent: async () => true }));
jest.mock('@/lib/speech', () => ({ stopSpeaking: jest.fn(), speak: jest.fn(), prefetchSpeech: jest.fn() }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() } }));

type StreamOptions = { onStatus?: (s: string) => void; onText?: (t: string) => void; signal?: AbortSignal; focus?: string; mode?: string };
const mockStream = jest.fn<(profile: unknown, thread: unknown, language: unknown, options: StreamOptions) => Promise<unknown>>();
const mockCard = jest.fn<(...a: unknown[]) => Promise<unknown>>();
jest.mock('@/lib/tutor', () => {
  const actual = jest.requireActual<typeof import('@/lib/tutor')>('@/lib/tutor');
  return { ...actual, streamTutor: (...a: Parameters<typeof mockStream>) => mockStream(...a), makeCard: (...a: unknown[]) => mockCard(...a) };
});

const texts = (root: ReactTestInstance) =>
  root
    .findAll((n) => typeof n.props.children === 'string' || (Array.isArray(n.props.children) && n.props.children.every((c: unknown) => typeof c === 'string' || typeof c === 'number')))
    .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children));
const has = (root: ReactTestInstance, s: string) => texts(root).some((t) => t.includes(s));
const press = async (root: ReactTestInstance, label: string) => {
  const hit = root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || texts(n).some((t) => t === label)));
  if (!hit.length) throw new Error(`nothing to press called "${label}"`);
  await act(async () => hit[hit.length - 1].props.onPress());
};
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => undefined);
};

let tree: ReactTestRenderer | null = null;
async function render() {
  await act(async () => {
    tree = create(<TutorScreen />);
  });
  await flush();
  return tree!.root;
}

beforeEach(() => {
  mockStream.mockReset();
  mockCard.mockReset();
  mockPush.mockReset();
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math', 'al-physics'], examDate: '2099-06-01' }, epoch: 1 });
  useTutorStore.setState({ chats: {}, activeChat: {}, nextOptions: {} });
  useSavedCards.setState({ cards: {} });
  useTopicPractice.setState({ history: { 'al-math|integration': { title: 'Integration', subjectId: 'al-math', subjectName: 'Mathematics', best: 2, total: 5, last: 2, attempts: 1, at: 1 } } });
  useSettingsStore.setState({ language: 'en', tutorMode: 'guided', aiConsent: true });
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
});

describe('the tutor home', () => {
  it("shows the exam countdown, today’s mission from real practice, and the student’s subjects", async () => {
    const root = await render();
    expect(has(root, 'days to your GCE A/L exam')).toBe(true);
    expect(has(root, "TODAY'S MISSION")).toBe(true);
    expect(has(root, 'Integration')).toBe(true);
    // The reason is shown from the start, and can be hidden.
    expect(has(root, '2 out of 5')).toBe(true);
    await press(root, 'Hide');
    expect(has(root, '2 out of 5')).toBe(false);
    await press(root, 'Why this?');
    expect(has(root, '2 out of 5')).toBe(true);
    // One calm home: no subject tiles (the subject chip changes subject); a teaching switch and starters that fill the box.
    expect(has(root, 'Your subjects')).toBe(false);
    expect(has(root, 'Explain')).toBe(true);
    expect(has(root, 'Guide me')).toBe(true);
    await press(root, 'Quiz me. 5 quick questions');
    expect(root.findAll((n) => n.props.accessibilityLabel === 'Your question' && typeof n.props.value === 'string' && n.props.value.startsWith('Quiz me with 5 quick')).length).toBeGreaterThan(0);
    await press(root, 'Something else');
    expect(has(root, "TODAY'S LEARNING MISSION")).toBe(false);
  });

  it('switches how Ollie teaches from the home', async () => {
    const root = await render();
    await press(root, 'Explain. Ollie explains it clearly, start to finish.');
    expect(useTutorStore.getState().nextOptions.GCE_AL?.mode).toBe('direct');
  });
});

describe('asking Ollie', () => {
  it('streams the answer with real statuses, then shows it with its actions', async () => {
    let finish!: (v: unknown) => void;
    let write!: (t: string) => void;
    mockStream.mockImplementation(async (_p, _t, _l, o) => {
      o.onStatus?.('reading');
      o.onStatus?.('syllabus');
      write = (t) => o.onText?.(t);
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const root = await render();
    await press(root, 'Study this topic');
    await flush();
    expect(mockStream.mock.calls[0][3]).toMatchObject({ focus: 'al-math', mode: 'guided' });
    // Before any words arrive: what Ollie is really doing, as stages (the ones he has been through, then the one he is in).
    expect(has(root, 'Reading your question')).toBe(true);
    expect(has(root, 'Checking your')).toBe(true);
    expect(has(root, 'Writing')).toBe(true);
    // Once words arrive, the stages give way to the answer under a small "Ollie · Writing" line.
    await act(async () => write('The derivative is '));
    await flush();
    expect(has(root, 'The derivative is')).toBe(true);
    expect(has(root, 'Reading your question')).toBe(false);
    expect(has(root, 'Writing')).toBe(true);
    await act(async () => finish({ reply: 'The derivative of $x^3$ is $3x^2$.', followUps: ['Why times 3?'], stopped: false }));
    await flush();
    expect(has(root, 'KATEX:')).toBe(true);
    expect(has(root, 'Why times 3?')).toBe(true);
    expect(has(root, 'Explain simpler')).toBe(true);
    expect(has(root, 'Short summary')).toBe(false);
    expect(threadOf(useTutorStore.getState(), 'GCE_AL').map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('saves an answer as a revision card for the chat’s subject', async () => {
    mockStream.mockResolvedValue({ reply: 'The power rule: $nx^{n-1}$.', followUps: [], stopped: false });
    mockCard.mockResolvedValue({ kind: 'formula', front: 'Power rule', back: '$nx^{n-1}$', topic: 'Derivatives' });
    const root = await render();
    await press(root, 'Study this topic');
    await flush();
    await press(root, 'Save as a revision card');
    await flush();
    expect(useSavedCards.getState().cards.GCE_AL).toEqual([expect.objectContaining({ front: 'Power rule', subjectId: 'al-math', subjectName: 'Pure Mathematics with Mechanics' })]);
    expect(root.findAll((n) => n.props.accessibilityLabel === 'Saved to revision cards').length).toBeGreaterThan(0);
  });

  it('keeps what had arrived when the student stops, and offers to continue', async () => {
    mockStream.mockImplementation(async (_p, _t, _l, o) => {
      o.onText?.('Half of it');
      return new Promise((resolve) => o.signal?.addEventListener('abort', () => resolve({ reply: 'Half of it', followUps: [], stopped: true })));
    });
    const root = await render();
    await press(root, 'Study this topic');
    await flush();
    await press(root, 'Stop');
    await flush();
    expect(threadOf(useTutorStore.getState(), 'GCE_AL').at(-1)).toMatchObject({ text: 'Half of it', stopped: true });
    expect(has(root, 'Stopped. What’s here so far stays.')).toBe(true);
    expect(has(root, 'Finish it')).toBe(true);
  });

  it('says plainly when the phone is offline, and lets the question be edited', async () => {
    const { TutorStreamError } = jest.requireActual<typeof import('@/lib/tutor')>('@/lib/tutor');
    mockStream.mockRejectedValue(new TutorStreamError('offline', "I can’t reach my books.", ''));
    const root = await render();
    await press(root, 'Study this topic');
    await flush();
    expect(has(root, "You’re offline")).toBe(true);
    await press(root, 'Edit question');
    expect(threadOf(useTutorStore.getState(), 'GCE_AL')).toEqual([]);
    const box = root.find((n) => n.props.accessibilityLabel === 'Your question' && typeof n.props.onChangeText === 'function');
    expect(box.props.value).toContain('Teach me Integration');
  });

  it('switches subject in a chat with answers by asking whether to start a new chat', async () => {
    mockStream.mockResolvedValue({ reply: 'An answer.', followUps: [], stopped: false });
    const root = await render();
    await press(root, 'Study this topic');
    await flush();
    // Once a chat has started, the subject and style are the header’s button (the chips are only on the empty home).
    await press(root, 'Professor Ollie. Subject: Pure Mathematics with Mechanics. Teaching style: Guided. Change');
    await press(root, 'Physics');
    expect(has(root, 'This chat is about something else.')).toBe(true);
    await press(root, 'Start a new Physics chat');
    const s = useTutorStore.getState();
    expect(threadOf(s, 'GCE_AL')).toEqual([]);
    expect(s.nextOptions.GCE_AL).toMatchObject({ subject: 'al-physics' });
    expect(s.chats.GCE_AL).toHaveLength(1);
  });
});

describe('the redesigned lesson screen', () => {
  it('offers the next step as chips under a finished answer, each a real question', async () => {
    mockStream.mockResolvedValue({ reply: 'An answer.', followUps: [], stopped: false });
    const root = await render();
    await press(root, 'Study this topic');
    await flush();
    await press(root, 'Quiz me harder');
    await flush();
    const asked = mockStream.mock.calls.at(-1)?.[1] as { role: string; text: string }[];
    expect(asked.at(-1)?.text).toBe('Quiz me with a harder question on this. Wait for my answer.');
  });

  it('pins a lesson part above the box with Ask about this, and the question names it', async () => {
    const store = useTutorStore.getState();
    store.add('GCE_AL', { role: 'user', text: 'Teach me induction' });
    store.add('GCE_AL', {
      role: 'assistant',
      text: 'The idea.\n\n[[ollie:b1]]',
      blocks: [{ id: 'b1', kind: 'diagram', name: 'induction' }],
      plan: [
        { kind: 'text', label: 'The idea' },
        { kind: 'diagram', label: 'The set-up' },
      ],
    });
    mockStream.mockResolvedValue({ reply: 'Because the flux changes.', followUps: [], stopped: false });
    const root = await render();
    expect(has(root, 'YOUR LESSON · STANDARD')).toBe(true);
    await press(root, 'Ask about this diagram');
    expect(has(root, 'About the diagram: electromagnetic induction')).toBe(true);
    const box = root.find((n) => n.props.accessibilityLabel === 'Your question' && typeof n.props.onChangeText === 'function');
    await act(async () => box.props.onChangeText('Why does it swing both ways?'));
    await press(root, 'Send');
    await flush();
    const asked = mockStream.mock.calls.at(-1)?.[1] as { role: string; text: string }[];
    expect(asked.at(-1)?.text).toBe('About the diagram: electromagnetic induction in your lesson: Why does it swing both ways?');
    // The pin is gone once the question is sent.
    expect(root.findAll((n) => n.props.accessibilityLabel === 'Stop asking about this part')).toHaveLength(0);
  });

  it('writes the lesson again at another level from the level switch', async () => {
    const store = useTutorStore.getState();
    store.add('GCE_AL', { role: 'user', text: 'Teach me induction' });
    store.add('GCE_AL', { role: 'assistant', text: 'The idea.\n\n[[ollie:b1]]', blocks: [{ id: 'b1', kind: 'callout', tone: 'tip', text: 'A tip' }], plan: [{ kind: 'callout', label: 'Tip' }] });
    mockStream.mockResolvedValue({ reply: 'Simpler idea.', followUps: [], stopped: false });
    const root = await render();
    await press(root, 'Write this lesson again at Simpler level');
    await flush();
    expect(mockStream.mock.calls.at(-1)?.[3]).toMatchObject({ level: 'simpler' });
    expect(threadOf(useTutorStore.getState(), 'GCE_AL').map((m) => m.text)).toEqual(['Teach me induction', 'Simpler idea.']);
  });
});

describe('in French', () => {
  /** Every word on the screen, and every label a screen reader says. */
  const said = (root: ReactTestInstance) => root.findAll(() => true).flatMap((n) => [n.props.accessibilityLabel, n.props.placeholder, n.props.children].flat()).filter((v): v is string => typeof v === 'string');
  const english = (root: ReactTestInstance) => {
    const ids = (Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[]).filter((k) => k.startsWith('tc.') && STRINGS.en[k] !== STRINGS.fr[k]);
    const words = new Set<string>(ids.map((k) => STRINGS.en[k]));
    return said(root).filter((w) => words.has(w));
  };

  it('leaves no English label on the home, or around an answer', async () => {
    useSettingsStore.setState({ language: 'fr' });
    mockStream.mockResolvedValue({ reply: 'La règle : $nx^{n-1}$.', followUps: ['Pourquoi ?'], stopped: false });
    const root = await render();
    expect(english(root)).toEqual([]);
    await press(root, STRINGS.fr['tc.mi.goA11y']);
    await flush();
    expect(has(root, 'KATEX:')).toBe(true);
    expect(english(root)).toEqual([]);
  });
});
