import { changeAcademicPath } from '@/academic/switch';
import { isAcademicPath, type AcademicProfile } from '@/academic';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore, type Mistake } from '@/store/mistakes';
import { useAiPapers } from '@/store/ai-papers';
import { useExams } from '@/exams/store';
import { useExamJobs } from '@/exams/writer';
import { useQuestionBank } from '@/store/question-bank';
import { useOnboardingStore } from '@/store/onboarding';
import { usePapersStore } from '@/store/papers';
import { MAX_INTERVAL, MIN_EASE, type CardState } from '@/srs/schedule';
import { useRevisionStore } from '@/store/revision';
import { useQuizRoomPrefs } from '@/rooms/quiz/store';
import { useRoomStats } from '@/rooms/store';
import { KEEP_DAYS, MAX_DAY_MINUTES, MAX_NOTE, useStudyLog, type StudyDay } from '@/store/studyLog';
import { useTopicPractice } from '@/store/topicPractice';
import { mergeCelebrated, type Celebrated } from '@/lib/goal-celebration';
import { clampGoal } from '@/lib/study-time';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { useCodeStore } from '@/studytools/code/store';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { useSeenStore } from '@/community/activity';
import { useAppMoments } from '@/store/appMoments';
import { useCommunityMoments } from '@/store/communityMoments';
import { useDailyQuestion } from '@/store/dailyQuestion';
import { useHomeMoments } from '@/store/homeMoments';
import { usePremiumStore } from '@/premium/store';
import { wipeLibrary } from '@/library/runtime';
import { usePaperWork } from '@/library/work';
import { isAvatarId } from '@/avatars';
import { useSettingsStore } from '@/store/settings';
import { KEEP_CHATS, useTutorStore, type Chat } from '@/store/tutor';
import { useEduStore } from '@/edu/store';
import { usePracticalStore } from '@/lab/store';
import { useScanFavourites } from '@/smartscan/favourites';
import { useOllieStore } from '@/store/ollie';
import { useSavedCards } from '@/store/savedCards';
import { useScanStore } from '@/store/scan';
import { MAX_FROZEN_DAYS } from '@/lib/streak-freeze';
import { mergeMilestoneRecords } from '@/lib/streak-milestones';
import { useUserStore } from '@/store/user';
import { useLearnStore } from '@/learn/store';
import { useInvite } from '@/invite/store';
import { clearMockReminders } from '@/mock/reminders';
import { useMock } from '@/mock/store';

import type { Adapter, Doc } from './engine';
import { canonical, mergeChats, mergeFields, mergeMistakes, mergeProgress, mergeRevision, mergeStudyLog, same } from './merge';

/**
 * The six kinds of data kept in the account, as the app's real stores see them. Anything that arrives from the account
 * is checked here before it is allowed into a store: the network is not trusted to send well-formed data.
 */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nonNegative = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const text = (v: unknown, max = 200): string | undefined => (typeof v === 'string' && v.length <= max ? v : undefined);

/* ------------------------------------------------------------------ progress */

