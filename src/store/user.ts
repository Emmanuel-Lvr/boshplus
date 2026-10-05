import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic';
import { lessonIdsForPath } from '@/content';
import { addDays, advanceStreak, dayKey, levelFor, liveStreak, xpAtLevel, xpToNext } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';

/** Questions and lessons are counted per academic path, so each path's statistics stay its own. */
export interface PathDayLog {
  questions: number;
  lessons: number;
}

export interface DayLog extends PathDayLog {
  /** XP belongs to the student, whichever path earned it. */
  xp: number;
  paths?: Partial<Record<AcademicPath, PathDayLog>>;
}

export interface PathStats {
  answered: number;
  correct: number;
}

/** What one finished quiz or lesson earned. Read once by the feedback screen. */
export interface Reward {
  xp: number;
  /** Lifetime XP after this reward. */
  totalXp: number;
  fromLevel: number;
  toLevel: number;
  streak: number;
  /** True when this was the first activity of the day. */
  streakExtended: boolean;
  answered: number;
  correct: number;
  source: 'quiz' | 'paper' | 'review' | 'lesson';
  /** When the reward was earned; lets a quiz that follows a lesson fold it in. */
  at: number;
}

interface SessionInput {
  /** The path the questions came from; their stats are recorded against it. */
  academicPath: AcademicPath;
  xp: number;
  answered: number;
  correct: number;
  source: Reward['source'];
}

interface UserState {
  name: string;
  /** Email of the account created on this device. The password is never stored. */
  email: string | null;
  /** Premium unlocks every paper and PDF downloads. There is no billing yet, so this is a local flag. */
  premium: boolean;
  totalXp: number;
  streak: number;
  longestStreak: number;
  /** Local day (`YYYY-MM-DD`) of the last quiz or lesson. */
  lastActive: string | null;
  /** Answered / correct counts per academic path. */
  pathStats: Partial<Record<AcademicPath, PathStats>>;
  /** Ids of finished lessons. Lesson ids are unique across paths; reads filter to the active path. */
  lessonsDone: string[];
  /** Best lesson / unit quiz result, keyed `lesson:<id>` or `unit:<id>`. */
  scores: Record<string, { correct: number; total: number }>;
  /** Per-day activity for the weekly chart; trimmed to the last 30 days. */
  daily: Record<string, DayLog>;
  /** Hand-off to the feedback screen; not persisted. */
  lastReward: Reward | null;
  completeSession: (input: SessionInput) => Reward;
  completeLesson: (id: string, xp: number, academicPath: AcademicPath) => Reward;
  clearReward: () => void;
  /** Adds XP outside a study session (for example onboarding): no streak, no daily log. */
  grantXp: (xp: number) => void;
  setName: (name: string) => void;
  setEmail: (email: string) => void;
  setPremium: (premium: boolean) => void;
  /** Keeps the better of the old and new result for a lesson or unit quiz. */
  recordScore: (key: string, correct: number, total: number) => void;
}

const KEEP_DAYS = 30;
const LESSON_QUIZ_WINDOW_MS = 30 * 60 * 1000;

