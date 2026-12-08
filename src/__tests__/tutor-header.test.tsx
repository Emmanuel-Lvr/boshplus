import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { TutorHeader } from '@/components/tutor/TutorHeader';
import { useSettingsStore } from '@/store/settings';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: () => mockCanGoBack }) }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { __esModule: true, default: { View }, FadeIn: { duration: () => undefined } };
});

const mounted: ReactTestRenderer[] = [];
const render = (props: Partial<React.ComponentProps<typeof TutorHeader>> = {}) => {
  const onHistory = jest.fn();
  const onNewChat = jest.fn();
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(<TutorHeader subtitle="GCE A/L · Physics" typing={false} hasHistory canStartNew onHistory={onHistory} onNewChat={onNewChat} {...props} />);
  });
  mounted.push(renderer);
  const labelled = (label: string) => renderer.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');
  return { renderer, onHistory, onNewChat, labelled, text: () => JSON.stringify(renderer.toJSON()) };
};

describe('TutorHeader', () => {
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
    useSettingsStore.setState({ language: 'en' });
  });

  it("shows Professor Ollie's name and what he is working on", () => {
    const { text } = render();
    expect(text()).toContain('Professor Ollie');
    expect(text()).toContain('GCE A/L · Physics');
    expect(text()).not.toContain('Typing');
  });

  it('says he is typing while he answers, in place of the subject line', () => {
    const { text } = render({ typing: true });
    expect(text()).toContain('Typing…');
    expect(text()).not.toContain('GCE A/L · Physics');
  });

  it('only shows History and New chat when there is something to open or start over from', () => {
    const none = render({ hasHistory: false, canStartNew: false });
    expect(none.labelled('Chat history')).toHaveLength(0);
    expect(none.labelled('New chat')).toHaveLength(0);

    const both = render();
    expect(both.labelled('Chat history').length).toBeGreaterThan(0);
    expect(both.labelled('New chat').length).toBeGreaterThan(0);
  });

  it('runs the right action for each button, and goes back', () => {
    const { labelled, onHistory, onNewChat } = render();
    act(() => labelled('Chat history')[0].props.onPress());
    act(() => labelled('New chat')[0].props.onPress());
    act(() => labelled('Go back')[0].props.onPress());
    expect(onHistory).toHaveBeenCalledTimes(1);
    expect(onNewChat).toHaveBeenCalledTimes(1);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('goes Home when there is nothing to go back to (opened from the widget or a notification)', () => {
    mockCanGoBack = false;
    mockBack.mockClear();
    const { labelled } = render();
    act(() => labelled('Go back')[0].props.onPress());
    expect(mockBack).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/');
    mockCanGoBack = true;
  });

  it('speaks French when the app is in French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const { text, labelled } = render({ typing: true });
    expect(text()).toContain('Professeur Ollie');
    expect(text()).toContain('Ollie écrit…');
    expect(labelled('Retour').length).toBeGreaterThan(0);
  });
});