const progressAdapter: Adapter = {
  key: 'progress',
  read: () => {
    const u = useUserStore.getState();
    return {
      totalXp: u.totalXp,
      xpLedger: u.xpLedger,
      streak: u.streak,
      longestStreak: u.longestStreak,
      lastActive: u.lastActive,
      freezesEarned: u.freezesEarned,
      frozenDays: u.frozenDays,
      streakMilestone: u.streakMilestone,
      pathStats: u.pathStats,
      lessonsDone: u.lessonsDone,
      scores: u.scores,
      daily: u.daily,
      papersBest: usePapersStore.getState().best,
    };
  },
  apply: (doc) => {
    const patch: Record<string, unknown> = {};
    const xp = nonNegative(doc.totalXp);
    if (xp !== undefined) patch.totalXp = xp;
    if (isObj(doc.xpLedger)) {
      // Whatever the network sends: only sensible names and amounts get in, and no more devices than a student could own.
      const entries = Object.entries(doc.xpLedger).filter(([device, value]) => device.length > 0 && device.length <= 64 && nonNegative(value) !== undefined);
      patch.xpLedger = Object.fromEntries(entries.slice(0, 50));
    }
    const streak = nonNegative(doc.streak);
    if (streak !== undefined) patch.streak = streak;
    const longest = nonNegative(doc.longestStreak);
    if (longest !== undefined) patch.longestStreak = longest;
    if (doc.lastActive === null || (typeof doc.lastActive === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(doc.lastActive))) patch.lastActive = doc.lastActive;
    // Streak freezes: an older app sends none, so this phone's stay; what arrives is checked like everything from the network.
    const earned = whole(doc.freezesEarned, 100_000);
    if (earned !== undefined) patch.freezesEarned = earned;
    if (Array.isArray(doc.frozenDays)) patch.frozenDays = [...new Set(doc.frozenDays.filter((d): d is string => typeof d === 'string' && DAY.test(d)))].sort().slice(-MAX_FROZEN_DAYS);
    // An older app sends no record: this phone's one stays. A record never moves backwards (see mergeMilestoneRecords).
    if (doc.streakMilestone !== undefined) patch.streakMilestone = mergeMilestoneRecords(useUserStore.getState().streakMilestone, doc.streakMilestone);
    if (isObj(doc.pathStats)) patch.pathStats = doc.pathStats;
    if (Array.isArray(doc.lessonsDone)) patch.lessonsDone = doc.lessonsDone.filter((id): id is string => typeof id === 'string');
    if (isObj(doc.scores)) patch.scores = doc.scores;
    if (isObj(doc.daily)) patch.daily = doc.daily;
    useUserStore.setState(patch);
    if (isObj(doc.papersBest)) usePapersStore.setState({ best: doc.papersBest as never });
  },
  // Progress only grows, so it needs no reference copy. With nothing in the account yet, merging with itself tidies it.
  merge: (_base, local, remote) => mergeProgress(local, remote ?? local),
};

/* ------------------------------------------------------------------ profile */

const profileAdapter: Adapter = {
  key: 'profile',
  read: () => ({ name: useUserStore.getState().name, avatar: useUserStore.getState().avatar, academic: useAcademicStore.getState().profile }),
  apply: (doc) => {
    const name = text(doc.name, 60)?.trim();
    if (name && name !== useUserStore.getState().name) useUserStore.setState({ name });
    // Only a picture this build knows is taken: a newer app's avatar is ignored rather than shown as a broken image.
    if (isAvatarId(doc.avatar) && doc.avatar !== useUserStore.getState().avatar) useUserStore.setState({ avatar: doc.avatar });
    const academic = doc.academic;
    // An account that has no profile yet never removes this phone's one, and a malformed profile is ignored.
    if (isObj(academic) && isAcademicPath(academic.path) && !same(academic, useAcademicStore.getState().profile)) {
      changeAcademicPath(academic as unknown as AcademicProfile);
    }
  },
  merge: (base, local, remote) => {
    const merged = mergeFields(base, local, remote);
    return merged.academic ? merged : { ...merged, academic: local.academic ?? null };
  },
};

/* ------------------------------------------------------------------ mistakes */

const validMistake = (m: unknown): m is Mistake =>
  isObj(m) && typeof m.key === 'string' && typeof m.paperId === 'string' && typeof m.questionId === 'string' && nonNegative(m.wrongCount) !== undefined && typeof m.lastPicked === 'number' && typeof m.addedAt === 'number';

const mistakesAdapter: Adapter = {
  key: 'mistakes',
  read: () => ({ items: useMistakesStore.getState().items }),
  apply: (doc) => {
    if (!isObj(doc.items)) return;
    useMistakesStore.setState({ items: Object.fromEntries(Object.entries(doc.items).filter(([, m]) => validMistake(m))) as Record<string, Mistake> });
  },
  merge: mergeMistakes,
};

/* ------------------------------------------------------------------ chats (only when the student turns the backup on) */

