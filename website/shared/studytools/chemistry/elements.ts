// Copied from src/studytools/chemistry/elements.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
/**
 * The 118 chemical elements, as data (no UI in here).
 *
 * Sources and conventions:
 *  - `mass` is the abridged standard atomic weight (IUPAC) when the element has one. Elements with no stable isotope have no
 *    standard atomic weight: their `mass` is the mass number of the longest-lived known isotope and `massKind` is
 *    'mass-number'. These are not the same thing and the app says which one it is showing.
 *  - Densities are at about 20 °C for solids and liquids (g/cm³) and at 0 °C, 1 atm for gases (g/L).
 *  - Melting and boiling points are in °C at 1 atm. `null` means the property is unknown, not measurable at 1 atm, or not
 *    something this table would be sure about. Values the literature gives only as estimates are listed in `estimated`.
 *  - Electron configurations are the ground-state configurations in noble-gas notation. From element 104 (and for Lr) they
 *    are predictions, listed in `estimated` too.
 *  - Categories follow the common school-textbook scheme; other tables draw some boundaries differently (for example
 *    zinc, cadmium and mercury, or astatine).
 */

export type ElementCategory =
  | 'alkali-metal'
  | 'alkaline-earth-metal'
  | 'transition-metal'
  | 'post-transition-metal'
  | 'metalloid'
  | 'nonmetal'
  | 'halogen'
  | 'noble-gas'
  | 'lanthanide'
  | 'actinide';

export type Block = 's' | 'p' | 'd' | 'f';
export type MatterState = 'solid' | 'liquid' | 'gas' | 'unknown';
export type EstimatedProperty = 'density' | 'meltingPoint' | 'boilingPoint' | 'electronConfiguration' | 'state' | 'oxidationStates';

export interface ChemicalElement {
  number: number;
  symbol: string;
  name: string;
  /** Standard atomic weight, or the mass number of the longest-lived isotope (see `massKind`). */
  mass: number;
  massKind: 'standard' | 'mass-number';
  /** 1-18, or null for the lanthanide and actinide series (57-71, 89-103). */
  group: number | null;
  period: number;
  block: Block;
  category: ElementCategory;
  electronConfiguration: string;
  /** Common oxidation states; empty when the element has no well-established chemistry. */
  oxidationStates: number[];
  state: MatterState;
  density: number | null;
  densityUnit: 'g/cm³' | 'g/L';
  meltingPoint: number | null;
  boilingPoint: number | null;
  description: string;
  estimated: EstimatedProperty[];
}

export const CATEGORY_LABEL: Record<ElementCategory, string> = {
  'alkali-metal': 'Alkali metals',
  'alkaline-earth-metal': 'Alkaline earth metals',
  'transition-metal': 'Transition metals',
  'post-transition-metal': 'Post-transition metals',
  metalloid: 'Metalloids',
  nonmetal: 'Nonmetals',
  halogen: 'Halogens',
  'noble-gas': 'Noble gases',
  lanthanide: 'Lanthanides',
  actinide: 'Actinides',
};

/** One element's category, in the singular ("Noble gas", not "Noble gases"). */
export const CATEGORY_SINGULAR: Record<ElementCategory, string> = {
  'alkali-metal': 'Alkali metal',
  'alkaline-earth-metal': 'Alkaline earth metal',
  'transition-metal': 'Transition metal',
  'post-transition-metal': 'Post-transition metal',
  metalloid: 'Metalloid',
  nonmetal: 'Nonmetal',
  halogen: 'Halogen',
  'noble-gas': 'Noble gas',
  lanthanide: 'Lanthanide',
  actinide: 'Actinide',
};

export const CATEGORY_ORDER: ElementCategory[] = [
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
];

type Cat = 'ak' | 'ae' | 'tm' | 'pt' | 'md' | 'nm' | 'hl' | 'ng' | 'ln' | 'ac';
const CAT: Record<Cat, ElementCategory> = {
  ak: 'alkali-metal',
  ae: 'alkaline-earth-metal',
  tm: 'transition-metal',
  pt: 'post-transition-metal',
  md: 'metalloid',
  nm: 'nonmetal',
  hl: 'halogen',
  ng: 'noble-gas',
  ln: 'lanthanide',
  ac: 'actinide',
};

type St = 's' | 'l' | 'g' | '?';
const ST: Record<St, MatterState> = { s: 'solid', l: 'liquid', g: 'gas', '?': 'unknown' };

/**
 * One row per element:
 * [Z, symbol, name, mass, "m" = mass number | "" = standard, group, period, block, category, configuration,
 *  oxidation states, state, density, melting °C, boiling °C, estimated flags (d m b c s o), description]
 */
type Row = [number, string, string, number, '' | 'm', number | null, number, Block, Cat, string, number[], St, number | null, number | null, number | null, string, string];

