import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { topicKey, withSet, type TopicRecord } from '@/lib/topic-practice';
import { appStorage } from './storage';

interface TopicPracticeState {
  history: Record<string, TopicRecord>;
  /** Notes a finished set against its topic. */
  record: (set: { title: string; subjectId: string; subjectName: string; score: number; total: number }) => void;
  reset: () => void;
}

/** The newest topics kept: enough for the "continue" row and the badges, never a long list. */
export const KEEP_TOPICS = 60;

export const useTopicPractice = create<TopicPracticeState>()(
  persist(
    (set) => ({
      history: {},
      record: (s) =>
        set((state) => {
          const key = topicKey(s.subjectId, s.title);
          const next = { ...state.history, [key]: withSet(state.history[key], { ...s, at: Date.now() }) };
          const keys = Object.keys(next);
          if (keys.length <= KEEP_TOPICS) return { history: next };
          const keep = keys.sort((a, b) => next[b].at - next[a].at).slice(0, KEEP_TOPICS);
          return { history: Object.fromEntries(keep.map((k) => [k, next[k]])) };
        }),
      reset: () => set({ history: {} }),
    }),
    { name: 'boshplus-topic-practice', version: 1, storage: createJSONStorage(() => appStorage), partialize: (s) => ({ history: s.history }) },
  ),
);
