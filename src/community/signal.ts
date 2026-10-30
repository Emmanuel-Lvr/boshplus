import { create } from 'zustand';

/**
 * "Something in the forum changed" (a question was posted, an answer chosen, a post deleted). The feed listens and
 * quietly reloads, so it is never out of date after the student comes back from a discussion.
 */
export const useForumSignal = create<{ version: number; bump: () => void }>((set) => ({
  version: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));