const ROWS: Row[] = [
  [1, 'H', 'Hydrogen', 1.008, '', 1, 1, 's', 'nm', '1s1', [-1, 1], 'g', 0.08988, -259.16, -252.87, '', 'The lightest and most abundant element; stars such as the Sun are mostly hydrogen.'],
  [2, 'He', 'Helium', 4.0026, '', 18, 1, 's', 'ng', '1s2', [], 'g', 0.1786, null, -268.93, '', 'A very light, unreactive gas. It stays liquid even at absolute zero unless put under pressure.'],
  [3, 'Li', 'Lithium', 6.94, '', 1, 2, 's', 'ak', '[He] 2s1', [1], 's', 0.534, 180.5, 1342, '', 'The lightest metal. It is used in rechargeable batteries.'],
  [4, 'Be', 'Beryllium', 9.0122, '', 2, 2, 's', 'ae', '[He] 2s2', [2], 's', 1.85, 1287, 2470, '', 'A light, stiff metal used in aerospace parts and X-ray windows. Its dust is toxic.'],
  [5, 'B', 'Boron', 10.81, '', 13, 2, 'p', 'md', '[He] 2s2 2p1', [3], 's', 2.34, 2076, 3927, '', 'A hard metalloid found in borax; used in heat-resistant glass and as a plant nutrient.'],
  [6, 'C', 'Carbon', 12.011, '', 14, 2, 'p', 'nm', '[He] 2s2 2p2', [-4, 2, 4], 's', 2.267, null, null, 'c', 'The basis of organic chemistry. Diamond, graphite and graphene are all forms of carbon.'],
  [7, 'N', 'Nitrogen', 14.007, '', 15, 2, 'p', 'nm', '[He] 2s2 2p3', [-3, 3, 5], 'g', 1.2506, -210.0, -195.79, '', 'Makes up about 78% of air. Fertilisers and proteins both contain nitrogen.'],
  [8, 'O', 'Oxygen', 15.999, '', 16, 2, 'p', 'nm', '[He] 2s2 2p4', [-2], 'g', 1.429, -218.79, -182.95, '', 'About 21% of air. Living things need it for respiration and fuels need it to burn.'],
  [9, 'F', 'Fluorine', 18.998, '', 17, 2, 'p', 'hl', '[He] 2s2 2p5', [-1], 'g', 1.696, -219.62, -188.12, '', 'The most reactive and most electronegative element. Fluoride in toothpaste protects teeth.'],
  [10, 'Ne', 'Neon', 20.18, '', 18, 2, 'p', 'ng', '[He] 2s2 2p6', [], 'g', 0.9002, -248.59, -246.08, '', 'An unreactive gas that glows red-orange in lighting tubes.'],
  [11, 'Na', 'Sodium', 22.99, '', 1, 3, 's', 'ak', '[Ne] 3s1', [1], 's', 0.971, 97.8, 883, '', 'A soft, reactive metal that reacts violently with water. Common salt is sodium chloride.'],
  [12, 'Mg', 'Magnesium', 24.305, '', 2, 3, 's', 'ae', '[Ne] 3s2', [2], 's', 1.738, 650, 1090, '', 'A light metal that burns with a bright white flame; it is at the centre of chlorophyll.'],
  [13, 'Al', 'Aluminium', 26.982, '', 13, 3, 'p', 'pt', '[Ne] 3s2 3p1', [3], 's', 2.70, 660.3, 2519, '', 'A light, corrosion-resistant metal used in cans, cables and aircraft. Extracted from bauxite.'],
  [14, 'Si', 'Silicon', 28.085, '', 14, 3, 'p', 'md', '[Ne] 3s2 3p2', [-4, 4], 's', 2.33, 1414, 3265, '', 'A semiconductor at the heart of computer chips; sand and glass are silicon compounds.'],
  [15, 'P', 'Phosphorus', 30.974, '', 15, 3, 'p', 'nm', '[Ne] 3s2 3p3', [-3, 3, 5], 's', 1.82, 44.2, 280.5, '', 'Essential to DNA and bones. White phosphorus ignites in air; red phosphorus is used in matches.'],
  [16, 'S', 'Sulfur', 32.06, '', 16, 3, 'p', 'nm', '[Ne] 3s2 3p4', [-2, 4, 6], 's', 2.07, 115.2, 444.7, '', 'A yellow solid used to make sulfuric acid, one of the most important industrial chemicals.'],
  [17, 'Cl', 'Chlorine', 35.45, '', 17, 3, 'p', 'hl', '[Ne] 3s2 3p5', [-1, 1, 3, 5, 7], 'g', 3.2, -101.5, -34.04, '', 'A green-yellow gas used to disinfect drinking water and swimming pools.'],
  [18, 'Ar', 'Argon', 39.948, '', 18, 3, 'p', 'ng', '[Ne] 3s2 3p6', [], 'g', 1.784, -189.35, -185.85, '', 'The third most common gas in air (about 0.9%). It fills light bulbs and protects welds.'],
  [19, 'K', 'Potassium', 39.098, '', 1, 4, 's', 'ak', '[Ar] 4s1', [1], 's', 0.862, 63.4, 759, '', 'A soft, very reactive metal. Potassium ions help nerves and muscles work.'],
  [20, 'Ca', 'Calcium', 40.078, '', 2, 4, 's', 'ae', '[Ar] 4s2', [2], 's', 1.55, 842, 1484, '', 'Makes up bones, teeth and shells, and is found in limestone and chalk.'],
  [21, 'Sc', 'Scandium', 44.956, '', 3, 4, 'd', 'tm', '[Ar] 3d1 4s2', [3], 's', 2.99, 1541, 2836, '', 'A light metal used in small amounts to strengthen aluminium alloys.'],
  [22, 'Ti', 'Titanium', 47.867, '', 4, 4, 'd', 'tm', '[Ar] 3d2 4s2', [2, 3, 4], 's', 4.54, 1668, 3287, '', 'Strong, light and corrosion resistant; used in aircraft, implants and white paint (titanium dioxide).'],
  [23, 'V', 'Vanadium', 50.942, '', 5, 4, 'd', 'tm', '[Ar] 3d3 4s2', [2, 3, 4, 5], 's', 6.11, 1910, 3407, '', 'Mainly added to steel to make it tougher; it shows several colourful oxidation states.'],
  [24, 'Cr', 'Chromium', 51.996, '', 6, 4, 'd', 'tm', '[Ar] 3d5 4s1', [2, 3, 6], 's', 7.15, 1907, 2671, '', 'A hard, shiny metal used for chrome plating and in stainless steel.'],
  [25, 'Mn', 'Manganese', 54.938, '', 7, 4, 'd', 'tm', '[Ar] 3d5 4s2', [2, 4, 7], 's', 7.44, 1246, 2061, '', 'Used in steel and in dry-cell batteries. Potassium permanganate is a purple oxidising agent.'],
  [26, 'Fe', 'Iron', 55.845, '', 8, 4, 'd', 'tm', '[Ar] 3d6 4s2', [2, 3], 's', 7.874, 1538, 2861, '', 'The main metal of steel and the core of the Earth. Haemoglobin contains iron.'],
  [27, 'Co', 'Cobalt', 58.933, '', 9, 4, 'd', 'tm', '[Ar] 3d7 4s2', [2, 3], 's', 8.90, 1495, 2927, '', 'A magnetic metal used in alloys, batteries and blue pigments; part of vitamin B12.'],
  [28, 'Ni', 'Nickel', 58.693, '', 10, 4, 'd', 'tm', '[Ar] 3d8 4s2', [2], 's', 8.908, 1455, 2913, '', 'A corrosion-resistant metal used in coins, stainless steel and as a catalyst.'],
  [29, 'Cu', 'Copper', 63.546, '', 11, 4, 'd', 'tm', '[Ar] 3d10 4s1', [1, 2], 's', 8.96, 1084.6, 2562, '', 'A reddish metal that conducts electricity very well, used in wires and pipes.'],
  [30, 'Zn', 'Zinc', 65.38, '', 12, 4, 'd', 'tm', '[Ar] 3d10 4s2', [2], 's', 7.14, 419.5, 907, '', 'Used to galvanise steel against rust and to make brass. A trace nutrient for the body.'],
  [31, 'Ga', 'Gallium', 69.723, '', 13, 4, 'p', 'pt', '[Ar] 3d10 4s2 4p1', [3], 's', 5.91, 29.76, 2204, '', 'A metal that melts in your hand (about 30 °C). Used in LEDs and electronics.'],
  [32, 'Ge', 'Germanium', 72.63, '', 14, 4, 'p', 'md', '[Ar] 3d10 4s2 4p2', [2, 4], 's', 5.323, 938.3, 2833, '', 'A semiconductor used in early transistors and in fibre-optic cables.'],
  [33, 'As', 'Arsenic', 74.922, '', 15, 4, 'p', 'md', '[Ar] 3d10 4s2 4p3', [-3, 3, 5], 's', 5.727, null, null, 'm', 'A toxic metalloid. It sublimes (turns straight to gas) at about 615 °C at normal pressure.'],
  [34, 'Se', 'Selenium', 78.971, '', 16, 4, 'p', 'nm', '[Ar] 3d10 4s2 4p4', [-2, 4, 6], 's', 4.81, 221, 685, '', 'A nonmetal used in photocopiers and solar cells; a trace nutrient in tiny amounts.'],
  [35, 'Br', 'Bromine', 79.904, '', 17, 4, 'p', 'hl', '[Ar] 3d10 4s2 4p5', [-1, 1, 5], 'l', 3.103, -7.2, 58.8, '', 'One of only two elements that are liquid at room temperature; a red-brown, smelly liquid.'],
  [36, 'Kr', 'Krypton', 83.798, '', 18, 4, 'p', 'ng', '[Ar] 3d10 4s2 4p6', [], 'g', 3.749, -157.37, -153.22, '', 'A noble gas used in some lamps and high-speed photography flashes.'],
  [37, 'Rb', 'Rubidium', 85.468, '', 1, 5, 's', 'ak', '[Kr] 5s1', [1], 's', 1.532, 39.3, 688, '', 'A very soft, highly reactive metal that ignites in air.'],
  [38, 'Sr', 'Strontium', 87.62, '', 2, 5, 's', 'ae', '[Kr] 5s2', [2], 's', 2.64, 777, 1377, '', 'Strontium compounds give fireworks and flares a crimson red colour.'],
  [39, 'Y', 'Yttrium', 88.906, '', 3, 5, 'd', 'tm', '[Kr] 4d1 5s2', [3], 's', 4.47, 1526, 3345, '', 'Used in red phosphors for screens and in some lasers and superconductors.'],
  [40, 'Zr', 'Zirconium', 91.224, '', 4, 5, 'd', 'tm', '[Kr] 4d2 5s2', [4], 's', 6.52, 1855, 4409, '', 'Resists corrosion and absorbs few neutrons, so it is used in nuclear reactors.'],
  [41, 'Nb', 'Niobium', 92.906, '', 5, 5, 'd', 'tm', '[Kr] 4d4 5s1', [3, 5], 's', 8.57, 2477, 4744, '', 'Used in steel alloys and in superconducting magnets, such as those in MRI scanners.'],
  [42, 'Mo', 'Molybdenum', 95.95, '', 6, 5, 'd', 'tm', '[Kr] 4d5 5s1', [4, 6], 's', 10.28, 2623, 4639, '', 'A metal with a very high melting point, used to harden steel.'],
  [43, 'Tc', 'Technetium', 98, 'm', 7, 5, 'd', 'tm', '[Kr] 4d5 5s2', [4, 7], 's', 11.5, 2157, 4265, 'd', 'The lightest element with no stable isotopes. A form of it is used in medical imaging.'],
  [44, 'Ru', 'Ruthenium', 101.07, '', 8, 5, 'd', 'tm', '[Kr] 4d7 5s1', [3, 4], 's', 12.37, 2334, 4150, '', 'A hard platinum-group metal used in electrical contacts and catalysts.'],
  [45, 'Rh', 'Rhodium', 102.91, '', 9, 5, 'd', 'tm', '[Kr] 4d8 5s1', [3], 's', 12.41, 1964, 3695, '', 'A rare, shiny metal. Catalytic converters in cars use it to clean exhaust gases.'],
  [46, 'Pd', 'Palladium', 106.42, '', 10, 5, 'd', 'tm', '[Kr] 4d10', [2, 4], 's', 12.02, 1555, 2963, '', 'A platinum-group metal that absorbs hydrogen; used in catalytic converters and electronics.'],
  [47, 'Ag', 'Silver', 107.87, '', 11, 5, 'd', 'tm', '[Kr] 4d10 5s1', [1], 's', 10.49, 961.8, 2162, '', 'The best electrical conductor of all the metals. Used in jewellery, coins and photography.'],
  [48, 'Cd', 'Cadmium', 112.41, '', 12, 5, 'd', 'tm', '[Kr] 4d10 5s2', [2], 's', 8.65, 321.1, 767, '', 'A soft, toxic metal used in some rechargeable batteries.'],
  [49, 'In', 'Indium', 114.82, '', 13, 5, 'p', 'pt', '[Kr] 4d10 5s2 5p1', [3], 's', 7.31, 156.6, 2072, '', 'A soft metal used in touch-screen coatings (indium tin oxide).'],
  [50, 'Sn', 'Tin', 118.71, '', 14, 5, 'p', 'pt', '[Kr] 4d10 5s2 5p2', [2, 4], 's', 7.31, 231.9, 2602, '', 'Used for tin plating, solder and bronze (with copper).'],
  [51, 'Sb', 'Antimony', 121.76, '', 15, 5, 'p', 'md', '[Kr] 4d10 5s2 5p3', [-3, 3, 5], 's', 6.68, 630.6, 1587, '', 'A brittle metalloid added to lead and used in flame retardants.'],
  [52, 'Te', 'Tellurium', 127.6, '', 16, 5, 'p', 'md', '[Kr] 4d10 5s2 5p4', [-2, 4, 6], 's', 6.24, 449.5, 988, '', 'A metalloid used in some solar panels and in alloys.'],
  [53, 'I', 'Iodine', 126.9, '', 17, 5, 'p', 'hl', '[Kr] 4d10 5s2 5p5', [-1, 1, 5, 7], 's', 4.93, 113.7, 184.3, '', 'A dark solid that gives a purple vapour. The body needs it to make thyroid hormones.'],
  [54, 'Xe', 'Xenon', 131.29, '', 18, 5, 'p', 'ng', '[Kr] 4d10 5s2 5p6', [], 'g', 5.894, -111.75, -108.05, '', 'A heavy noble gas used in camera flashes and some car headlamps.'],
  [55, 'Cs', 'Caesium', 132.91, '', 1, 6, 's', 'ak', '[Xe] 6s1', [1], 's', 1.93, 28.4, 671, '', 'A very reactive metal that melts just above room temperature. Used in atomic clocks.'],
  [56, 'Ba', 'Barium', 137.33, '', 2, 6, 's', 'ae', '[Xe] 6s2', [2], 's', 3.51, 727, 1845, '', 'Barium sulfate is swallowed as a "meal" to make the gut show up on X-rays.'],
  [57, 'La', 'Lanthanum', 138.91, '', null, 6, 'f', 'ln', '[Xe] 5d1 6s2', [3], 's', 6.15, 920, 3464, '', 'The first lanthanide, used in camera lenses and in hybrid-car batteries.'],
  [58, 'Ce', 'Cerium', 140.12, '', null, 6, 'f', 'ln', '[Xe] 4f1 5d1 6s2', [3, 4], 's', 6.77, 795, 3443, '', 'The most abundant rare-earth element; used in lighter flints and in glass polishing.'],
  [59, 'Pr', 'Praseodymium', 140.91, '', null, 6, 'f', 'ln', '[Xe] 4f3 6s2', [3], 's', 6.77, 935, 3520, '', 'Gives glass and ceramics a yellow-green colour; used in strong magnets.'],
  [60, 'Nd', 'Neodymium', 144.24, '', null, 6, 'f', 'ln', '[Xe] 4f4 6s2', [3], 's', 7.01, 1024, 3074, '', 'Used to make the strongest permanent magnets, found in headphones and wind turbines.'],
  [61, 'Pm', 'Promethium', 145, 'm', null, 6, 'f', 'ln', '[Xe] 4f5 6s2', [3], 's', 7.26, 1042, 3000, 'dmb', 'A radioactive lanthanide with no stable isotopes. Very little of it exists in nature.'],
  [62, 'Sm', 'Samarium', 150.36, '', null, 6, 'f', 'ln', '[Xe] 4f6 6s2', [2, 3], 's', 7.52, 1072, 1794, '', 'Used in strong samarium-cobalt magnets and in some nuclear reactor control rods.'],
  [63, 'Eu', 'Europium', 151.96, '', null, 6, 'f', 'ln', '[Xe] 4f7 6s2', [2, 3], 's', 5.24, 826, 1529, '', 'Makes the red colour in old TV screens and in euro banknotes\' security inks.'],
  [64, 'Gd', 'Gadolinium', 157.25, '', null, 6, 'f', 'ln', '[Xe] 4f7 5d1 6s2', [3], 's', 7.90, 1312, 3273, '', 'Used as a contrast agent in MRI scans because of its strong magnetic properties.'],
  [65, 'Tb', 'Terbium', 158.93, '', null, 6, 'f', 'ln', '[Xe] 4f9 6s2', [3], 's', 8.23, 1356, 3230, '', 'Used in green phosphors for screens and lighting, and in some magnets.'],
  [66, 'Dy', 'Dysprosium', 162.5, '', null, 6, 'f', 'ln', '[Xe] 4f10 6s2', [3], 's', 8.55, 1407, 2567, '', 'Added to magnets so that they keep working at high temperatures.'],
  [67, 'Ho', 'Holmium', 164.93, '', null, 6, 'f', 'ln', '[Xe] 4f11 6s2', [3], 's', 8.80, 1461, 2720, '', 'Has the strongest magnetic moment of any element; used in some lasers.'],
  [68, 'Er', 'Erbium', 167.26, '', null, 6, 'f', 'ln', '[Xe] 4f12 6s2', [3], 's', 9.07, 1529, 2868, '', 'Used in fibre-optic amplifiers that carry internet signals over long distances.'],
  [69, 'Tm', 'Thulium', 168.93, '', null, 6, 'f', 'ln', '[Xe] 4f13 6s2', [3], 's', 9.32, 1545, 1950, '', 'One of the rarest rare earths; used in some portable X-ray sources and lasers.'],
  [70, 'Yb', 'Ytterbium', 173.05, '', null, 6, 'f', 'ln', '[Xe] 4f14 6s2', [2, 3], 's', 6.90, 824, 1196, '', 'Used in atomic clocks and in some lasers and stress gauges.'],
  [71, 'Lu', 'Lutetium', 174.97, '', null, 6, 'f', 'ln', '[Xe] 4f14 5d1 6s2', [3], 's', 9.84, 1652, 3402, '', 'The densest and hardest of the lanthanides; used as a catalyst and in PET scanners.'],
  [72, 'Hf', 'Hafnium', 178.49, '', 4, 6, 'd', 'tm', '[Xe] 4f14 5d2 6s2', [4], 's', 13.31, 2233, 4603, '', 'Used in nuclear control rods and in the tiny transistors of computer chips.'],
  [73, 'Ta', 'Tantalum', 180.95, '', 5, 6, 'd', 'tm', '[Xe] 4f14 5d3 6s2', [5], 's', 16.65, 3017, 5458, '', 'A corrosion-proof metal used for capacitors in phones and for surgical implants.'],
  [74, 'W', 'Tungsten', 183.84, '', 6, 6, 'd', 'tm', '[Xe] 4f14 5d4 6s2', [4, 6], 's', 19.25, 3422, 5555, '', 'Has the highest melting point of all metals; used in lamp filaments.'],
  [75, 'Re', 'Rhenium', 186.21, '', 7, 6, 'd', 'tm', '[Xe] 4f14 5d5 6s2', [4, 7], 's', 21.02, 3186, 5596, '', 'A very dense, rare metal used in jet-engine parts and catalysts.'],
  [76, 'Os', 'Osmium', 190.23, '', 8, 6, 'd', 'tm', '[Xe] 4f14 5d6 6s2', [4], 's', 22.59, 3033, 5012, '', 'The densest naturally occurring element; used in pen tips and electrical contacts.'],
  [77, 'Ir', 'Iridium', 192.22, '', 9, 6, 'd', 'tm', '[Xe] 4f14 5d7 6s2', [3, 4], 's', 22.56, 2446, 4428, '', 'Extremely corrosion resistant. A layer of iridium in rock is linked to the dinosaurs\' extinction.'],
  [78, 'Pt', 'Platinum', 195.08, '', 10, 6, 'd', 'tm', '[Xe] 4f14 5d9 6s1', [2, 4], 's', 21.45, 1768, 3825, '', 'A precious, unreactive metal used in jewellery, catalytic converters and some cancer drugs.'],
  [79, 'Au', 'Gold', 196.97, '', 11, 6, 'd', 'tm', '[Xe] 4f14 5d10 6s1', [1, 3], 's', 19.30, 1064, 2856, '', 'A soft, dense, unreactive yellow metal used in jewellery, coins and electronics.'],
  [80, 'Hg', 'Mercury', 200.59, '', 12, 6, 'd', 'tm', '[Xe] 4f14 5d10 6s2', [1, 2], 'l', 13.534, -38.83, 356.7, '', 'The only metal that is liquid at room temperature. Its vapour is poisonous.'],
  [81, 'Tl', 'Thallium', 204.38, '', 13, 6, 'p', 'pt', '[Xe] 4f14 5d10 6s2 6p1', [1, 3], 's', 11.85, 304, 1473, '', 'A soft, very toxic metal with few uses today.'],
  [82, 'Pb', 'Lead', 207.2, '', 14, 6, 'p', 'pt', '[Xe] 4f14 5d10 6s2 6p2', [2, 4], 's', 11.34, 327.5, 1749, '', 'A dense, soft metal used in car batteries and radiation shielding. Toxic: it has been removed from petrol and paint.'],
  [83, 'Bi', 'Bismuth', 208.98, '', 15, 6, 'p', 'pt', '[Xe] 4f14 5d10 6s2 6p3', [3, 5], 's', 9.78, 271.4, 1564, '', 'A dense metal that is much less toxic than its neighbours; used in some stomach medicines.'],
  [84, 'Po', 'Polonium', 209, 'm', 16, 6, 'p', 'pt', '[Xe] 4f14 5d10 6s2 6p4', [2, 4], 's', 9.20, 254, 962, '', 'A rare, intensely radioactive element discovered by Marie and Pierre Curie.'],
  [85, 'At', 'Astatine', 210, 'm', 17, 6, 'p', 'hl', '[Xe] 4f14 5d10 6s2 6p5', [-1, 1], 's', null, 302, null, 'ms', 'The rarest naturally occurring element; every isotope is radioactive.'],
  [86, 'Rn', 'Radon', 222, 'm', 18, 6, 'p', 'ng', '[Xe] 4f14 5d10 6s2 6p6', [], 'g', 9.73, -71, -61.7, '', 'A radioactive gas that seeps from the ground and can build up in buildings.'],
  [87, 'Fr', 'Francium', 223, 'm', 1, 7, 's', 'ak', '[Rn] 7s1', [1], 's', null, 27, null, 'ms', 'Extremely rare and radioactive; its longest-lived isotope lasts only about 22 minutes.'],
  [88, 'Ra', 'Radium', 226, 'm', 2, 7, 's', 'ae', '[Rn] 7s2', [2], 's', 5.5, 700, 1737, '', 'A radioactive metal discovered by the Curies; once used in luminous paint.'],
  [89, 'Ac', 'Actinium', 227, 'm', null, 7, 'f', 'ac', '[Rn] 6d1 7s2', [3], 's', 10.07, 1050, 3198, '', 'The first actinide, which glows blue in the dark because it is so radioactive.'],
  [90, 'Th', 'Thorium', 232.04, '', null, 7, 'f', 'ac', '[Rn] 6d2 7s2', [4], 's', 11.72, 1750, 4788, '', 'A weakly radioactive metal that could be used as a nuclear fuel.'],
  [91, 'Pa', 'Protactinium', 231.04, '', null, 7, 'f', 'ac', '[Rn] 5f2 6d1 7s2', [4, 5], 's', 15.37, 1572, null, '', 'A rare, radioactive element found in uranium ores.'],
  [92, 'U', 'Uranium', 238.03, '', null, 7, 'f', 'ac', '[Rn] 5f3 6d1 7s2', [3, 4, 5, 6], 's', 19.05, 1135, 4131, '', 'The fuel of nuclear power stations; its isotope U-235 can sustain a chain reaction.'],
  [93, 'Np', 'Neptunium', 237, 'm', null, 7, 'f', 'ac', '[Rn] 5f4 6d1 7s2', [3, 4, 5, 6], 's', 20.45, 644, 4000, 'b', 'The first transuranium element, made in 1940 and named after the planet Neptune.'],
  [94, 'Pu', 'Plutonium', 244, 'm', null, 7, 'f', 'ac', '[Rn] 5f6 7s2', [3, 4, 5, 6], 's', 19.84, 640, 3228, '', 'A radioactive metal made in reactors; used in nuclear weapons and spacecraft power sources.'],
  [95, 'Am', 'Americium', 243, 'm', null, 7, 'f', 'ac', '[Rn] 5f7 7s2', [3], 's', 13.67, 1176, 2011, '', 'Found in many household smoke detectors in very small amounts.'],
  [96, 'Cm', 'Curium', 247, 'm', null, 7, 'f', 'ac', '[Rn] 5f7 6d1 7s2', [3], 's', 13.51, 1345, 3100, 'b', 'A synthetic element named after Marie and Pierre Curie.'],
  [97, 'Bk', 'Berkelium', 247, 'm', null, 7, 'f', 'ac', '[Rn] 5f9 7s2', [3, 4], 's', 14.78, 1050, null, '', 'A synthetic element first made at Berkeley, California, in 1949.'],
  [98, 'Cf', 'Californium', 251, 'm', null, 7, 'f', 'ac', '[Rn] 5f10 7s2', [3], 's', 15.1, 900, null, 'd', 'A synthetic element used as a compact source of neutrons.'],
  [99, 'Es', 'Einsteinium', 252, 'm', null, 7, 'f', 'ac', '[Rn] 5f11 7s2', [3], 's', 8.84, 860, null, 'd', 'A synthetic element first found in the debris of the first hydrogen bomb test.'],
  [100, 'Fm', 'Fermium', 257, 'm', null, 7, 'f', 'ac', '[Rn] 5f12 7s2', [3], '?', null, 1527, null, 'm', 'A synthetic element named after Enrico Fermi; only tiny amounts have been made.'],
  [101, 'Md', 'Mendelevium', 258, 'm', null, 7, 'f', 'ac', '[Rn] 5f13 7s2', [2, 3], '?', null, 827, null, 'm', 'A synthetic element named in honour of Dmitri Mendeleev, who devised the periodic table.'],
  [102, 'No', 'Nobelium', 259, 'm', null, 7, 'f', 'ac', '[Rn] 5f14 7s2', [2, 3], '?', null, 827, null, 'm', 'A synthetic element named after Alfred Nobel; made one atom at a time.'],
  [103, 'Lr', 'Lawrencium', 266, 'm', null, 7, 'f', 'ac', '[Rn] 5f14 7s2 7p1', [3], '?', null, 1627, null, 'mc', 'The last of the actinides, a synthetic element named after Ernest Lawrence.'],
  [104, 'Rf', 'Rutherfordium', 267, 'm', 4, 7, 'd', 'tm', '[Rn] 5f14 6d2 7s2', [4], '?', null, null, null, 'c', 'A synthetic element named after Ernest Rutherford; it exists for only seconds.'],
  [105, 'Db', 'Dubnium', 268, 'm', 5, 7, 'd', 'tm', '[Rn] 5f14 6d3 7s2', [5], '?', null, null, null, 'c', 'A synthetic element named after the Russian town of Dubna, where it was made.'],
  [106, 'Sg', 'Seaborgium', 269, 'm', 6, 7, 'd', 'tm', '[Rn] 5f14 6d4 7s2', [6], '?', null, null, null, 'c', 'A synthetic element named after Glenn Seaborg while he was still alive.'],
  [107, 'Bh', 'Bohrium', 270, 'm', 7, 7, 'd', 'tm', '[Rn] 5f14 6d5 7s2', [7], '?', null, null, null, 'c', 'A synthetic element named after the physicist Niels Bohr.'],
  [108, 'Hs', 'Hassium', 277, 'm', 8, 7, 'd', 'tm', '[Rn] 5f14 6d6 7s2', [8], '?', null, null, null, 'c', 'A synthetic element named after the German state of Hesse.'],
  [109, 'Mt', 'Meitnerium', 278, 'm', 9, 7, 'd', 'tm', '[Rn] 5f14 6d7 7s2', [], '?', null, null, null, 'c', 'A synthetic element named after the physicist Lise Meitner.'],
  [110, 'Ds', 'Darmstadtium', 281, 'm', 10, 7, 'd', 'tm', '[Rn] 5f14 6d8 7s2', [], '?', null, null, null, 'c', 'A synthetic element named after the German city of Darmstadt.'],
  [111, 'Rg', 'Roentgenium', 282, 'm', 11, 7, 'd', 'tm', '[Rn] 5f14 6d9 7s2', [], '?', null, null, null, 'c', 'A synthetic element named after Wilhelm Röntgen, discoverer of X-rays.'],
  [112, 'Cn', 'Copernicium', 285, 'm', 12, 7, 'd', 'tm', '[Rn] 5f14 6d10 7s2', [], '?', null, null, null, 'c', 'A synthetic element named after the astronomer Nicolaus Copernicus.'],
  [113, 'Nh', 'Nihonium', 286, 'm', 13, 7, 'p', 'pt', '[Rn] 5f14 6d10 7s2 7p1', [], '?', null, null, null, 'c', 'A synthetic element first made in Japan ("Nihon"); the first element named in Asia.'],
  [114, 'Fl', 'Flerovium', 289, 'm', 14, 7, 'p', 'pt', '[Rn] 5f14 6d10 7s2 7p2', [], '?', null, null, null, 'c', 'A synthetic element named after the Flerov Laboratory in Dubna.'],
  [115, 'Mc', 'Moscovium', 290, 'm', 15, 7, 'p', 'pt', '[Rn] 5f14 6d10 7s2 7p3', [], '?', null, null, null, 'c', 'A synthetic element named after the Moscow region.'],
  [116, 'Lv', 'Livermorium', 293, 'm', 16, 7, 'p', 'pt', '[Rn] 5f14 6d10 7s2 7p4', [], '?', null, null, null, 'c', 'A synthetic element named after the Lawrence Livermore National Laboratory.'],
  [117, 'Ts', 'Tennessine', 294, 'm', 17, 7, 'p', 'hl', '[Rn] 5f14 6d10 7s2 7p5', [], '?', null, null, null, 'c', 'A synthetic element named after Tennessee, where some of the work was done.'],
  [118, 'Og', 'Oganesson', 294, 'm', 18, 7, 'p', 'ng', '[Rn] 5f14 6d10 7s2 7p6', [], '?', null, null, null, 'c', 'The heaviest element known, named after Yuri Oganessian. Only a few atoms have been made.'],
];

