import { levelTitle } from '@/data/home';

/** The emblem for each rank title (see `levelTitle` in src/data/home.ts). Every `require` is static so Metro can bundle it. */
export const RANK_ART = {
  Rookie: require('../assets/images/ranks/rank-1-rookie.png'),
  Learner: require('../assets/images/ranks/rank-2-learner.png'),
  Scholar: require('../assets/images/ranks/rank-3-scholar.png'),
  Knight: require('../assets/images/ranks/rank-4-knight.png'),
  Champion: require('../assets/images/ranks/rank-5-champion.png'),
  Master: require('../assets/images/ranks/rank-6-master.png'),
  Legend: require('../assets/images/ranks/rank-7-legend.png'),
} as const;

export type RankTitle = keyof typeof RANK_ART;

/** The emblem for a level. The level number is never drawn on the art, so one image serves every level of its rank. */
export const rankArt = (level: number) => RANK_ART[levelTitle(level).title as RankTitle];
