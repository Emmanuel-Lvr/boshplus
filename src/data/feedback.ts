import { english, type StringKey, type Translate } from '@/i18n';
import { STREAK_MILESTONE_STEP } from '@/lib/streak-milestones';
import type { Reward } from '@/store/user';

const SOURCE_TAG: Record<Reward['source'], StringKey> = {
  quiz: 'fb.tagQuiz',
  paper: 'fb.tagPaper',
  review: 'fb.tagReview',
  lesson: 'fb.tagLesson',
  trial: 'fb.tagTrial',
};

/** Words for the top of the result; never shames a low score. */
export function rewardCopy(r: Reward, name: string, t: Translate = english) {
  const leveledUp = r.toLevel > r.fromLevel;
  const pct = r.answered ? r.correct / r.answered : 1;
  const cheer = pct >= 0.8 ? t('fb.cheerGreat', { name }) : pct >= 0.5 ? t('fb.cheerNice', { name }) : t('fb.cheerKeep');
  return {
    leveledUp,
    tag: t(SOURCE_TAG[r.source]),
    title: leveledUp ? t('fb.levelUp', { n: r.toLevel }) : r.answered ? cheer : t('fb.wellDone', { name }),
    /** A line for a session with no questions to score; the score ring says the rest. */
    body: r.source === 'trial' ? t('fb.trialBody') : r.source === 'lesson' ? t(r.xp ? 'fb.lessonBody' : 'fb.lessonAgainBody') : null,
  };
}

/** Streak milestones are every five days, the same as the celebration screen (see src/lib/streak-milestones.ts). */
export function streakCopy(streak: number, extended: boolean) {
  const reached = Math.floor(Math.max(streak, 0) / STREAK_MILESTONE_STEP) * STREAK_MILESTONE_STEP;
  const next = reached + STREAK_MILESTONE_STEP;
  const start = reached || 0;
  const pct = next === start ? 100 : Math.round(((streak - start) / (next - start)) * 100);
  return {
    title: `${streak}-Day Study Streak!`,
    subtitle: streak >= 7 ? 'Unstoppable Habit' : extended ? 'Streak Extended' : 'Already Counted Today',
    detail: extended ? 'Come back tomorrow to keep the fire burning.' : "You’ve already studied today. See you tomorrow!",
    reached,
    next,
    pct,
  };
}