const ESTIMATE_FLAG: Record<string, EstimatedProperty> = { d: 'density', m: 'meltingPoint', b: 'boilingPoint', c: 'electronConfiguration', s: 'state', o: 'oxidationStates' };

export const ELEMENTS: readonly ChemicalElement[] = ROWS.map(
  ([number, symbol, name, mass, kind, group, period, block, cat, config, ox, st, density, mp, bp, flags, description]) => {
    const state = ST[st];
    return {
      number,
      symbol,
      name,
      mass,
      massKind: kind === 'm' ? 'mass-number' : 'standard',
      group,
      period,
      block,
      category: CAT[cat],
      electronConfiguration: config,
      oxidationStates: ox,
      state,
      density,
      densityUnit: state === 'gas' ? 'g/L' : 'g/cm³',
      meltingPoint: mp,
      boilingPoint: bp,
      description,
      estimated: [...flags].map((f) => ESTIMATE_FLAG[f]).filter(Boolean),
    } satisfies ChemicalElement;
  },
);

/** Notes for properties with no single number at 1 atm. */
export const ELEMENT_NOTES: Record<number, string[]> = {
  2: ['Helium does not freeze at normal pressure; it solidifies only above about 25 atm.'],
  6: ['Carbon has no normal melting point: graphite sublimes at about 3,650 °C. Density is for graphite.'],
  15: ['Values are for white phosphorus, the common form.'],
  33: ['Arsenic sublimes at about 615 °C at 1 atm, so it has no ordinary melting and boiling point at that pressure.'],
  35: ['Bromine is a liquid at room temperature; density is for the liquid.'],
  80: ['Mercury is a liquid at room temperature.'],
  50: ['Density is for white (beta) tin.'],
};