const chatsAdapter: Adapter = {
  key: 'chats',
  enabled: () => useSettingsStore.getState().syncChats,
  read: () => {
    const flat: Record<string, unknown> = {};
    for (const [path, chats] of Object.entries(useTutorStore.getState().chats)) for (const chat of chats ?? []) flat[chat.id] = { ...chat, path };
    return { chats: flat };
  },
  apply: (doc) => {
    if (!isObj(doc.chats)) return;
    const byPath: Record<string, Chat[]> = {};
    for (const raw of Object.values(doc.chats)) {
      if (!isObj(raw) || typeof raw.id !== 'string' || !isAcademicPath(raw.path) || !Array.isArray(raw.messages) || typeof raw.updatedAt !== 'number') continue;
      const { path, ...chat } = raw as Record<string, unknown> & { path: string };
      (byPath[path] ??= []).push(chat as unknown as Chat);
    }
    const chats = Object.fromEntries(Object.entries(byPath).map(([path, list]) => [path, list.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, KEEP_CHATS)]));
    useTutorStore.setState((s) => ({
      chats,
      // The chat being shown stays shown, unless it no longer exists.
      activeChat: Object.fromEntries(Object.entries(s.activeChat).map(([path, id]) => [path, id && chats[path as keyof typeof chats]?.some((c) => c.id === id) ? id : null])),
    }));
  },
  merge: mergeChats,
};

/* ------------------------------------------------------------------ settings (preferences, not privacy choices) */

const LANGUAGES = ['en', 'fr'];
const MODES = ['guided', 'direct'];

const settingsAdapter: Adapter = {
  key: 'settings',
  read: () => {
    const s = useSettingsStore.getState();
    return { language: s.language, tutorMode: s.tutorMode, naturalVoice: s.naturalVoice, soundEffects: s.soundEffects, ollieTips: s.ollieTips, leagueJoined: s.leagueJoined };
  },
  apply: (doc) => {
    const patch: Record<string, unknown> = {};
    if (typeof doc.language === 'string' && LANGUAGES.includes(doc.language)) patch.language = doc.language;
    if (typeof doc.tutorMode === 'string' && MODES.includes(doc.tutorMode)) patch.tutorMode = doc.tutorMode;
    for (const flag of ['naturalVoice', 'soundEffects', 'ollieTips', 'leagueJoined'] as const) if (typeof doc[flag] === 'boolean') patch[flag] = doc[flag];
    useSettingsStore.setState(patch);
  },
  merge: mergeFields,
};

/**
 * Every document, in the order they are synced (the newest kind goes last, so it can never hold the others up). Not here on purpose: the AI-consent and analytics choices (a student
 * agrees on each phone), the chat-backup switch itself, and the Premium flag (that will come from the server, not the phone).
 */
export const storeAdapters = (): Adapter[] => [profileAdapter, progressAdapter, mistakesAdapter, settingsAdapter, chatsAdapter, revisionAdapter, studyLogAdapter];

/* ------------------------------------------------------------------ the review schedule */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const whole = (v: unknown, max: number): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : undefined);

/** One card's state from the account, or undefined when it is not well formed. Numbers are kept inside what the scheduler can produce. */
function validCardState(raw: unknown): CardState | undefined {
  if (!isObj(raw)) return undefined;
  const { due, born, last } = raw;
  const interval = whole(raw.interval, MAX_INTERVAL);
  const reps = whole(raw.reps, 10_000);
  const lapses = whole(raw.lapses, 10_000);
  const ease = typeof raw.ease === 'number' && Number.isFinite(raw.ease) ? Math.min(5, Math.max(MIN_EASE, raw.ease)) : undefined;
  if (typeof due !== 'string' || !DAY.test(due) || typeof born !== 'string' || !DAY.test(born) || typeof last !== 'string' || !DAY.test(last)) return undefined;
  if (interval === undefined || reps === undefined || lapses === undefined || ease === undefined) return undefined;
  return { due, interval, ease, reps, lapses, born, last };
}

/** How long a refused review-schedule save is left alone before it is tried again (a server that has not had its migration yet). */
export const REVISION_RETRY_MS = 30 * 60_000;
let revisionPausedUntil = 0;
/** For tests: forget that the account refused the review schedule. */
export const resetRevisionPause = () => {
  revisionPausedUntil = 0;
};

