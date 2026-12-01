/**
 * The badges' medals (assets/images/lab-badges): full colour once earned, a faded grey copy of the same medal until then.
 * Every badge has its medal; a badge added later without one keeps its icon.
 */
export const BADGE_ART: Record<string, { on: number; off: number } | undefined> = {
  'code-champion': { on: require('../../../assets/images/lab-badges/code-champion.webp'), off: require('../../../assets/images/lab-badges/code-champion-locked.webp') },
  'steady-focus': { on: require('../../../assets/images/lab-badges/steady-focus.webp'), off: require('../../../assets/images/lab-badges/steady-focus-locked.webp') },
  'deep-focus': { on: require('../../../assets/images/lab-badges/deep-focus.webp'), off: require('../../../assets/images/lab-badges/deep-focus-locked.webp') },
  'trial-rookie': { on: require('../../../assets/images/lab-badges/trial-rookie.webp'), off: require('../../../assets/images/lab-badges/trial-rookie-locked.webp') },
  'perfect-score': { on: require('../../../assets/images/lab-badges/perfect-score.webp'), off: require('../../../assets/images/lab-badges/perfect-score-locked.webp') },
  'lab-regular': { on: require('../../../assets/images/lab-badges/lab-regular.webp'), off: require('../../../assets/images/lab-badges/lab-regular-locked.webp') },
  'chest-champ': { on: require('../../../assets/images/lab-badges/chest-champion.webp'), off: require('../../../assets/images/lab-badges/chest-champion-locked.webp') },
  'balancer': { on: require('../../../assets/images/lab-badges/balancer.webp'), off: require('../../../assets/images/lab-badges/balancer-locked.webp') },
  'element-collector': { on: require('../../../assets/images/lab-badges/element-collector.webp'), off: require('../../../assets/images/lab-badges/element-collector-locked.webp') },
  'element-hunter': { on: require('../../../assets/images/lab-badges/element-hunter.webp'), off: require('../../../assets/images/lab-badges/element-hunter-locked.webp') },
  'first-spark': { on: require('../../../assets/images/lab-badges/first-spark.webp'), off: require('../../../assets/images/lab-badges/first-spark-locked.webp') },
  'formula-fan': { on: require('../../../assets/images/lab-badges/formula-fan.webp'), off: require('../../../assets/images/lab-badges/formula-fan-locked.webp') },
  'formula-vault': { on: require('../../../assets/images/lab-badges/formula-vault.webp'), off: require('../../../assets/images/lab-badges/formula-vault-locked.webp') },
  'mole-master': { on: require('../../../assets/images/lab-badges/mole-master.webp'), off: require('../../../assets/images/lab-badges/mole-master-locked.webp') },
  'number-cruncher': { on: require('../../../assets/images/lab-badges/number-cruncher.webp'), off: require('../../../assets/images/lab-badges/number-cruncher-locked.webp') },
  'periodic-pro': { on: require('../../../assets/images/lab-badges/periodic-pro.webp'), off: require('../../../assets/images/lab-badges/periodic-pro-locked.webp') },
  'plotter': { on: require('../../../assets/images/lab-badges/plotter.webp'), off: require('../../../assets/images/lab-badges/plotter-locked.webp') },
  'problem-solver': { on: require('../../../assets/images/lab-badges/problem-solver.webp'), off: require('../../../assets/images/lab-badges/problem-solver-locked.webp') },
  'toolbox-tour': { on: require('../../../assets/images/lab-badges/toolbox-tour.webp'), off: require('../../../assets/images/lab-badges/toolbox-tour-locked.webp') },
  'unit-hopper': { on: require('../../../assets/images/lab-badges/unit-hopper.webp'), off: require('../../../assets/images/lab-badges/unit-hopper-locked.webp') },
  'unit-master': { on: require('../../../assets/images/lab-badges/unit-master.webp'), off: require('../../../assets/images/lab-badges/unit-master-locked.webp') },
};

/** A Lab badge's medal in colour, or undefined for a badge with no medal yet. */
export const labBadgeArt = (id: string): number | undefined => BADGE_ART[id]?.on;
