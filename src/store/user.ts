import { create } from 'zustand';

/** Client-side learner state. Backed by mock values until the backend exists. */
interface UserState {
  name: string;
  streak: number;
  level: number;
  xp: number;
  xpForNextLevel: number;
}

export const useUserStore = create<UserState>(() => ({
  name: 'Emmanuel',
  streak: 12,
  level: 18,
  xp: 2450,
  xpForNextLevel: 3000,
}));