const bySymbol = new Map(ELEMENTS.map((e) => [e.symbol.toLowerCase(), e] as const));
const byNumber = new Map(ELEMENTS.map((e) => [e.number, e] as const));

/** The Latin name behind symbols that do not match the English one (Fe for ferrum). */
export const LATIN_NAME: Readonly<Record<number, string>> = {
  11: 'Natrium',
  19: 'Kalium',
  26: 'Ferrum',
  29: 'Cuprum',
  47: 'Argentum',
  50: 'Stannum',
  51: 'Stibium',
  74: 'Wolfram',
  79: 'Aurum',
  80: 'Hydrargyrum',
  82: 'Plumbum',
};

/** Ferromagnetic at room temperature: only iron, cobalt and nickel (gadolinium is, but only below about 20 °C). */
export const FERROMAGNETIC: ReadonlySet<number> = new Set([26, 27, 28]);

export const getElement = (number: number): ChemicalElement | undefined => byNumber.get(number);
export const getElementBySymbol = (symbol: string): ChemicalElement | undefined => bySymbol.get(symbol.toLowerCase());

/** A "cell" of the conventional table: a row 1-7 and column 1-18, or one of the two detached rows below it. */
export interface TableCell {
  element: ChemicalElement;
  row: number;
  column: number;
}

/** Rows 1-7 of the main table, then row 8 (lanthanides) and row 9 (actinides) drawn beneath it, aligned under groups 3-17. */
export function tablePosition(element: ChemicalElement): { row: number; column: number } {
  if (element.group !== null) return { row: element.period, column: element.group };
  const series = element.category === 'lanthanide' ? 57 : 89;
  return { row: element.category === 'lanthanide' ? 8 : 9, column: 3 + (element.number - series) };
}