const revisionAdapter: Adapter = {
  key: 'revision',
  optional: true,
  // Not asked again for a while after the account refused it, so a server without the migration is not hit on every change.
  enabled: () => Date.now() >= revisionPausedUntil,
  onSkipped: () => {
    revisionPausedUntil = Date.now() + REVISION_RETRY_MS;
  },
  read: () => ({ cards: useRevisionStore.getState().cards }),
  apply: (doc) => {
    if (!isObj(doc.cards)) return;
    const cards: Record<string, CardState> = {};
    for (const [id, raw] of Object.entries(doc.cards)) {
      const state = id.length <= 200 ? validCardState(raw) : undefined;
      if (state) cards[id] = state;
    }
    useRevisionStore.setState({ cards });
  },
  // Reviews only add up, so it needs no reference copy.
  merge: (_base, local, remote) => mergeRevision(local, remote ?? local),
};

/* ------------------------------------------------------------------ the study log */

/** How long a refused study-log save is left alone before it is tried again (a server that has not had its migration yet). */
export const STUDYLOG_RETRY_MS = 30 * 60_000;
let studyLogPausedUntil = 0;
/** For tests: forget that the account refused the study log. */
export const resetStudyLogPause = () => {
  studyLogPausedUntil = 0;
};

const MAX_DEVICES_PER_DAY = 20;

/** One day of the study log from the account, or undefined when it is not well formed. Numbers are kept inside what a phone can produce. */
function validStudyDay(raw: unknown): StudyDay | undefined {
  if (!isObj(raw) || !isObj(raw.by)) return undefined;
  const entries = Object.entries(raw.by);
  if (entries.length > MAX_DEVICES_PER_DAY) return undefined;
  const by: StudyDay['by'] = {};
  let total = 0;
  for (const [id, e] of entries) {
    if (id.length === 0 || id.length > 60 || !Array.isArray(e) || e.length !== 2) return undefined;
    const seconds = whole(e[0], MAX_DAY_MINUTES * 60);
    const at = nonNegative(e[1]);
    if (seconds === undefined || at === undefined) return undefined;
    by[id] = [seconds, at];
    total += seconds;
  }
  if (total > MAX_DAY_MINUTES * 60) return undefined;
  const day: StudyDay = { by };
  if (typeof raw.note === 'string' && raw.note.length <= MAX_NOTE) {
    day.note = raw.note;
    day.noteAt = nonNegative(raw.noteAt) ?? 0;
  }
  return day;
}

const studyLogAdapter: Adapter = {
  key: 'studylog',
  optional: true,
  // Not asked again for a while after the account refused it, so a server without the migration is not hit on every change.
  enabled: () => Date.now() >= studyLogPausedUntil,
  onSkipped: () => {
    studyLogPausedUntil = Date.now() + STUDYLOG_RETRY_MS;
  },
  read: () => {
    const s = useStudyLog.getState();
    return { days: s.days, weeklyGoal: s.weeklyGoal, goalAt: s.goalAt, celebrated: s.celebrated };
  },
  apply: (doc) => {
    const patch: { days?: Record<string, StudyDay>; weeklyGoal?: number; goalAt?: number; celebrated?: Celebrated } = {};
    if (isObj(doc.days)) {
      const days: Record<string, StudyDay> = {};
      for (const [key, raw] of Object.entries(doc.days)) {
        const day = DAY.test(key) ? validStudyDay(raw) : undefined;
        if (day) days[key] = day;
      }
      const keys = Object.keys(days).sort();
      patch.days = keys.length <= KEEP_DAYS ? days : Object.fromEntries(keys.slice(-KEEP_DAYS).map((k) => [k, days[k]]));
    }
    if (typeof doc.weeklyGoal === 'number' && Number.isFinite(doc.weeklyGoal)) {
      patch.weeklyGoal = clampGoal(doc.weeklyGoal);
      patch.goalAt = nonNegative(doc.goalAt) ?? 0;
    }
    // A record never moves backwards: what this phone already celebrated stays celebrated.
    if (doc.celebrated !== undefined) patch.celebrated = mergeCelebrated(useStudyLog.getState().celebrated, doc.celebrated);
    if (Object.keys(patch).length > 0) useStudyLog.setState(patch);
  },
  // Time only adds up (per phone), so it needs no reference copy.
  merge: (_base, local, remote) => mergeStudyLog(local, remote ?? local),
};

/** True when this phone has changes the account has not seen: something differs from the last copy both agreed on. */
export function hasUnsyncedChanges(base: Partial<Record<Adapter['key'], Doc>>): boolean {
  return storeAdapters().some((a) => (!a.enabled || a.enabled()) && (base[a.key] === undefined || canonical(a.read()) !== canonical(base[a.key])));
}

