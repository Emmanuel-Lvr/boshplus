import type { PlanItem, TutorBlock } from '@/lib/tutor-blocks';
import { appStorage } from './storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic';
import { dayKey } from '@/lib/progress';

/** One saved conversation with Professor Ollie. */
export interface Chat {
  id: string;
  /** What the first question was about (the student can rename it). */
  title: string;
  createdAt: number;
  /** When the last message was added: the history lists the most recent first. */
  updatedAt: number;
  messages: ChatMessage[];
  /** The subject this chat is about (a subject id of the student's profile), when one was chosen. */
  subject?: string;
  /** How Ollie answers in this chat; the Settings default when not set. */
  mode?: TutorMode;
  /** Simpler, the student's own level, or a challenge. */
  level?: TutorLevel;
  /** The lesson this chat was opened from: Ollie reads its notes first. */
  lessonId?: string;
}

export type TutorMode = 'guided' | 'direct';
export type TutorLevel = 'simpler' | 'standard' | 'challenge';
/** A chat's subject, teaching style and level: set on the chat, or kept for the next one when none is open. */
export type ChatOptions = Pick<Chat, 'subject' | 'mode' | 'level' | 'lessonId'>;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Epoch milliseconds. */
  at: number;
  /** A failed request shown in the chat. Never sent back to the tutor as history. */
  error?: boolean;
  /** The student's verdict on a reply, kept on the phone. */
  rating?: 'up' | 'down';
  /** What was wrong with a reply rated down, when the student said. */
  reason?: string;
  /** The student stopped this answer part-way: the text is what had arrived. */
  stopped?: boolean;
  /** Questions Professor Ollie suggested the student might ask next about this reply. */
  followUps?: string[];
  /** Lesson blocks drawn inside the reply; `text` carries a placeholder line where each sits (src/lib/tutor-blocks.ts). */
  blocks?: TutorBlock[];
  /** The lesson's outline, as Ollie announced it. */
  plan?: PlanItem[];
  /** What the student did with each block (a quiz answered, cards saved), so the chat shows it again when reopened. */
  blockState?: Record<string, BlockState>;
}

/** The student's progress in one block. */
export interface BlockState {
  /** Quiz: the option picked last, and whether it was right. */
  picked?: number;
  right?: boolean;
  /** Quiz: how many times the student checked an answer. */
  tries?: number;
  /** Cards: saved to the revision deck. */
  saved?: boolean;
}

/** XP from quizzes inside Ollie's answers: per right first try, and at most this much a day (asking for quizzes is not a way to farm XP). */
export const BLOCK_QUIZ_XP = 5;
export const BLOCK_XP_PER_DAY = 30;

/**
 * The free daily limits (tutor questions and practice sets) are switched off for now: while the app is being tried
 * out, nothing stops a student. Set this to `true` to bring them back; the counters keep running either way.
 */
export const FREE_LIMITS_ENABLED = false;

/** Free students get this many tutor questions a day; Premium is unlimited. */
export const FREE_TUTOR_QUESTIONS_PER_DAY = 10;
/** Free students can start this many AI practice sets a day; Premium is unlimited. */
export const FREE_PRACTICE_SETS_PER_DAY = 3;
const KEEP_MESSAGES = 40;
/** Older chats beyond this many (per path) are forgotten, oldest first. */
export const KEEP_CHATS = 30;
const EMPTY: ChatMessage[] = [];

/** A short title for a chat from the student's first message; a question taken from the app ("Question: ...") is used on its own. */
export function chatTitle(text: string): string {
  const asked = text.match(/(?:^|\n)Question\s*:\s*(.+)/i)?.[1];
  const flat = (asked ?? text).replace(/\s+/g, ' ').trim();
  return flat.length > 48 ? `${flat.slice(0, 47).trimEnd()}…` : flat;
}

