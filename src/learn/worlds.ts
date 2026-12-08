import type { StringKey } from '@/i18n/strings';

/* Board "Unit worlds": a unit can have its own scene and colour for the banner at the top of the Learn path. Units without
   one keep the standard banner (deep blue with Ollie reading), so every course works while pictures are still to be made. */

export interface UnitWorld {
  /** The scene shown on the right of the banner (transparent picture). */
  picture: number;
  /** The world's name, shown after "Unit n ·" in place of the unit title (the header already names the unit). */
  name: StringKey;
  /** Banner colour, its lower edge, and the colour of the blurb on it. */
  bg: string;
  edge: string;
  sub: string;
}

const WORLDS: Record<string, UnitWorld> = {
  'maths-al-1': { picture: require('../../assets/images/worlds/world-maths-al-1.webp'), name: 'lp.world.maths-al-1', bg: '#2f3a85', edge: '#1f2660', sub: '#c9ceff' },
  'maths-al-2': { picture: require('../../assets/images/worlds/world-maths-al-2.webp'), name: 'lp.world.maths-al-2', bg: '#4b2a8f', edge: '#321c63', sub: '#ddd0ff' },
  'maths-al-3': { picture: require('../../assets/images/worlds/world-maths-al-3.webp'), name: 'lp.world.maths-al-3', bg: '#0f5d63', edge: '#083f43', sub: '#c3f1f2' },
  'maths-al-4': { picture: require('../../assets/images/worlds/world-maths-al-4.webp'), name: 'lp.world.maths-al-4', bg: '#8a3b12', edge: '#5e270b', sub: '#ffe1cc' },
};

/** The world for a unit, or null when the unit has none yet. */
export function unitWorld(unitId: string | null | undefined): UnitWorld | null {
  return unitId ? (WORLDS[unitId] ?? null) : null;
}
