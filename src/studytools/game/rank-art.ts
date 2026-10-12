/** The emblem for each Study Lab rank (see `RANKS` in lab.ts). Every `require` is static so Metro can bundle it. */
export const LAB_RANK_ART: Record<string, number> = {
  'Lab Rookie': require('../../../assets/images/lab-ranks/labrank-1-lab-rookie.webp'),
  Tinkerer: require('../../../assets/images/lab-ranks/labrank-2-tinkerer.webp'),
  Explorer: require('../../../assets/images/lab-ranks/labrank-3-explorer.webp'),
  Analyst: require('../../../assets/images/lab-ranks/labrank-4-analyst.webp'),
  Researcher: require('../../../assets/images/lab-ranks/labrank-5-researcher.webp'),
  Scientist: require('../../../assets/images/lab-ranks/labrank-6-scientist.webp'),
  Professor: require('../../../assets/images/lab-ranks/labrank-7-professor.webp'),
};

/** The emblem for a Lab rank by its name, or undefined for a name with no art (callers then draw the rank's icon). */
export const labRankArt = (name: string): number | undefined => LAB_RANK_ART[name];
