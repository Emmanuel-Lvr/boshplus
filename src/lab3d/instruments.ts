/**
 * The 44 instruments of the 3D bench (canvas "3D Virtual Lab", the Instrument Studio): the key the bench page opens,
 * which lab it belongs to, its name, the short line under the name, and a picture of the real 3D model (taken from the
 * studio, shown while the 3D view loads and in lists).
 */

export type Lab3DLab = 'chemistry' | 'physics' | 'biology';

export interface Instrument3D {
  key: string;
  lab: Lab3DLab;
  title: string;
  small: string;
  thumb: number;
}

/** [key, title, small line] for each lab, in the studio's own order. */
type Row = [string, string, string];

const ROWS: Record<Lab3DLab, Row[]> = {
  chemistry: [
    ['titration', 'Burette and conical flask', 'Titration'],
    ['bunsen', 'Bunsen burner', 'Air hole and flame'],
    ['beaker', 'Beaker', '250 cm³, with spout'],
    ['pipette', 'Pipette', '25.0 cm³ bulb pipette'],
    ['cylinder', 'Measuring cylinder', '100 cm³, 1 cm³ divisions'],
    ['testtubes', 'Test tubes in a rack', 'Precipitates and colours'],
    ['funnel', 'Filter funnel', 'With folded filter paper'],
    ['sepfunnel', 'Separating funnel', 'Two immiscible liquids'],
    ['condenser', 'Liebig condenser', 'Water jacket'],
    ['distillation', 'Distillation set', 'Flask, thermometer, condenser'],
    ['crucible', 'Crucible and lid', 'On a pipe-clay triangle'],
    ['balance', 'Analytical balance', 'Reads 0.001 g'],
    ['basin', 'Evaporating basin', 'Crystallising a salt'],
  ],
  physics: [
    ['vernier', 'Vernier calipers', 'Reads 0.01 cm'],
    ['micrometer', 'Micrometer screw gauge', 'Reads 0.01 mm'],
    ['ammeter', 'Ammeter', '0–1 A, in series'],
    ['voltmeter', 'Voltmeter', '0–3 V, in parallel'],
    ['pendulum', 'Simple pendulum', 'T = 2π√(l/g)'],
    ['metrerule', 'Metre rule', '0–100 cm, 1 mm divisions'],
    ['rheostat', 'Rheostat', '0–20 Ω, sliding contact'],
    ['resistors', 'Resistors', 'Colour-coded, ±5%'],
    ['convexlens', 'Convex lens', 'Converging, f = 10 or 15 cm'],
    ['concavelens', 'Concave lens', 'Diverging, f = −10 cm'],
    ['prism', 'Glass prism', 'Refraction and dispersion'],
    ['raybox', 'Ray box', '1 or 3 slits'],
    ['springbalance', 'Spring balance', '0–10 N, 0.2 N divisions'],
    ['slottedmasses', 'Slotted masses', '100 g on a hanger'],
    ['retortstand', 'Retort stand', 'Base, rod, boss, clamp'],
    ['stopwatch', 'Digital stopwatch', 'Reads 0.01 s'],
    ['cells', 'Dry cells in a holder', '2 × 1.5 V in series'],
  ],
  biology: [
    ['microscope', 'Light microscope', '×40 to ×400'],
    ['slides', 'Slide and coverslip', 'Mounting a specimen'],
    ['petri', 'Petri dish', 'Nutrient agar with colonies'],
    ['tray', 'Dissecting tray', 'Wax-filled, with pins'],
    ['forceps', 'Forceps', 'Fine-point, stainless'],
    ['scalpel', 'Scalpel', 'No. 3 handle, No. 10 blade'],
    ['specimenjar', 'Specimen jar', 'Earthworm, preserved'],
    ['animals', 'Animal specimens', 'Worm, fish, frog'],
    ['torso', 'Human torso model', 'Removable organs'],
    ['flower', 'Flower', 'Insect-pollinated'],
    ['plant', 'Plant specimen', 'Dicot, with stem section'],
    ['dropper', 'Dropper bottle', 'Iodine solution'],
    ['waterbath', 'Water bath', 'Thermostatic, 20–100 °C'],
    ['thermometer', 'Thermometer', '−10 to 110 °C, 1 °C divisions'],
  ],
};

