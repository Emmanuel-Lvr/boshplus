/**
 * Which 3D instruments each practical uses (canvas "3D Virtual Lab", page "Practical Lab in 3D"). The first one is the
 * practical's main instrument: it opens on the 3D bench at the top of the practical and stands for it in lists. A few
 * practicals use apparatus the bench has no model of yet (a bare spring, a glass block, a capacitor, a tuning fork, a
 * potometer, a quadrat, chromatography paper, a polystyrene cup); for those the nearest real instruments are listed.
 */

import { findInstrument, type Instrument3D } from './instruments';

const KIT: Record<string, string[]> = {
  // O Level chemistry
  'o-acid-alkali': ['titration', 'pipette', 'beaker'],
  'o-cations': ['testtubes', 'dropper'],
  'o-anions': ['testtubes', 'dropper'],
  'o-gases': ['testtubes', 'bunsen'],
  'o-flame': ['bunsen'],
  'o-rate': ['stopwatch', 'beaker', 'cylinder'],
  'o-temp-change': ['thermometer', 'cylinder'],
  'o-crystals': ['basin', 'bunsen', 'funnel', 'beaker'],
  'o-chromatography': ['beaker'],
  // A Level chemistry
  'a-redox': ['titration', 'pipette'],
  'a-iodine': ['titration', 'pipette', 'dropper'],
  'a-back': ['titration', 'balance', 'pipette'],
  'a-organic': ['testtubes', 'dropper', 'waterbath'],
  'a-transition': ['testtubes', 'dropper'],
  'a-halides': ['testtubes', 'dropper'],
  'a-hess': ['thermometer', 'balance', 'cylinder'],
  'a-order': ['stopwatch', 'beaker', 'pipette'],
  'a-aspirin': ['funnel', 'beaker', 'bunsen', 'thermometer'],
  // O Level physics
  'o-hooke': ['springbalance', 'slottedmasses', 'metrerule', 'retortstand'],
  'o-pendulum': ['pendulum', 'stopwatch', 'metrerule'],
  'o-moments': ['metrerule', 'slottedmasses'],
  'o-refraction': ['raybox', 'prism'],
  'o-ohm': ['ammeter', 'voltmeter', 'rheostat', 'cells', 'resistors'],
  'o-lens': ['convexlens', 'raybox', 'metrerule'],
  'o-density': ['cylinder', 'balance'],
  'o-cooling': ['thermometer', 'beaker', 'stopwatch'],
  // A Level physics
  'a-young': ['micrometer', 'slottedmasses', 'metrerule'],
  'a-resistivity': ['voltmeter', 'micrometer', 'ammeter', 'metrerule'],
  'a-internal': ['cells', 'ammeter', 'voltmeter', 'rheostat'],
  'a-mass-spring': ['slottedmasses', 'stopwatch', 'retortstand'],
  'a-resonance': ['cylinder', 'beaker'],
  'a-grating': ['prism', 'raybox'],
  'a-capacitor': ['voltmeter', 'cells', 'stopwatch', 'resistors'],
  // O Level biology
  'o-food': ['testtubes', 'dropper', 'waterbath'],
  'o-osmosis': ['balance', 'scalpel', 'petri'],
  'o-enzymes': ['waterbath', 'testtubes', 'dropper', 'stopwatch'],
  'o-transpiration': ['plant', 'stopwatch'],
  'o-onion': ['microscope', 'slides', 'scalpel', 'forceps'],
  'o-cheek': ['microscope', 'slides', 'dropper'],
  'o-flower': ['flower', 'scalpel', 'forceps'],
  'o-leaf-starch': ['beaker', 'bunsen', 'dropper', 'petri'],
  'o-germination': ['petri', 'testtubes'],
  // A Level biology
  'a-nonreducing': ['testtubes', 'waterbath', 'dropper'],
  'a-catalase': ['cylinder', 'testtubes', 'stopwatch'],
  'a-photosynthesis': ['plant', 'stopwatch', 'metrerule'],
  'a-water-potential': ['balance', 'scalpel', 'petri'],
  'a-respirometer': ['testtubes', 'metrerule'],
  'a-mitosis': ['microscope', 'slides', 'forceps'],
  'a-graticule': ['microscope', 'slides'],
  'a-tissue': ['microscope', 'slides', 'scalpel'],
  'a-pigments': ['beaker', 'dropper'],
  'a-quadrat': ['tray'],
};

/** The 3D instruments for a practical, main one first (none for an unknown id). */
export function kitFor(id: string | undefined): Instrument3D[] {
  return (KIT[id ?? ''] ?? []).map((k) => findInstrument(k)).filter((x): x is Instrument3D => !!x);
}

/** The practical's main 3D instrument. */
export const mainInstrument = (id: string | undefined): Instrument3D | undefined => kitFor(id)[0];

/** Every practical id that has a 3D kit (for tests). */
export const KIT_IDS = Object.keys(KIT);

/** The practicals that use an instrument, by id. */
export const practicalsUsing = (key: string): string[] => KIT_IDS.filter((id) => KIT[id].includes(key));
