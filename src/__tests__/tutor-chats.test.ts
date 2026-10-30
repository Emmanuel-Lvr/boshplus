import { beforeEach, describe, expect, it } from '@jest/globals';

import { activeChatOf, chatTitle, KEEP_CHATS, migrateTutorState, threadOf, useTutorStore, type ChatMessage } from '@/store/tutor';

const get = () => useTutorStore.getState();
const PATH = 'GCE_AL';

describe('saved chats', () => {
  beforeEach(() => {
    useTutorStore.setState({ chats: {}, activeChat: {} });
  });

  it('starts a chat with the first message, titled after the question', () => {
    expect(threadOf(get(), PATH)).toEqual([]);
    get().add(PATH, { role: 'user', text: 'How do I factorise x² − 9?' });
    get().add(PATH, { role: 'assistant', text: 'Spot the difference of squares.' });
    expect(get().chats[PATH]).toHaveLength(1);
    expect(activeChatOf(get(), PATH)?.title).toBe('How do I factorise x² − 9?');
    expect(threadOf(get(), PATH).map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('keeps the old chat when a new one is started', () => {
    get().add(PATH, { role: 'user', text: 'First question' });
    get().newChat(PATH);
    expect(threadOf(get(), PATH)).toEqual([]);
    get().add(PATH, { role: 'user', text: 'Second question' });
    const titles = get().chats[PATH]!.map((c) => c.title);
    // Most recent first.
    expect(titles).toEqual(['Second question', 'First question']);
    expect(activeChatOf(get(), PATH)?.title).toBe('Second question');
  });

  it('reopens an earlier chat, and a new message moves it to the front', () => {
    get().add(PATH, { role: 'user', text: 'First question' });
    const first = get().chats[PATH]![0].id;
    get().newChat(PATH);
    get().add(PATH, { role: 'user', text: 'Second question' });
    get().openChat(PATH, first);
    expect(activeChatOf(get(), PATH)?.title).toBe('First question');
    get().add(PATH, { role: 'user', text: 'A follow-up' });
    expect(get().chats[PATH]!.map((c) => c.title)).toEqual(['First question', 'Second question']);
    expect(threadOf(get(), PATH)).toHaveLength(2);
  });

  it('renames a chat, ignoring an empty name', () => {
    get().add(PATH, { role: 'user', text: 'Something long and unclear' });
    const id = get().chats[PATH]![0].id;
    get().renameChat(PATH, id, '  Quadratics  revision ');
    expect(get().chats[PATH]![0].title).toBe('Quadratics revision');
    get().renameChat(PATH, id, '   ');
    expect(get().chats[PATH]![0].title).toBe('Quadratics revision');
  });

  it('deletes a chat; deleting the one being shown starts a new one', () => {
    get().add(PATH, { role: 'user', text: 'Keep me' });
    get().newChat(PATH);
    get().add(PATH, { role: 'user', text: 'Delete me' });
    const showing = get().activeChat[PATH]!;
    get().deleteChat(PATH, showing);
    expect(get().chats[PATH]!.map((c) => c.title)).toEqual(['Keep me']);
    expect(threadOf(get(), PATH)).toEqual([]);
  });

  it('removes a failed reply and rates a reply inside the chat it belongs to', () => {
    get().add(PATH, { role: 'user', text: 'Hello' });
    const reply = get().add(PATH, { role: 'assistant', text: 'Hi!' });
    get().rate(PATH, reply.id, 'up');
    expect(threadOf(get(), PATH).at(-1)?.rating).toBe('up');
    get().add(PATH, { role: 'assistant', text: 'Oops', error: true });
    get().dropTrailingError(PATH);
    expect(threadOf(get(), PATH).map((m) => m.text)).toEqual(['Hello', 'Hi!']);
  });

  it('keeps chats of different paths apart, and forgets the others when the path changes', () => {
    get().add('GCE_AL', { role: 'user', text: 'A level question' });
    get().add('GCE_OL', { role: 'user', text: 'O level question' });
    expect(threadOf(get(), 'GCE_AL')).toHaveLength(1);
    get().keepOnly('GCE_OL');
    expect(get().chats.GCE_AL).toBeUndefined();
    expect(threadOf(get(), 'GCE_OL')).toHaveLength(1);
    get().clearAll();
    expect(get().chats).toEqual({});
  });

  it('keeps only the most recent chats', () => {
    for (let i = 0; i < KEEP_CHATS + 5; i++) {
      get().newChat(PATH);
      get().add(PATH, { role: 'user', text: `Question ${i}` });
    }
    const chats = get().chats[PATH]!;
    expect(chats).toHaveLength(KEEP_CHATS);
    expect(chats[0].title).toBe(`Question ${KEEP_CHATS + 4}`);
  });
});

describe('chatTitle', () => {
  it('shortens a long question, and uses the question inside a prompt made by the app', () => {
    expect(chatTitle('  What   is the product rule?  ')).toBe('What is the product rule?');
    expect(chatTitle('x'.repeat(80))).toHaveLength(48);
    expect(chatTitle('I got this question wrong. Explain why.\n\nQuestion: Differentiate y = x³ ln x\nA) 4x³')).toBe('Differentiate y = x³ ln x');
  });
});

describe('migrateTutorState', () => {
  const msg = (role: 'user' | 'assistant', text: string, at: number): ChatMessage => ({ id: `${at}`, role, text, at });

  it('turns each path\'s single conversation into a saved chat that is still shown', () => {
    const old = { threads: { GCE_AL: [msg('user', 'Explain limits', 100), msg('assistant', 'Sure', 200)], GCE_OL: [] }, usage: { day: 'd', count: 3 }, practice: { day: 'd', count: 1 } };
    type Migrated = { chats: Record<string, { id: string; title: string; messages: unknown[] }[]>; activeChat: Record<string, string>; usage: unknown };
    const next = migrateTutorState(old, 0) as Migrated;
    expect(Object.keys(next.chats)).toEqual(['GCE_AL']);
    expect(next.chats.GCE_AL[0]).toMatchObject({ title: 'Explain limits', createdAt: 100, updatedAt: 200 });
    expect(next.chats.GCE_AL[0].messages).toHaveLength(2);
    expect(next.activeChat.GCE_AL).toBe(next.chats.GCE_AL[0].id);
    expect(next.usage).toEqual({ day: 'd', count: 3 });
  });

  it('leaves current data alone', () => {
    const current = { chats: {}, activeChat: {} };
    expect(migrateTutorState(current, 1)).toBe(current);
  });
});
