import { levelTitle } from '@/data/home';

/** The emblem for each rank title (see `levelTitle` in src/data/home.ts). Every `require` is static so Metro can bundle it. */
export const RANK_ART = {
  Rookie: require('../assets/images/ranks/rank-1-rookie.webp'),
  Learner: require('../assets/images/ranks/rank-2-learner.webp'),
  Scholar: require('../assets/images/ranks/rank-3-scholar.webp'),
  Knight: require('../assets/images/ranks/rank-4-knight.webp'),
  Champion: require('../assets/images/ranks/rank-5-champion.webp'),
  Master: require('../assets/images/ranks/rank-6-master.webp'),
  Legend: require('../assets/images/ranks/rank-7-legend.webp'),
} as const;

export type RankTitle = keyof typeof RANK_ART;

/** The emblem for a level. The level number is never drawn on the art, so one image serves every level of its rank. */
export const rankArt = (level: number) => RANK_ART[levelTitle(level).title as RankTitle];