function apply(state: UserState, input: SessionInput, extra: { lessonId?: string } = {}) {
  const today = dayKey();
  const streak = advanceStreak(state.streak, state.lastActive, today);
  const totalXp = state.totalXp + input.xp;

  const prev = state.daily[today] ?? { xp: 0, questions: 0, lessons: 0 };
  const prevPath = prev.paths?.[input.academicPath] ?? { questions: 0, lessons: 0 };
  const cutoff = addDays(today, -KEEP_DAYS);
  const daily = Object.fromEntries(Object.entries(state.daily).filter(([k]) => k >= cutoff));
  const lessons = extra.lessonId ? 1 : 0;
  daily[today] = {
    xp: prev.xp + input.xp,
    questions: prev.questions + input.answered,
    lessons: prev.lessons + lessons,
    paths: { ...prev.paths, [input.academicPath]: { questions: prevPath.questions + input.answered, lessons: prevPath.lessons + lessons } },
  };
  const prevStats = state.pathStats[input.academicPath] ?? { answered: 0, correct: 0 };

  const reward: Reward = {
    xp: input.xp,
    totalXp,
    fromLevel: levelFor(state.totalXp),
    toLevel: levelFor(totalXp),
    streak,
    streakExtended: state.lastActive !== today,
    answered: input.answered,
    correct: input.correct,
    source: input.source,
    at: Date.now(),
  };

  // A quiz right after a lesson is one session: show a single combined reward.
  const carry = state.lastReward;
  if (carry && carry.source === 'lesson' && input.source === 'quiz' && reward.at - carry.at < LESSON_QUIZ_WINDOW_MS) {
    reward.xp += carry.xp;
    reward.fromLevel = carry.fromLevel;
    reward.streakExtended = carry.streakExtended;
  }

  return {
    reward,
    patch: {
      totalXp,
      streak,
      longestStreak: Math.max(state.longestStreak, streak),
      lastActive: today,
      pathStats: { ...state.pathStats, [input.academicPath]: { answered: prevStats.answered + input.answered, correct: prevStats.correct + input.correct } },
      lessonsDone: extra.lessonId && !state.lessonsDone.includes(extra.lessonId) ? [...state.lessonsDone, extra.lessonId] : state.lessonsDone,
      daily,
      lastReward: reward,
    },
  };
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      name: 'Student',
      email: null,
      premium: false,
      totalXp: 0,
      streak: 0,
      longestStreak: 0,
      lastActive: null,
      pathStats: {},
      lessonsDone: [],
      scores: {},
      daily: {},
      lastReward: null,
      completeSession: (input) => {
        const { reward, patch } = apply(get(), input);
        set(patch);
        return reward;
      },
      completeLesson: (id, xp, academicPath) => {
        // A lesson pays out once; finishing it again still counts as activity for the streak.
        const first = !get().lessonsDone.includes(id);
        const { reward, patch } = apply(get(), { academicPath, xp: first ? xp : 0, answered: 0, correct: 0, source: 'lesson' }, first ? { lessonId: id } : {});
        set(patch);
        return reward;
      },
      clearReward: () => set({ lastReward: null }),
      grantXp: (xp) => set((s) => ({ totalXp: s.totalXp + xp })),
      setName: (name) => set({ name }),
      setEmail: (email) => set({ email }),
      setPremium: (premium) => set({ premium }),
      recordScore: (key, correct, total) =>
        set((s) => {
          const prev = s.scores[key];
          const better = !prev || correct / total > prev.correct / prev.total;
          return better ? { scores: { ...s.scores, [key]: { correct, total } } } : s;
        }),
    }),
    {
      name: 'boshplus-user',
      version: 2,
      // v1 counted questions across every path, so those totals cannot be assigned to one path: they are dropped.
      migrate: (old) => {
        const { questionsAnswered: _a, questionsCorrect: _c, ...rest } = (old ?? {}) as Record<string, unknown>;
        return { ...rest, pathStats: {} } as never;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ lastReward: _lastReward, completeSession: _a, completeLesson: _b, clearReward: _c, grantXp: _d, setName: _e, setEmail: _f, recordScore: _g, setPremium: _h, ...rest }) => rest,
    },
  ),
);

export interface Progress {
  name: string;
  totalXp: number;
  level: number;
  /** XP earned inside the current level. */
  xp: number;
  xpForNextLevel: number;
  /** Zero once a full day has been missed. */
  streak: number;
  longestStreak: number;
  activeToday: boolean;
  /** Questions answered / correct on the active academic path. */
  questionsAnswered: number;
  questionsCorrect: number;
  /** Lessons finished on the active academic path. */
  lessonsDone: number;
  /** Ids of the lessons finished on the active path. */
  lessonIds: string[];
  scores: Record<string, { correct: number; total: number }>;
  daily: Record<string, DayLog>;
}

/** The learner's progress with level and streak derived from the stored totals. Lessons, questions and daily counts are those of the active academic path. */
export function useProgress(): Progress {
  const s = useUserStore();
  const path = useAcademicStore((a) => a.profile?.path);
  const today = dayKey();
  const lessonIds = path ? lessonIdsForPath(path, s.lessonsDone) : [];
  const stats = (path && s.pathStats[path]) || { answered: 0, correct: 0 };
  const level = levelFor(s.totalXp);
  return {
    name: s.name,
    totalXp: s.totalXp,
    level,
    xp: s.totalXp - xpAtLevel(level),
    xpForNextLevel: xpToNext(level),
    streak: liveStreak(s.streak, s.lastActive, today),
    longestStreak: s.longestStreak,
    activeToday: s.lastActive === today,
    questionsAnswered: stats.answered,
    questionsCorrect: stats.correct,
    lessonsDone: lessonIds.length,
    lessonIds,
    scores: s.scores,
    daily: s.daily,
  };
}

/** Header pill value: cheap selector for components that only need the streak. */
export function useStreak(): number {
  return useUserStore((s) => liveStreak(s.streak, s.lastActive, dayKey()));
}
