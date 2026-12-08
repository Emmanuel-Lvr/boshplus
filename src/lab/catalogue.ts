/**
 * Every practical in the Practical Lab (canvas "every practical", board Main): the GCE O Level Form 5 and A Level Upper
 * Sixth practicals in Chemistry, Physics and Biology, each run by one of five lab engines. A few open the older, fuller
 * screens (the acid–alkali titration, food tests, the pendulum); the rest open their engine with the practical's id.
 */

import type { Href } from 'expo-router';

import type { LabSubject } from './store';

export type LabLevel = 'o' | 'a';
export type LabEngine = 'titration' | 'tube' | 'plot' | 'scope' | 'steps';

export interface CataloguePractical {
  id: string;
  level: LabLevel;
  subject: LabSubject;
  engine: LabEngine;
  title: string;
  desc: string;
  /** Where it opens: an engine screen with `?id=`, or an older screen of its own. */
  href: Href;
}

export const ENGINE_ORDER: LabEngine[] = ['titration', 'tube', 'plot', 'scope', 'steps'];

export const ENGINES: Record<LabEngine, { name: string; icon: string; route: string }> = {
  titration: { name: 'Titration', icon: 'water_drop', route: '/study-tools/practical/redox' },
  tube: { name: 'Test-tube analysis', icon: 'labs', route: '/study-tools/practical/tests' },
  plot: { name: 'Measure and plot', icon: 'show_chart', route: '/study-tools/practical/plot' },
  scope: { name: 'Microscope and drawing', icon: 'biotech', route: '/study-tools/practical/scope' },
  steps: { name: 'Step-by-step', icon: 'format_list_numbered', route: '/study-tools/practical/steps' },
};

export const LEVELS: Record<LabLevel, { name: string; form: string; tag: string }> = {
  o: { name: 'O Level', form: 'Form 5', tag: 'O LEVEL' },
  a: { name: 'A Level', form: 'Upper Sixth', tag: 'A LEVEL' },
};

export const LAB_SUBJECTS: { id: LabSubject; name: string; short: string; icon: string }[] = [
  { id: 'chemistry', name: 'Chemistry', short: 'CHEMISTRY', icon: 'science' },
  { id: 'physics', name: 'Physics', short: 'PHYSICS', icon: 'speed' },
  { id: 'biology', name: 'Biology', short: 'BIOLOGY', icon: 'eco' },
];

/** [id, engine, title, description, own screen (when it has one)] */
type Row = [string, LabEngine, string, string, string?];

