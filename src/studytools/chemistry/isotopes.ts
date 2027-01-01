import type { ChemicalElement } from './elements';

/**
 * The commonest natural isotope, where rounding the atomic mass gives another one (or one that does not exist in nature):
 * copper's mass is 63.546, but there is no copper-64 in a copper wire, it is copper-63 and copper-65.
 */
const COMMONEST: Readonly<Record<number, number>> = {
  28: 58, 29: 63, 30: 64, 31: 69, 32: 74, 34: 80, 35: 79, 40: 90, 42: 98, 44: 102, 47: 107, 48: 114, 50: 120, 51: 121, 52: 130, 54: 132, 56: 138, 60: 142, 62: 152, 63: 153, 64: 158, 66: 164, 68: 166, 70: 174, 72: 180, 75: 187, 76: 192, 77: 193, 80: 202, 81: 205, 82: 208,
};

export const commonestIsotope = (e: Pick<ChemicalElement, 'number' | 'mass'>): number => COMMONEST[e.number] ?? Math.round(e.mass);
