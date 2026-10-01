import type { Reward } from '@/store/user';

const SOURCE_TAG: Record<Reward['source'], string> = {
  quiz: 'Quiz Complete',
  paper: 'Paper Complete',
  review: 'Review Complete',
  lesson: 'Lesson Complete',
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
      title: `LEVEL ${r.toLevel} UNLOCKED! 🎓`,
      body: `Outstanding work, ${name}! You earned +${r.xp} XP${score ? ` with ${score}` : ''}.`,
    };
  }
  return {
    leveledUp,
    tag: SOURCE_TAG[r.source],
    title: r.xp ? `+${r.xp} XP EARNED` : 'WELL DONE!',
    body: r.source === 'lesson' ? (r.xp ? `Lesson done, ${name}. Keep the momentum going.` : `Lesson revisited, ${name}. Revision keeps it fresh.`) : `${cheer}, ${name}. ${score}.`,
  };
}

/** Streak lengths worth celebrating, in order. */
const MILESTONES = [3, 7, 14, 21, 30, 60, 100, 365];

export function streakCopy(streak: number, extended: boolean) {
  const reached = [...MILESTONES].reverse().find((m) => streak >= m) ?? 0;
  const next = MILESTONES.find((m) => m > streak) ?? streak;
  const start = reached || 0;
  const pct = next === start ? 100 : Math.round(((streak - start) / (next - start)) * 100);
  return {
    title: `${streak}-Day Study Streak!`,
    subtitle: streak >= 7 ? 'Unstoppable Habit 🔥' : extended ? 'Streak Extended 🔥' : 'Already Counted Today 🔥',
    detail: extended ? 'Come back tomorrow to keep the fire burning.' : "You've already studied today. See you tomorrow!",
    reached,
    next,
    pct,
  };
}

export const offline = {
  title: '100% Offline Ready',
  subtitle: 'Low-Bandwidth Resilient Engine',
  stats: [
    { label: 'Locally Cached', value: '40 Lessons', note: 'Complete offline texts' },
    { label: 'Instant Practice', value: '120 Questions', note: 'Auto-graded on-device' },
  ],
  syncNote: 'Auto-syncs XP & national leaderboard rank seamlessly when connected to Wi-Fi or MTN/Orange Mobile Data.',
};
