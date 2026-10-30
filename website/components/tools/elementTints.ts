/**
 * The periodic table's pastel tiles, one hue per family: the same colours as the app (src/components/studytools/elementColors.ts).
 * The tiles stay light in dark mode too, with dark text, so they read the same everywhere. Colour is never the only cue:
 * the legend and each element's page name the family in words.
 */
export const ELEMENT_TINT: Record<string, { bg: string; lip: string; num: string; sym: string; mass: string }> = {
  'alkali-metal': { bg: '#fff1f2', lip: '#fecdd3', num: '#9f1239', sym: '#4c0519', mass: '#be123c' },
  'alkaline-earth-metal': { bg: '#fff7ed', lip: '#fed7aa', num: '#9a3412', sym: '#431407', mass: '#c2410c' },
  'transition-metal': { bg: '#faf5ff', lip: '#e9d5ff', num: '#6b21a8', sym: '#3b0764', mass: '#7e22ce' },
  'post-transition-metal': { bg: '#eef2ff', lip: '#c7d2fe', num: '#3730a3', sym: '#1e1b4b', mass: '#4338ca' },
  metalloid: { bg: '#f0fdfa', lip: '#99f6e4', num: '#115e59', sym: '#042f2e', mass: '#0f766e' },
  nonmetal: { bg: '#ecfdf5', lip: '#86efac', num: '#065f46', sym: '#022c22', mass: '#047857' },
  halogen: { bg: '#fdf2f8', lip: '#fbcfe8', num: '#9d174d', sym: '#500724', mass: '#be185d' },
  'noble-gas': { bg: '#fffbeb', lip: '#fde68a', num: '#92400e', sym: '#451a03', mass: '#b45309' },
  lanthanide: { bg: '#fefce8', lip: '#fef08a', num: '#854d0e', sym: '#422006', mass: '#a16207' },
  actinide: { bg: '#fdf4ff', lip: '#f5d0fe', num: '#86198f', sym: '#4a044e', mass: '#a21caf' },
};

/** The family order used by the legend (the app's CATEGORY_ORDER). */
export const CATEGORY_ORDER = [
  'alkali-metal',
  'alkaline-earth-metal',
  'transition-metal',
  'post-transition-metal',
  'metalloid',
  'nonmetal',
  'halogen',
  'noble-gas',
  'lanthanide',
  'actinide',
] as const;