/**
 * Removes one student's data from this phone, so the next person to sign in starts clean and cannot see it. Device
 * preferences (language, voice, sounds) stay. Only call this once the data is safely in the account, or the student has agreed.
 */
export function wipeLocalAccountData(): void {
  useUserStore.setState({ name: 'Student', avatar: null, email: null, totalXp: 0, xpLedger: {}, streak: 0, longestStreak: 0, lastActive: null, freezesEarned: 0, frozenDays: [], streakMilestone: null, pathStats: {}, lessonsDone: [], scores: {}, daily: {}, lastReward: null });
  usePapersStore.setState({ best: {}, last: null, sessions: {}, saved: [], downloads: {} });
  useMistakesStore.setState({ items: {}, lastReview: null, fixedToday: null });
  // Saved AI-written questions are made for this student's lessons and mistakes, so they go too.
  useQuestionBank.getState().clear();
  useAiPapers.getState().clear();
  // Exam attempts are this student's answers.
  useExams.getState().clear();
  useExamJobs.getState().clear();
  useTutorStore.getState().clearAll();
  useOnboardingStore.getState().reset();
  useAcademicStore.setState({ profile: null, epoch: 0 });
  // Being on the league board is a choice of this student's, so it must not carry over to whoever signs in next.
  useSettingsStore.setState({ leagueJoined: false });
  // Premium belongs to the account too: the next student on this phone must not get it.
  usePremiumStore.getState().reset();
  // The revision schedule is made of this student's own answers (it is kept on this phone only, for now).
  useRevisionStore.getState().reset();
  // So is what a student calculated and saved in Study Tools (history, favourites).
  useStudyToolsStore.getState().reset();
  // The Lab's discoveries, badges and quests are this student's too.
  useLabStore.getState().reset();
  // And their Practical Lab notebook, skills and lab XP record.
  usePracticalStore.getState().reset();
  // So are their code projects and practice progress.
  useCodeStore.getState().reset();
  useChallengeStore.getState().reset();
  // The time they studied (heat map, calendar, notes) belongs to them too.
  useStudyLog.getState().reset();
  // Their Learn choices: which course they study and their weekly lesson goal.
  useLearnStore.getState().reset();
  // Their invite code and friends, and their Mock Exam Day seat, papers and reminders.
  useInvite.getState().reset();
  void clearMockReminders();
  useMock.getState().reset();
  // What they practised by topic is theirs too (kept on this phone only).
  useTopicPractice.getState().reset();
  // And the minutes they focused in study rooms.
  useRoomStats.getState().reset();
  // Quiz battles: the flag choice and the rewards this phone already added.
  useQuizRoomPrefs.getState().reset();
  // Which replies a student has looked at is theirs too.
  useSeenStore.getState().reset();
  // Downloaded past papers (Premium ones among them) belong to the account too.
  wipeLibrary();
  // And what they did with each paper: ticks, hard questions, times and stamps.
  usePaperWork.getState().reset();
  // What they kept from Explore (saved books and papers, trivia scores), their starred SmartScan questions, the questions they
  // photographed and the revision cards they saved from Ollie's answers.
  useEduStore.setState({ books: [], papers: [], quizzes: [] });
  useScanFavourites.setState({ items: [] });
  useScanStore.setState({ history: [], pending: null, pendingLesson: null });
  useSavedCards.setState({ cards: {} });
  // Which tips Ollie already gave: the next student should get his welcome too.
  useOllieStore.setState({ lastShown: {}, snoozedUntil: {}, lastAnyAt: 0, day: '', count: 0 });
  // What Home already celebrated: left over, the next student's first look at Home could fake a level up.
  useHomeMoments.getState().reset();
  useCommunityMoments.getState().reset();
  useAppMoments.getState().reset();
  // And the days they answered Ollie's question of the day.
  useDailyQuestion.getState().reset();
  // Which badges were already sent to the inbox: left over, the next student's badges would never reach theirs. Loaded only here,
  // because that module also holds a screen hook.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useMilestoneStore } = require('@/notifications/milestones') as typeof import('@/notifications/milestones');
  useMilestoneStore.setState({ badges: null, leagueAsked: null });
}
