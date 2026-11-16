import type { ElementCategory } from '@/studytools/chemistry/elements';

/**
 * One fill per category, chosen to stay distinct from each other and readable with dark text in light and dark mode.
 * Colour is never the only cue: the legend, the filter and the detail screen all name the category too.
 */
export const CATEGORY_FILL: Record<ElementCategory, string> = {
  'alkali-metal': '#FF9E9E',
  'alkaline-earth-metal': '#FFC37A',
  'transition-metal': '#9FC5FF',
  'post-transition-metal': '#A7E3D1',
  metalloid: '#D6E87A',
  nonmetal: '#8FE3A0',
  halogen: '#F2A6E8',
  'noble-gas': '#C7B3FF',
  lanthanide: '#FFE27A',
  actinide: '#FFB3C7',
};

/** Text on every fill above. */
export const ELEMENT_INK = '#14142B';

export interface ElementTint {
  /** The pastel tile. */
  bg: string;
  /** The solid lip under the tile. */
  lip: string;
  /** Atomic number, symbol and mass, from light to dark. */
  num: string;
  sym: string;
  mass: string;
}

/**
 * The periodic table's pastel tiles, one hue per family: a soft tile, a stronger lip under it and three inks of the same hue
 * (Tailwind's rose, orange, purple, indigo, teal, emerald, amber, pink, yellow and fuchsia scales).
 */
export const ELEMENT_TINT: Record<ElementCategory, ElementTint> = {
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

/** The kit tone each family wears in the redesigned table and on the element pages. */
export const ELEMENT_TONE: Record<ElementCategory, 'orange' | 'gold' | 'violet' | 'pink' | 'mint' | 'teal' | 'lime' | 'rose' | 'cyan' | 'blue'> = {
  'alkali-metal': 'orange',
  'alkaline-earth-metal': 'gold',
  'transition-metal': 'blue',
  'post-transition-metal': 'cyan',
  metalloid: 'teal',
  nonmetal: 'mint',
  halogen: 'pink',
  'noble-gas': 'violet',
  lanthanide: 'lime',
  actinide: 'rose',
};
