/** The emblem for each Study Lab rank (see `RANKS` in lab.ts). Every `require` is static so Metro can bundle it. */
export const LAB_RANK_ART: Record<string, number> = {
  'Lab Rookie': require('../../../assets/images/lab-ranks/labrank-1-lab-rookie.png'),
  Tinkerer: require('../../../assets/images/lab-ranks/labrank-2-tinkerer.png'),
  Explorer: require('../../../assets/images/lab-ranks/labrank-3-explorer.png'),
  Analyst: require('../../../assets/images/lab-ranks/labrank-4-analyst.png'),
  Researcher: require('../../../assets/images/lab-ranks/labrank-5-researcher.png'),
  Scientist: require('../../../assets/images/lab-ranks/labrank-6-scientist.png'),
  Professor: require('../../../assets/images/lab-ranks/labrank-7-professor.png'),
};

/** The emblem for a Lab rank by its name, or undefined for a name with no art (callers then draw the rank's icon). */
export const labRankArt = (name: string): number | undefined => LAB_RANK_ART[name];
