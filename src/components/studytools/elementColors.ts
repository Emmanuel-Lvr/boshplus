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
