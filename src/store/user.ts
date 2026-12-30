import { appStorage } from './storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic';
import { lessonIdsForPath } from '@/content';
import { claimMilestone, dueMilestone, isClaimed, type DueMilestone, type MilestoneRecord } from '@/lib/streak-milestones';
import { dayToFreeze, earnedAfter, withFrozenDay } from '@/lib/streak-freeze';
import { addDays, advanceStreak, dayKey, earnedLedger, LEGACY_XP_KEY, levelFor, liveStreak, xpAtLevel, xpToNext } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';

/** Questions and lessons are counted per academic path, so each path's statistics stay its own. */
export interface PathDayLog {
  questions: number;
  lessons: number;
}

/** What one day added up to, in total or for a single device. */
export interface DayContribution extends PathDayLog {
  /** XP belongs to the student, whichever path earned it. */
  xp: number;
  paths?: Partial<Record<AcademicPath, PathDayLog>>;
}

export interface DayLog extends DayContribution {
  /**
   * The same counts split by device (see `LEGACY_XP_KEY` for counts from before the split), so that two phones that were active
   * on the same day add up when they sync instead of one hiding the other. The fields above are always the sum of these.
   */
  by?: Record<string, DayContribution>;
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
  /** A streak milestone (5, 10, 15 … days) reached and not celebrated yet, worked out when the streak was updated. */
  milestone: DueMilestone | null;
  answered: number;
  correct: number;
  source: 'quiz' | 'paper' | 'review' | 'lesson' | 'trial';
  /** How long the questions took, when that was timed. */
  seconds?: number;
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
  seconds?: number;
}

interface UserState {
  name: string;
  /** The profile picture the student chose (an `AvatarId`), or null for the default. */
  avatar: string | null;
  /** Email of the account created on this device. The password is never stored. */
  email: string | null;
  totalXp: number;
  /** XP earned, by device (see `LEGACY_XP_KEY`): what lets two phones' XP add up when they sync. `totalXp` is their sum after a sync. */
  xpLedger: Record<string, number>;
  /** Names this install in the ledger. Stays when the account is wiped from the phone: it belongs to the phone, not the student. */
  deviceId: string;
  streak: number;
  longestStreak: number;
  /** Local day (`YYYY-MM-DD`) of the last quiz or lesson. */
  lastActive: string | null;
  /** Streak freezes ever earned, and the days one covered (see src/lib/streak-freeze.ts). Held = earned - covered days. */
  freezesEarned: number;
  frozenDays: string[];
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
  /** The streak milestone last celebrated, so none is shown twice (see src/lib/streak-milestones.ts). Synced with the account. */
  streakMilestone: MilestoneRecord | null;
  completeSession: (input: SessionInput) => Reward;
  completeLesson: (id: string, xp: number, academicPath: AcademicPath) => Reward;
  clearReward: () => void;
  /** Records `due` as shown. Returns false when it was already claimed (here, or by another phone through sync): then it is not shown. */
  claimStreakMilestone: (due: DueMilestone) => boolean;
  /** Covers yesterday with a freeze when that saves the streak. Returns the day covered, or null. Safe to call whenever the app comes to the front. */
  applyStreakFreeze: (today?: string) => string | null;
  /**
   * Adds XP earned outside a quiz or lesson (the Practical Lab, Study Tools badges, quiz-battle rewards, onboarding). It counts
   * towards today's XP (the weekly chart and the league) but does not move the streak, which is for studying.
   */
  grantXp: (xp: number) => void;
  setName: (name: string) => void;
  setAvatar: (id: string | null) => void;
  setEmail: (email: string) => void;
  /** Keeps the better of the old and new result for a lesson or unit quiz. */
  recordScore: (key: string, correct: number, total: number) => void;
}

const KEEP_DAYS = 30;

/** Today's log with `xp` more for this device (and in the day's total), older days trimmed. */
export function withDayXp(daily: Record<string, DayLog>, deviceId: string, today: string, xp: number): Record<string, DayLog> {
  const cutoff = addDays(today, -KEEP_DAYS);
  const kept = Object.fromEntries(Object.entries(daily).filter(([k]) => k >= cutoff));
  const prev = kept[today] ?? { xp: 0, questions: 0, lessons: 0 };
  const mine = prev.by?.[deviceId] ?? { xp: 0, questions: 0, lessons: 0 };
  kept[today] = { ...prev, xp: prev.xp + xp, by: { ...prev.by, [deviceId]: { ...mine, xp: mine.xp + xp } } };
  return kept;
}

const newDeviceId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const LESSON_QUIZ_WINDOW_MS = 30 * 60 * 1000;

