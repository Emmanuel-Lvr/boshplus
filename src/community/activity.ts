import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';
import { communityApi, type ActivityItem, type CommunityApi } from './api';
import { useForumSignal } from './signal';

/** How many replies on each of the student's own questions they have already looked at. Kept on the phone. */
interface SeenState {
  seen: Record<string, number>;
  markSeen: (postId: string, replies: number) => void;
  reset: () => void;
}

const KEEP = 200;

export const useSeenStore = create<SeenState>()(
  persist(
    (set) => ({
      seen: {},
      markSeen: (postId, replies) =>
        set((s) => {
          if ((s.seen[postId] ?? 0) >= replies) return s;
          // Re-adding a key moves it to the end, so the oldest questions are the ones forgotten.
          const { [postId]: _old, ...rest } = s.seen;
          const entries = Object.entries({ ...rest, [postId]: replies });
          return { seen: Object.fromEntries(entries.slice(-KEEP)) };
        }),
      reset: () => set({ seen: {} }),
    }),
    { name: 'boshplus-forum-seen', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ seen: s.seen }) },
  ),
);

export interface UnreadItem extends ActivityItem {
  /** Replies the student has not looked at yet. */
  unread: number;
}

/** The questions with replies the student has not seen, newest first, and how many replies that is in all. */
export function unreadFrom(items: readonly ActivityItem[], seen: Record<string, number>): { items: UnreadItem[]; total: number } {
  const unread = items.map((i) => ({ ...i, unread: Math.max(0, i.replies - (seen[i.id] ?? 0)) })).filter((i) => i.unread > 0);
  return { items: unread, total: unread.reduce((sum, i) => sum + i.unread, 0) };
}

/**
 * New replies to the student's own questions. It asks the server when it is first shown, when the app comes back to the front
 * and when something in the forum changes; with no connection it simply shows nothing new.
 */
export function useActivity(api: CommunityApi = communityApi) {
  // null until the server has answered once (the bell only celebrates counts the server gave).
  const [fetched, setFetched] = useState<ActivityItem[] | null>(null);
  const [round, setRound] = useState(0);
  const version = useForumSignal((s) => s.version);
  const seen = useSeenStore((s) => s.seen);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setRound((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let stale = false;
    api.activity().then(
      (items) => {
        if (!stale) setFetched(items);
      },
      () => undefined,
    );
    return () => {
      stale = true;
    };
  }, [api, version, round]);

  return useMemo(() => ({ ...unreadFrom(fetched ?? [], seen), loaded: fetched !== null }), [fetched, seen]);
}