const ROWS: Record<LabLevel, Record<LabSubject, Row[]>> = {
  o: {
    chemistry: [
      ['o-acid-alkali', 'titration', 'Acid–alkali titration', 'HCl into NaOH with phenolphthalein; work out the concentration.', '/study-tools/practical/titration'],
      ['o-cations', 'tube', 'Cations', 'NaOH and NH₃ to name Ca²⁺, Zn²⁺, Al³⁺, Cu²⁺, Fe²⁺ and Fe³⁺.'],
      ['o-anions', 'tube', 'Anions', 'CO₃²⁻, SO₄²⁻, Cl⁻, I⁻ and NO₃⁻ with acid, BaCl₂ and AgNO₃.'],
      ['o-gases', 'tube', 'Gas tests', 'H₂, O₂, CO₂, NH₃ and Cl₂: splint, lime water, litmus.'],
      ['o-flame', 'tube', 'Flame tests', 'Na⁺, K⁺, Ca²⁺ and Cu²⁺ on a nichrome wire.'],
      ['o-rate', 'plot', 'Rate of reaction', 'Thiosulphate and acid: time for the cross to vanish.'],
      ['o-temp-change', 'plot', 'Temperature change', 'Neutralisation in a polystyrene cup; find the peak.'],
      ['o-crystals', 'steps', 'Copper(II) sulphate crystals', 'Warm acid and CuO to blue crystals.'],
      ['o-chromatography', 'steps', 'Paper chromatography', 'Separate ink dyes and work out Rf values.'],
    ],
    physics: [
      ['o-hooke', 'plot', 'Hooke’s law', 'Load a spring, plot extension, find k.'],
      ['o-pendulum', 'plot', 'Simple pendulum', 'Time 20 swings, plot T² against length.', '/study-tools/practical/pendulum'],
      ['o-moments', 'plot', 'Principle of moments', 'Balance a metre rule on a knife edge.'],
      ['o-refraction', 'plot', 'Refraction in a glass block', 'Trace rays, plot sin i against sin r.'],
      ['o-ohm', 'plot', 'Ohm’s law', 'Ammeter and voltmeter readings, plot V against I.'],
      ['o-lens', 'plot', 'Converging lens', 'Focal length from object and image distances.'],
      ['o-density', 'plot', 'Density', 'Displacement in a measuring cylinder for an odd-shaped solid.'],
      ['o-cooling', 'plot', 'Cooling curve', 'Read a thermometer every 30 s, plot temperature against time.'],
    ],
    biology: [
      ['o-food', 'tube', 'Food tests', 'Starch, reducing sugar, protein and fat.', '/study-tools/practical/food-tests'],
      ['o-osmosis', 'plot', 'Osmosis in potato', 'Change in mass in six sugar solutions.'],
      ['o-enzymes', 'plot', 'Enzymes and temperature', 'Amylase and starch at six temperatures.'],
      ['o-transpiration', 'plot', 'Transpiration', 'Bubble potometer in still and moving air.'],
      ['o-onion', 'scope', 'Onion epidermis cells', 'Iodine stain, focus, draw and label.'],
      ['o-cheek', 'scope', 'Cheek cells', 'Methylene blue mount of animal cells.'],
      ['o-flower', 'scope', 'Flower structure', 'Half-flower drawing with its magnification.'],
      ['o-leaf-starch', 'steps', 'Starch in a leaf', 'Boil, decolourise in ethanol, test with iodine.'],
      ['o-germination', 'steps', 'Conditions for germination', 'Water, air and warmth set up in four tubes.'],
    ],
  },
  a: {
    chemistry: [
      ['a-redox', 'titration', 'Redox: KMnO₄ into iron(II)', 'Self-indicating: stop at the first pale pink.'],
      ['a-iodine', 'titration', 'Iodine–thiosulphate', 'Starch near the end point; blue-black to colourless.'],
      ['a-back', 'titration', 'Back titration', 'Purity of CaCO₃ from excess acid.'],
      ['a-organic', 'tube', 'Organic functional groups', '2,4-DNPH, Tollens’, Fehling’s, bromine water, iodoform.'],
      ['a-transition', 'tube', 'Transition-metal ions', 'NaOH and NH₃ in excess: colours and complexes.'],
      ['a-halides', 'tube', 'Halides', 'AgNO₃, then dilute and concentrated NH₃.'],
      ['a-hess', 'plot', 'Hess’s law', 'Two temperature rises give an enthalpy you can’t measure.'],
      ['a-order', 'plot', 'Order of reaction', 'Iodine clock: plot 1/t against concentration.'],
      ['a-aspirin', 'steps', 'Recrystallising aspirin', 'Hot solvent, filter, cool, take the melting point.'],
    ],
    physics: [
      ['a-young', 'plot', 'Young modulus of a wire', 'Load, extension and micrometer diameter.'],
      ['a-resistivity', 'plot', 'Resistivity', 'Resistance against length of a wire.'],
      ['a-internal', 'plot', 'Internal resistance', 'Plot V against I; e.m.f. and r from the line.'],
      ['a-mass-spring', 'plot', 'Mass–spring oscillations', 'T² against mass gives the spring constant.'],
      ['a-resonance', 'plot', 'Resonance tube', 'Speed of sound from the resonant lengths of six forks.'],
      ['a-grating', 'plot', 'Diffraction grating', 'Wavelength from the angle of each order.'],
      ['a-capacitor', 'plot', 'Capacitor discharge', 'ln V against t gives the time constant.'],
    ],
    biology: [
      ['a-nonreducing', 'tube', 'Non-reducing sugars', 'Boil with acid, neutralise, then Benedict’s.'],
      ['a-catalase', 'plot', 'Catalase and pH', 'Oxygen from H₂O₂ at six pH values.'],
      ['a-photosynthesis', 'plot', 'Rate of photosynthesis', 'Pondweed bubbles at six lamp distances.'],
      ['a-water-potential', 'plot', 'Water potential', 'Potato mass change; read where the line crosses zero.'],
      ['a-respirometer', 'plot', 'Respirometer', 'Germinating seeds and a moving drop of coloured liquid.'],
      ['a-mitosis', 'scope', 'Mitosis in a root tip', 'Squash, stain, count cells in each stage.'],
      ['a-graticule', 'scope', 'Eyepiece graticule', 'Calibrate on a stage micrometer, then measure cells.'],
      ['a-tissue', 'scope', 'Plant tissue plans', 'A low-power plan of a stem in cross-section.'],
      ['a-pigments', 'steps', 'Pigment chromatography', 'Separate leaf pigments and find their Rf values.'],
      ['a-quadrat', 'steps', 'Quadrat sampling', 'Random quadrats and percentage cover.'],
    ],
  },
};

export const CATALOGUE: CataloguePractical[] = (['o', 'a'] as LabLevel[]).flatMap((level) =>
  LAB_SUBJECTS.flatMap(({ id: subject }) =>
    ROWS[level][subject].map(([id, engine, title, desc, own]) => ({
      id,
      level,
      subject,
      engine,
      title,
      desc,
      href: (own ?? `${ENGINES[engine].route}?id=${id}`) as Href,
    })),
  ),
);

export const findPractical = (id: string | undefined): CataloguePractical | undefined => CATALOGUE.find((p) => p.id === id);

export const practicalsFor = (level: LabLevel, subject: LabSubject): CataloguePractical[] => CATALOGUE.filter((p) => p.level === level && p.subject === subject);

/** "A LEVEL · CHEMISTRY · TITRATION": the small line above a practical's title. */
export function practicalTag(p: CataloguePractical): string {
  const subject = LAB_SUBJECTS.find((s) => s.id === p.subject)?.short ?? '';
  return `${LEVELS[p.level].tag} · ${subject} · ${ENGINES[p.engine].name.toUpperCase()}`;
}