/* Metro needs each picture named in full, so the 44 are listed here rather than built from the keys. */
const THUMBS: Record<string, number> = {
  titration: require('../../assets/images/lab3d/titration.jpg'),
  bunsen: require('../../assets/images/lab3d/bunsen.jpg'),
  beaker: require('../../assets/images/lab3d/beaker.jpg'),
  pipette: require('../../assets/images/lab3d/pipette.jpg'),
  cylinder: require('../../assets/images/lab3d/cylinder.jpg'),
  testtubes: require('../../assets/images/lab3d/testtubes.jpg'),
  funnel: require('../../assets/images/lab3d/funnel.jpg'),
  sepfunnel: require('../../assets/images/lab3d/sepfunnel.jpg'),
  condenser: require('../../assets/images/lab3d/condenser.jpg'),
  distillation: require('../../assets/images/lab3d/distillation.jpg'),
  crucible: require('../../assets/images/lab3d/crucible.jpg'),
  balance: require('../../assets/images/lab3d/balance.jpg'),
  basin: require('../../assets/images/lab3d/basin.jpg'),
  vernier: require('../../assets/images/lab3d/vernier.jpg'),
  micrometer: require('../../assets/images/lab3d/micrometer.jpg'),
  ammeter: require('../../assets/images/lab3d/ammeter.jpg'),
  voltmeter: require('../../assets/images/lab3d/voltmeter.jpg'),
  pendulum: require('../../assets/images/lab3d/pendulum.jpg'),
  metrerule: require('../../assets/images/lab3d/metrerule.jpg'),
  rheostat: require('../../assets/images/lab3d/rheostat.jpg'),
  resistors: require('../../assets/images/lab3d/resistors.jpg'),
  convexlens: require('../../assets/images/lab3d/convexlens.jpg'),
  concavelens: require('../../assets/images/lab3d/concavelens.jpg'),
  prism: require('../../assets/images/lab3d/prism.jpg'),
  raybox: require('../../assets/images/lab3d/raybox.jpg'),
  springbalance: require('../../assets/images/lab3d/springbalance.jpg'),
  slottedmasses: require('../../assets/images/lab3d/slottedmasses.jpg'),
  retortstand: require('../../assets/images/lab3d/retortstand.jpg'),
  stopwatch: require('../../assets/images/lab3d/stopwatch.jpg'),
  cells: require('../../assets/images/lab3d/cells.jpg'),
  microscope: require('../../assets/images/lab3d/microscope.jpg'),
  slides: require('../../assets/images/lab3d/slides.jpg'),
  petri: require('../../assets/images/lab3d/petri.jpg'),
  tray: require('../../assets/images/lab3d/tray.jpg'),
  forceps: require('../../assets/images/lab3d/forceps.jpg'),
  scalpel: require('../../assets/images/lab3d/scalpel.jpg'),
  specimenjar: require('../../assets/images/lab3d/specimenjar.jpg'),
  animals: require('../../assets/images/lab3d/animals.jpg'),
  torso: require('../../assets/images/lab3d/torso.jpg'),
  flower: require('../../assets/images/lab3d/flower.jpg'),
  plant: require('../../assets/images/lab3d/plant.jpg'),
  dropper: require('../../assets/images/lab3d/dropper.jpg'),
  waterbath: require('../../assets/images/lab3d/waterbath.jpg'),
  thermometer: require('../../assets/images/lab3d/thermometer.jpg'),
};

export const LAB3D_LABS: { id: Lab3DLab; name: string }[] = [
  { id: 'chemistry', name: 'Chemistry' },
  { id: 'physics', name: 'Physics' },
  { id: 'biology', name: 'Biology' },
];

export const INSTRUMENTS: Instrument3D[] = LAB3D_LABS.flatMap(({ id: lab }) => ROWS[lab].map(([key, title, small]) => ({ key, lab, title, small, thumb: THUMBS[key] })));

export const findInstrument = (key: string | undefined): Instrument3D | undefined => INSTRUMENTS.find((i) => i.key === key);

export const instrumentsIn = (lab: Lab3DLab): Instrument3D[] => INSTRUMENTS.filter((i) => i.lab === lab);

/** Instruments whose name, line or lab matches the search (every word must match somewhere). */
export function searchInstruments(query: string, list: Instrument3D[] = INSTRUMENTS): Instrument3D[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return list;
  return list.filter((i) => {
    const hay = `${i.title} ${i.small} ${i.lab} ${i.key}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
