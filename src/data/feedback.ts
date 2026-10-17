import { STREAK_MILESTONE_STEP } from '@/lib/streak-milestones';
import type { Reward } from '@/store/user';

const SOURCE_TAG: Record<Reward['source'], string> = {
  quiz: 'Quiz Complete',
  paper: 'Paper Complete',
  review: 'Review Complete',
  lesson: 'Lesson Complete',
  trial: 'Trial Complete',
};

/** Words for the reward card; never shames a low score. */
export function rewardCopy(r: Reward, name: string) {
  const leveledUp = r.toLevel > r.fromLevel;
  const score = r.answered ? `${r.correct} of ${r.answered} correct` : '';
  const pct = r.answered ? r.correct / r.answered : 1;
  const cheer = pct >= 0.8 ? 'Outstanding work' : pct >= 0.5 ? 'Nice work' : 'Every attempt builds your memory';

  if (leveledUp) {
    return {
      leveledUp,
      tag: 'Rank Ascent Unlocked',
      title: `LEVEL ${r.toLevel} UNLOCKED!`,
      body: `Outstanding work, ${name}! You earned +${r.xp} XP${score ? ` with ${score}` : ''}.`,
    };
  }
  return {
    leveledUp,
    tag: SOURCE_TAG[r.source],
    title: r.xp ? `+${r.xp} XP EARNED` : 'WELL DONE!',
    body: r.source === 'trial' ? `Trial cleared, ${name}. A fresh one is waiting for you tomorrow.` : r.source === 'lesson' ? (r.xp ? `Lesson done, ${name}. Keep the momentum going.` : `Lesson revisited, ${name}. Revision keeps it fresh.`) : `${cheer}, ${name}. ${score}.`,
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
    detail: extended ? 'Come back tomorrow to keep the fire burning.' : "You've already studied today. See you tomorrow!",
    reached,
    next,
    pct,
  };
}