interface TutorState {
  /** Saved conversations per academic path, most recent first: the tutor never mixes paths. */
  chats: Partial<Record<AcademicPath, Chat[]>>;
  /** The conversation being shown on each path. None means a new one starts with the next question. */
  activeChat: Partial<Record<AcademicPath, string | null>>;
  /** Subject, style and level chosen before the first question of a new chat. */
  nextOptions: Partial<Record<AcademicPath, ChatOptions>>;
  usage: { day: string; count: number };
  /** AI practice sets started today. */
  practice: { day: string; count: number };
  /** Adds a message to the chat being shown, starting a new chat when there is none. */
  add: (path: AcademicPath, message: Omit<ChatMessage, 'id' | 'at'>) => ChatMessage;
  /** Removes the trailing failed reply, so a retry does not stack error bubbles. */
  dropTrailingError: (path: AcademicPath) => void;
  /** Starts a fresh chat; the one being shown stays saved. */
  newChat: (path: AcademicPath) => void;
  openChat: (path: AcademicPath, id: string) => void;
  renameChat: (path: AcademicPath, id: string, title: string) => void;
  deleteChat: (path: AcademicPath, id: string) => void;
  /** Forgets every conversation on this phone. */
  clearAll: () => void;
  rate: (path: AcademicPath, id: string, rating: 'up' | 'down' | undefined, reason?: string) => void;
  /** Records what the student did in one block of a reply. */
  setBlockState: (path: AcademicPath, messageId: string, blockId: string, patch: BlockState) => void;
  /** XP earned today from quizzes in replies (see BLOCK_XP_PER_DAY). */
  blockXp: { day: string; xp: number };
  /** Takes `xp` from today's allowance for quizzes in replies; returns how much may really be given. */
  takeBlockXp: (xp: number) => number;
  /** Sets the open chat's subject, style or level (or the next chat's, when none is open). */
  setOptions: (path: AcademicPath, options: ChatOptions) => void;
  /** Takes the last reply off the open chat (to ask again); returns false when the last message is not a reply. */
  dropLastReply: (path: AcademicPath) => boolean;
  /** Forgets every conversation except those for `path` (used when the academic path changes). */
  keepOnly: (path: AcademicPath) => void;
  /** Counts one answered question against today's allowance. */
  consume: () => void;
  /** Counts one practice set against today's allowance. */
  consumePractice: () => void;
}

/** The chat being shown on `path`, if any. */
export const activeChatOf = (s: Pick<TutorState, 'chats' | 'activeChat'>, path: AcademicPath): Chat | undefined => s.chats[path]?.find((c) => c.id === s.activeChat[path]);

/** The messages of the chat being shown on `path` (an empty list when a new chat is about to start). */
export const threadOf = (s: Pick<TutorState, 'chats' | 'activeChat'>, path: AcademicPath): ChatMessage[] => activeChatOf(s, path)?.messages ?? EMPTY;

/** Version 1 kept one list of messages per path (`threads`); each becomes a saved chat. */
export function migrateTutorState(persisted: unknown, version: number): unknown {
  const old = persisted as { threads?: Record<string, ChatMessage[]>; usage?: unknown; practice?: unknown } | null;
  if (!old || version >= 1) return old;
  const chats: Record<string, Chat[]> = {};
  const activeChat: Record<string, string> = {};
  for (const [path, messages] of Object.entries(old.threads ?? {})) {
    if (!messages?.length) continue;
    const first = messages.find((m) => m.role === 'user');
    const chat: Chat = { id: `chat-${messages[0].at}-saved`, title: first ? chatTitle(first.text) : 'Chat', createdAt: messages[0].at, updatedAt: messages[messages.length - 1].at, messages };
    chats[path] = [chat];
    activeChat[path] = chat.id;
  }
  return { chats, activeChat, usage: old.usage, practice: old.practice };
}

