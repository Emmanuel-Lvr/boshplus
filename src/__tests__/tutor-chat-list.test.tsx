import { describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance } from 'react-test-renderer';

import { ChatList } from '@/components/tutor/ChatList';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/components/ollie/AnimatedOllie', () => ({ AnimatedOllie: () => null }));

const chat = { id: 'c1', title: 'Differentiating', createdAt: Date.now(), updatedAt: Date.now(), messages: [{ id: 'm', role: 'user' as const, text: 'Hi', at: Date.now() }] };
const texts = (n: ReactTestInstance): string => n.children.map((c) => (typeof c === 'string' ? c : texts(c))).join('');

describe('the chat list menu', () => {
  it('opens as a menu with no text field, so the keyboard does not appear when the student only wants to delete', () => {
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(<ChatList chats={[chat]} activeId={null} onOpen={jest.fn()} onRename={jest.fn()} onDelete={jest.fn()} onNew={jest.fn()} />);
    });
    act(() => {
      r.root.findAll((n) => n.props.accessibilityLabel === 'Rename or delete Differentiating' && typeof n.props.onPress === 'function')[0].props.onPress();
    });
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Chat name')).toHaveLength(0);
    expect(r.root.findAll((n) => typeof n.props.onPress === 'function' && texts(n).includes('Delete chat')).length).toBeGreaterThan(0);
  });

  it('shows the name field, focused, only after Rename is chosen', () => {
    const onRename = jest.fn();
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(<ChatList chats={[chat]} activeId={null} onOpen={jest.fn()} onRename={onRename} onDelete={jest.fn()} onNew={jest.fn()} />);
    });
    act(() => {
      r.root.findAll((n) => n.props.accessibilityLabel === 'Rename or delete Differentiating' && typeof n.props.onPress === 'function')[0].props.onPress();
    });
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && texts(n).includes('Rename')).at(-1)!.props.onPress();
    });
    const field = r.root.findAll((n) => n.props.accessibilityLabel === 'Chat name' && typeof n.props.onChangeText === 'function')[0];
    expect(field.props.autoFocus).toBe(true);
    act(() => field.props.onChangeText('Power rule'));
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && texts(n).includes('Save')).at(-1)!.props.onPress();
    });
    expect(onRename).toHaveBeenCalledWith('c1', 'Power rule');
  });
});