function apply(state: UserState, input: SessionInput, extra: { lessonId?: string } = {}) {
  const today = dayKey();
  const streak = advanceStreak(state.streak, state.lastActive, today, state.frozenDays);
  const totalXp = state.totalXp + input.xp;

  const prev = state.daily[today] ?? { xp: 0, questions: 0, lessons: 0 };
  const prevPath = prev.paths?.[input.academicPath] ?? { questions: 0, lessons: 0 };
  const cutoff = addDays(today, -KEEP_DAYS);
  const daily = Object.fromEntries(Object.entries(state.daily).filter(([k]) => k >= cutoff));
  const lessons = extra.lessonId ? 1 : 0;
  const mine = prev.by?.[state.deviceId] ?? { xp: 0, questions: 0, lessons: 0 };
  const minePath = mine.paths?.[input.academicPath] ?? { questions: 0, lessons: 0 };
  daily[today] = {
    xp: prev.xp + input.xp,
    questions: prev.questions + input.answered,
    lessons: prev.lessons + lessons,
    paths: { ...prev.paths, [input.academicPath]: { questions: prevPath.questions + input.answered, lessons: prevPath.lessons + lessons } },
    by: {
      ...prev.by,
      [state.deviceId]: {
        xp: mine.xp + input.xp,
        questions: mine.questions + input.answered,
        lessons: mine.lessons + lessons,
        paths: { ...mine.paths, [input.academicPath]: { questions: minePath.questions + input.answered, lessons: minePath.lessons + lessons } },
      },
    },
  };
  const prevStats = state.pathStats[input.academicPath] ?? { answered: 0, correct: 0 };

  const reward: Reward = {
    xp: input.xp,
    totalXp,
    fromLevel: levelFor(state.totalXp),
    toLevel: levelFor(totalXp),
    streak,
    streakExtended: state.lastActive !== today,
    milestone: dueMilestone(streak, today, state.streakMilestone),
    answered: input.answered,
    correct: input.correct,
    source: input.source,
    ...(input.seconds !== undefined ? { seconds: input.seconds } : {}),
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
      xpLedger: earnedLedger(state.xpLedger, state.deviceId, input.xp),
      streak,
      longestStreak: Math.max(state.longestStreak, streak),
      // Never move the last active day backwards (a later day may have come from another phone through sync).
      lastActive: state.lastActive && state.lastActive > today ? state.lastActive : today,
      freezesEarned: earnedAfter(state.freezesEarned, state.frozenDays, state.streak, streak),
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
      avatar: null,
      email: null,
      totalXp: 0,
      xpLedger: {},
      deviceId: newDeviceId(),
      streak: 0,
      longestStreak: 0,
      lastActive: null,
      freezesEarned: 0,
      frozenDays: [],
      pathStats: {},
      lessonsDone: [],
      scores: {},
      daily: {},
      lastReward: null,
      streakMilestone: null,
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
      claimStreakMilestone: (due) => {
        const record = get().streakMilestone;
        if (isClaimed(due, record)) return false;
        set({ streakMilestone: claimMilestone(record, due) });
        return true;
      },
      applyStreakFreeze: (today = dayKey()) => {
        const s = get();
        const day = dayToFreeze({ streak: s.streak, lastActive: s.lastActive, today, earned: s.freezesEarned, frozenDays: s.frozenDays });
        if (!day) return null;
        set({ frozenDays: withFrozenDay(s.frozenDays, day) });
        return day;
      },
      grantXp: (xp) =>
        set((s) => {
          if (!(xp > 0) || !Number.isFinite(xp)) return s;
          return { totalXp: s.totalXp + xp, xpLedger: earnedLedger(s.xpLedger, s.deviceId, xp), daily: withDayXp(s.daily, s.deviceId, dayKey(), xp) };
        }),
      setName: (name) => set({ name }),
      setAvatar: (avatar) => set({ avatar }),
      setEmail: (email) => set({ email }),
      recordScore: (key, correct, total) =>
        set((s) => {
          // An empty quiz says nothing about the student; recording it (0 of 0) would block every later result.
          if (!(total > 0) || correct < 0 || correct > total) return s;
          const prev = s.scores[key];
          const prevRate = prev && prev.total > 0 ? prev.correct / prev.total : -1;
          const better = correct / total > prevRate;
          return better ? { scores: { ...s.scores, [key]: { correct, total } } } : s;
        }),
    }),
    {
      name: 'boshplus-user',
      version: 6,
      migrate: (old, version) => {
        let next = (old ?? {}) as Record<string, unknown>;
        // v1 counted questions across every path, so those totals cannot be assigned to one path: they are dropped.
        if (version < 2) {
          const { questionsAnswered: _a, questionsCorrect: _c, ...rest } = next;
          next = { ...rest, pathStats: {} };
        }
        // v2 had no ledger: the XP so far is the shared "legacy" entry, so it is never counted twice when phones meet.
        if (version < 3) {
          const total = typeof next.totalXp === 'number' && Number.isFinite(next.totalXp) ? next.totalXp : 0;
          next = { ...next, deviceId: newDeviceId(), xpLedger: total > 0 ? { [LEGACY_XP_KEY]: total } : {} };
        }
        // v3 counted each day as one number: whatever was counted so far is the shared "legacy" share of that day.
        if (version < 4) {
          const daily = next.daily && typeof next.daily === 'object' ? (next.daily as Record<string, Record<string, unknown>>) : {};
          next = {
            ...next,
            daily: Object.fromEntries(
              Object.entries(daily).map(([day, log]) => {
                if (!log || typeof log !== 'object' || log.by) return [day, log];
                const { by: _by, ...totals } = log;
                return [day, { ...totals, by: { [LEGACY_XP_KEY]: totals } }];
              }),
            ),
          };
        }
        // v4 had a 5-day-only celebration marked by day; milestones are now recorded per streak run.
        if (version < 5) {
          const { streakCelebratedOn: _old, ...rest } = next;
          next = { ...rest, streakMilestone: null };
        }
        // v5 had no streak freezes.
        if (version < 6) next = { ...next, freezesEarned: 0, frozenDays: [] };
        return next as never;
      },
      storage: createJSONStorage(() => appStorage),
      partialize: ({ lastReward: _lastReward, completeSession: _a, completeLesson: _b, clearReward: _c, grantXp: _d, setName: _e, setEmail: _f, recordScore: _g, setAvatar: _h, claimStreakMilestone: _i, applyStreakFreeze: _j, ...rest }) => rest,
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
    streak: liveStreak(s.streak, s.lastActive, today, s.frozenDays),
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
  return useUserStore((s) => liveStreak(s.streak, s.lastActive, dayKey(), s.frozenDays));
}