export const useTutorStore = create<TutorState>()(
  persist(
    (set, get) => ({
      chats: {},
      activeChat: {},
      nextOptions: {},
      usage: { day: dayKey(), count: 0 },
      practice: { day: dayKey(), count: 0 },
      add: (path, message) => {
        const now = Date.now();
        const full: ChatMessage = { ...message, id: `${now}-${Math.random().toString(36).slice(2, 7)}`, at: now };
        set((s) => {
          const list = s.chats[path] ?? [];
          const current = list.find((c) => c.id === s.activeChat[path]) ?? { id: `chat-${now}-${Math.random().toString(36).slice(2, 7)}`, title: '', createdAt: now, updatedAt: now, messages: [], ...s.nextOptions[path] };
          const updated: Chat = {
            ...current,
            title: current.title || (message.role === 'user' ? chatTitle(message.text) : ''),
            updatedAt: now,
            messages: [...current.messages, full].slice(-KEEP_MESSAGES),
          };
          return {
            chats: { ...s.chats, [path]: [updated, ...list.filter((c) => c.id !== updated.id)].slice(0, KEEP_CHATS) },
            activeChat: { ...s.activeChat, [path]: updated.id },
            nextOptions: { ...s.nextOptions, [path]: undefined },
          };
        });
        return full;
      },
      dropTrailingError: (path) =>
        set((s) => {
          const chat = activeChatOf(s, path);
          if (!chat?.messages.at(-1)?.error) return s;
          return { chats: { ...s.chats, [path]: (s.chats[path] ?? []).map((c) => (c.id === chat.id ? { ...c, messages: c.messages.slice(0, -1) } : c)) } };
        }),
      newChat: (path) => set((s) => ({ activeChat: { ...s.activeChat, [path]: null } })),
      openChat: (path, id) => set((s) => (s.chats[path]?.some((c) => c.id === id) ? { activeChat: { ...s.activeChat, [path]: id } } : s)),
      renameChat: (path, id, title) =>
        set((s) => {
          const next = title.replace(/\s+/g, ' ').trim().slice(0, 60);
          return next ? { chats: { ...s.chats, [path]: (s.chats[path] ?? []).map((c) => (c.id === id ? { ...c, title: next } : c)) } } : s;
        }),
      deleteChat: (path, id) =>
        set((s) => ({
          chats: { ...s.chats, [path]: (s.chats[path] ?? []).filter((c) => c.id !== id) },
          activeChat: s.activeChat[path] === id ? { ...s.activeChat, [path]: null } : s.activeChat,
        })),
      clearAll: () => set({ chats: {}, activeChat: {} }),
      blockXp: { day: dayKey(), xp: 0 },
      setBlockState: (path, messageId, blockId, patch) =>
        set((s) => ({
          chats: {
            ...s.chats,
            [path]: (s.chats[path] ?? []).map((c) =>
              c.messages.some((m) => m.id === messageId) ? { ...c, messages: c.messages.map((m) => (m.id === messageId ? { ...m, blockState: { ...m.blockState, [blockId]: { ...m.blockState?.[blockId], ...patch } } } : m)) } : c,
            ),
          },
        })),
      takeBlockXp: (xp) => {
        const today = dayKey();
        const used = get().blockXp.day === today ? get().blockXp.xp : 0;
        const granted = Math.max(0, Math.min(xp, BLOCK_XP_PER_DAY - used));
        if (granted) set({ blockXp: { day: today, xp: used + granted } });
        return granted;
      },
      rate: (path, id, rating, reason) =>
        set((s) => ({ chats: { ...s.chats, [path]: (s.chats[path] ?? []).map((c) => (c.messages.some((m) => m.id === id) ? { ...c, messages: c.messages.map((m) => (m.id === id ? { ...m, rating, reason: rating === 'down' ? reason : undefined } : m)) } : c)) } })),
      setOptions: (path, options) =>
        set((s) => {
          const chat = activeChatOf(s, path);
          if (!chat) return { nextOptions: { ...s.nextOptions, [path]: { ...s.nextOptions[path], ...options } } };
          return { chats: { ...s.chats, [path]: (s.chats[path] ?? []).map((c) => (c.id === chat.id ? { ...c, ...options } : c)) } };
        }),
      dropLastReply: (path) => {
        const chat = activeChatOf(get(), path);
        if (chat?.messages.at(-1)?.role !== 'assistant') return false;
        set((s) => ({ chats: { ...s.chats, [path]: (s.chats[path] ?? []).map((c) => (c.id === chat.id ? { ...c, messages: c.messages.slice(0, -1) } : c)) } }));
        return true;
      },
      keepOnly: (path) =>
        set((s) => ({ chats: s.chats[path] ? { [path]: s.chats[path] } : {}, activeChat: s.activeChat[path] !== undefined ? { [path]: s.activeChat[path] } : {} })),
      consume: () =>
        set((s) => {
          const today = dayKey();
          return { usage: { day: today, count: (s.usage.day === today ? s.usage.count : 0) + 1 } };
        }),
      consumePractice: () =>
        set((s) => {
          const today = dayKey();
          return { practice: { day: today, count: (s.practice.day === today ? s.practice.count : 0) + 1 } };
        }),
    }),
    {
      name: 'boshplus-tutor',
      version: 1,
      migrate: (persisted, version) => migrateTutorState(persisted, version) as never,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ chats: s.chats, activeChat: s.activeChat, nextOptions: s.nextOptions, usage: s.usage, practice: s.practice, blockXp: s.blockXp }),
    },
  ),
);

/** Questions left today; Infinity for Premium. */
export const questionsLeft = (usage: { day: string; count: number }, premium: boolean): number =>
  premium || !FREE_LIMITS_ENABLED ? Infinity : Math.max(0, FREE_TUTOR_QUESTIONS_PER_DAY - (usage.day === dayKey() ? usage.count : 0));

/** Practice sets left today; Infinity for Premium. */
export const practiceLeft = (practice: { day: string; count: number } | undefined, premium: boolean): number =>
  premium || !FREE_LIMITS_ENABLED ? Infinity : Math.max(0, FREE_PRACTICE_SETS_PER_DAY - (practice && practice.day === dayKey() ? practice.count : 0));
