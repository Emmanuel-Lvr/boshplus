import { questions } from './author';
import type { Course, Lesson, Unit } from './types';

/**
 * GCE Ordinary Level Chemistry (515): core topics in matter, the periodic table, reactions, acids and bases, and organic chemistry.
 * Written from the usual O Level scheme of work, not from a supplied syllabus file: a subject teacher should review every lesson
 * and question against the Board's syllabus before it reaches students.
 */

const C11 = 'chem-ol-1-1';
const C12 = 'chem-ol-1-2';
const C21 = 'chem-ol-2-1';
const C22 = 'chem-ol-2-2';
const C31 = 'chem-ol-3-1';
const C32 = 'chem-ol-3-2';

/* ------------------------------------------------------------------ Unit 1: Matter and atoms */

const matter: Lesson = {
  id: C11,
  title: 'States of Matter and Separation',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: 'All matter is made of tiny **particles**. The way they are arranged and move decides whether a substance is a solid, a liquid or a gas.' },
    { type: 'formula', title: 'The three states', lines: ['Solid: particles close together in a fixed pattern, vibrating; fixed shape and volume', 'Liquid: close but able to slide past each other; fixed volume, takes the shape of its container', 'Gas: far apart and moving fast; no fixed shape or volume; can be squashed'] },
    { type: 'formula', title: 'Changes of state', lines: ['Melting: solid → liquid; freezing: liquid → solid', 'Boiling or evaporation: liquid → gas; condensation: gas → liquid', 'Sublimation: solid → gas directly (for example iodine)', 'The temperature stays constant during a change of state', 'Diffusion: particles spread out from high to low concentration; gases diffuse fastest'] },
    { type: 'formula', title: 'Pure and mixed substances', lines: ['Element: one kind of atom only (iron, oxygen)', 'Compound: different elements chemically joined (water, salt)', 'Mixture: substances mixed but not joined; can be separated by physical methods', 'A pure substance has a sharp melting point and boiling point'] },
    { type: 'formula', title: 'Separation methods', lines: ['Filtration: insoluble solid from a liquid (sand from water)', 'Evaporation or crystallisation: soluble solid from a solution (salt from salt water)', 'Simple distillation: a liquid from a solution (pure water from salt water)', 'Fractional distillation: liquids with different boiling points (ethanol and water, crude oil)', 'Chromatography: dissolved substances with different solubilities (inks, dyes)', 'Magnet: magnetic from non-magnetic solids'] },
    { type: 'takeaway', text: 'Heating a substance gives its particles more **kinetic energy**. During melting or boiling this energy breaks the forces between particles, so the temperature does not rise.' },
    { type: 'check', prompt: 'Which method separates salt from salt solution while keeping the water?', options: ['Filtration', 'Simple distillation', 'Using a magnet', 'Chromatography'], correct: 1, right: 'Correct! The water evaporates, is cooled and collected; the salt stays behind.', wrong: 'Filtration cannot separate dissolved salt. Distillation keeps the water as the distillate.' },
  ],
  questions: questions(C11, [
    ['In which state are the particles furthest apart?', ['Solid', 'Liquid', 'Gas', 'They are equal'], 2, 'Gas particles are far apart and move fast.', 'Fills the container.'],
    ['Solid to gas directly is called:', ['Melting', 'Sublimation', 'Condensation', 'Freezing'], 1, 'Sublimation skips the liquid state.', 'Iodine.'],
    ['Which separates sand from water?', ['Filtration', 'Chromatography', 'Distillation only', 'Magnet'], 0, 'Sand is insoluble and stays on the filter paper.', 'Filter paper.'],
    ['Crude oil is separated into fractions by:', ['Filtration', 'Fractional distillation', 'Chromatography', 'Evaporation to dryness'], 1, 'The fractions have different boiling points.', 'Boiling points.'],
    ['A compound differs from a mixture because it:', ['Is easy to separate', 'Has elements chemically joined', 'Contains only one atom', 'Is always a gas'], 1, 'In a compound the elements are chemically bonded.', 'Joined.'],
    ['During boiling, the temperature of a pure liquid:', ['Rises steadily', 'Stays constant', 'Falls', 'Doubles'], 1, 'The energy goes to separating the particles.', 'A plateau.'],
  ]),
};

const atoms: Lesson = {
  id: C12,
  title: 'Atoms, the Periodic Table and Bonding',
  minutes: 10,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **atom** has a tiny central **nucleus** of protons and neutrons, surrounded by electrons in shells. All atoms of one element have the same number of protons.' },
    { type: 'formula', title: 'Particles in the atom', lines: ['Proton: mass 1, charge +1, in the nucleus', 'Neutron: mass 1, charge 0, in the nucleus', 'Electron: almost no mass, charge −1, in shells around the nucleus', 'Atomic (proton) number = number of protons = number of electrons in a neutral atom', 'Mass number = protons + neutrons', 'Isotopes: atoms of the same element with different numbers of neutrons'] },
    { type: 'example', title: 'Counting particles', question: 'An atom of sodium has atomic number 11 and mass number 23. How many protons, neutrons and electrons does it have?', steps: ['Protons = atomic number = 11', 'Electrons = 11 (neutral atom)', 'Neutrons = mass number − atomic number = 23 − 11 = 12'], answer: '11 protons, 12 neutrons, 11 electrons' },
    { type: 'formula', title: 'Electron arrangement and the periodic table', lines: ['Shells hold 2, 8, 8 electrons (first 20 elements)', 'Sodium: 2, 8, 1 (group 1, period 3)', 'The group number is the number of outer-shell electrons; the period is the number of shells', 'Group 1 alkali metals: reactive, soft; reactivity increases down the group', 'Group 7 halogens: reactive non-metals; reactivity decreases down the group', 'Group 0 noble gases: unreactive, full outer shell'] },
    { type: 'formula', title: 'Bonding', lines: ['Ionic bond: a metal gives electrons to a non-metal, forming positive and negative ions (NaCl)', 'Covalent bond: atoms share pairs of electrons (H₂O, CO₂, CH₄)', 'Ionic compounds: high melting points, conduct electricity when molten or dissolved', 'Simple covalent compounds: low melting points, do not conduct', 'Metals: a lattice of positive ions in a sea of electrons; good conductors'] },
    { type: 'takeaway', text: 'Atoms bond to get a **full outer shell** like the noble gases: metals lose electrons to become positive ions, and non-metals gain electrons to become negative ions.' },
    { type: 'check', prompt: 'Chlorine has 7 outer electrons. It is in group:', options: ['1', '3', '7', '0'], correct: 2, right: 'Correct! The group number equals the number of outer electrons.', wrong: 'Seven outer-shell electrons means group 7.' },
  ],
  questions: questions(C12, [
    ['A neutral atom has atomic number 17. How many electrons has it?', ['8', '17', '18', '35'], 1, 'Electrons equal protons in a neutral atom.', 'Same as protons.'],
    ['An atom has 6 protons and 8 neutrons. Its mass number is:', ['6', '8', '14', '2'], 2, '6 + 8 = 14.', 'Add them.'],
    ['Sodium chloride has what type of bonding?', ['Covalent', 'Ionic', 'Metallic', 'None'], 1, 'Sodium gives an electron to chlorine.', 'Metal plus non-metal.'],
    ['Which group contains the unreactive noble gases?', ['Group 1', 'Group 7', 'Group 0', 'Group 2'], 2, 'Noble gases have full outer shells.', 'Zero.'],
    ['Isotopes of an element have different numbers of:', ['Protons', 'Electrons', 'Neutrons', 'Shells'], 2, 'Isotopes differ only in neutrons.', 'Same protons.'],
    ['Which compound has covalent bonds?', ['NaCl', 'MgO', 'H₂O', 'KBr'], 2, 'Water is two non-metals sharing electrons.', 'Non-metals only.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 2: Reactions and acids */

const reactions: Lesson = {
  id: C21,
  title: 'Equations, Moles and Rates of Reaction',
  minutes: 10,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **chemical reaction** makes new substances. We record it with a **balanced equation**: the same number of each kind of atom on both sides, because atoms are never created or destroyed.' },
    { type: 'example', title: 'Balancing an equation', question: 'Balance: Mg + O₂ → MgO.', steps: ['Left has 2 oxygen atoms, right has 1: write 2MgO', 'Now 2 magnesium on the right: write 2Mg on the left'], answer: '2Mg + O₂ → 2MgO' },
    { type: 'formula', title: 'Moles', lines: ['Relative atomic mass Aᵣ from the periodic table (H = 1, C = 12, O = 16, Na = 23, Cl = 35.5)', 'Relative formula mass Mᵣ = sum of the Aᵣ values', 'Moles = mass ÷ Mᵣ', 'Mass = moles × Mᵣ', 'One mole of any gas occupies 24 dm³ at room temperature and pressure'] },
    { type: 'example', title: 'Moles from mass', question: 'How many moles are in 36 g of water (Mᵣ = 18)?', steps: ['Moles = mass ÷ Mᵣ', '= 36 ÷ 18 = 2'], answer: '2 moles' },
    { type: 'formula', title: 'Rate of reaction', lines: ['Rate = amount of product formed (or reactant used) ÷ time', 'Faster with a higher temperature, higher concentration, larger surface area (powder), a catalyst', 'Reason: more frequent and more energetic collisions between particles', 'A catalyst speeds up a reaction and is not used up'] },
    { type: 'formula', title: 'Energy changes', lines: ['Exothermic: gives out heat, the temperature rises (burning, neutralisation)', 'Endothermic: takes in heat, the temperature falls (dissolving ammonium nitrate)', 'Bond breaking takes in energy; bond making gives out energy'] },
    { type: 'takeaway', text: 'The **mole** links mass to the number of particles. Always write the formula correctly first, **then** balance by changing only the big numbers in front, never the small ones.' },
    { type: 'check', prompt: 'Which change makes a reaction go faster?', options: ['Lower temperature', 'Using larger lumps', 'Adding a catalyst', 'Diluting the acid'], correct: 2, right: 'Correct! A catalyst speeds up a reaction without being used up.', wrong: 'Higher temperature, smaller particles, higher concentration or a catalyst speed up a reaction.' },
  ],
  questions: questions(C21, [
    ['The relative formula mass of CO₂ (C = 12, O = 16) is:', ['28', '32', '44', '56'], 2, '12 + 2 × 16 = 44.', 'Add the atoms.'],
    ['How many moles are in 11 g of CO₂ (Mᵣ = 44)?', ['0.25', '0.5', '2', '4'], 0, '11 ÷ 44 = 0.25.', 'Mass over Mᵣ.'],
    ['Balance: H₂ + O₂ → H₂O. The balanced equation is:', ['H₂ + O₂ → H₂O', '2H₂ + O₂ → 2H₂O', 'H₂ + 2O₂ → 2H₂O', '2H₂ + 2O₂ → 2H₂O'], 1, '4 H and 2 O atoms on both sides.', 'Balance O first.'],
    ['A reaction that gives out heat is:', ['Endothermic', 'Exothermic', 'Neutral', 'Reversible only'], 1, 'Exo means out.', 'Temperature rises.'],
    ['Crushing a marble chip speeds up its reaction with acid because:', ['It adds energy', 'More surface area is exposed', 'It becomes a catalyst', 'It cools'], 1, 'More surface means more collisions.', 'Powder.'],
    ['What mass is 3 moles of NaCl (Mᵣ = 58.5)?', ['19.5 g', '61.5 g', '117 g', '175.5 g'], 3, '3 × 58.5 = 175.5 g.', 'Moles times Mᵣ.'],
  ]),
};

const acids: Lesson = {
  id: C22,
  title: 'Acids, Bases and Salts',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **acid** produces hydrogen ions (H⁺) in water. A **base** neutralises acids; a base that dissolves in water is an **alkali** and produces hydroxide ions (OH⁻). The **pH scale** runs from 0 to 14: below 7 is acidic, 7 is neutral, above 7 is alkaline.' },
    { type: 'formula', title: 'Indicators and pH', lines: ['Litmus: red in acid, blue in alkali', 'Universal indicator: red (strong acid), green (neutral), purple (strong alkali)', 'Common acids: hydrochloric (HCl), sulfuric (H₂SO₄), nitric (HNO₃), ethanoic (vinegar)', 'Common alkalis: sodium hydroxide (NaOH), calcium hydroxide, ammonia'] },
    { type: 'formula', title: 'Reactions of acids', lines: ['Acid + metal → salt + hydrogen', 'Acid + base (or alkali) → salt + water (neutralisation)', 'Acid + carbonate → salt + water + carbon dioxide', 'Neutralisation in ionic form: H⁺ + OH⁻ → H₂O'] },
    { type: 'example', title: 'Writing a salt equation', question: 'Write the equation for hydrochloric acid reacting with sodium hydroxide.', steps: ['Acid + alkali → salt + water', 'The salt of hydrochloric acid is a chloride: sodium chloride'], answer: 'HCl + NaOH → NaCl + H₂O' },
    { type: 'formula', title: 'Making salts', lines: ['Soluble salt: react an acid with an excess of insoluble base, metal or carbonate; filter; crystallise', 'Soluble salt from an alkali: titrate to find the exact amounts, then crystallise', 'Insoluble salt: precipitation, by mixing two solutions, then filter and wash', 'Solubility rules: all nitrates, sodium and potassium salts are soluble; most carbonates are not'] },
    { type: 'formula', title: 'Tests', lines: ['Hydrogen: a lighted splint gives a squeaky pop', 'Carbon dioxide: turns limewater milky', 'Oxygen: relights a glowing splint', 'Ammonia: turns damp red litmus blue', 'Chlorine: bleaches damp litmus paper'] },
    { type: 'takeaway', text: 'Neutralisation always makes a **salt and water**. Farmers add lime (calcium hydroxide) to neutralise acidic soil, and antacid tablets neutralise stomach acid.' },
    { type: 'check', prompt: 'What gas is produced when an acid reacts with calcium carbonate?', options: ['Hydrogen', 'Oxygen', 'Carbon dioxide', 'Chlorine'], correct: 2, right: 'Correct! Acid + carbonate gives salt + water + carbon dioxide.', wrong: 'Carbonates release carbon dioxide, which turns limewater milky.' },
  ],
  questions: questions(C22, [
    ['A solution of pH 3 is:', ['Strongly alkaline', 'Neutral', 'Acidic', 'Weakly alkaline'], 2, 'Below 7 is acidic.', 'Under 7.'],
    ['Zinc + hydrochloric acid gives zinc chloride and:', ['Oxygen', 'Hydrogen', 'Water', 'Carbon dioxide'], 1, 'Metals displace hydrogen from acids.', 'Squeaky pop.'],
    ['Which test shows carbon dioxide?', ['Squeaky pop', 'Limewater turns milky', 'Glowing splint relights', 'Litmus turns blue'], 1, 'CO₂ makes limewater cloudy.', 'Limewater.'],
    ['The salt formed from sulfuric acid is a:', ['Chloride', 'Nitrate', 'Sulfate', 'Carbonate'], 2, 'Sulfuric acid makes sulfates.', 'Match the acid.'],
    ['Litmus paper in an alkali turns:', ['Red', 'Blue', 'Green', 'Colourless'], 1, 'Blue litmus stays blue; red turns blue.', 'Alkali is blue.'],
    ['The ionic equation for neutralisation is:', ['H⁺ + OH⁻ → H₂O', 'Na⁺ + Cl⁻ → NaCl', 'H₂ + O₂ → H₂O', 'CO₂ + H₂O → H₂CO₃'], 0, 'Hydrogen ions and hydroxide ions make water.', 'H plus OH.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 3: Metals and carbon chemistry */

const metals: Lesson = {
  id: C31,
  title: 'Metals and the Reactivity Series',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: 'Most elements are **metals**. They are shiny, strong, malleable (can be hammered into shape), ductile (can be drawn into wires), and good conductors of heat and electricity.' },
    { type: 'formula', title: 'The reactivity series (most to least reactive)', lines: ['Potassium, sodium, calcium, magnesium, aluminium, (carbon), zinc, iron, lead, (hydrogen), copper, silver, gold', 'Potassium, sodium and calcium react with cold water', 'Magnesium reacts with steam; zinc and iron react with acid', 'Copper, silver and gold do not react with dilute acid'] },
    { type: 'formula', title: 'Displacement', lines: ['A more reactive metal displaces a less reactive metal from its salt solution', 'Zinc + copper sulfate → zinc sulfate + copper', 'Metals above carbon are extracted by electrolysis; those below carbon by heating with carbon', 'Thermite: aluminium displaces iron from iron oxide'] },
    { type: 'example', title: 'Predicting displacement', question: 'Will iron displace copper from copper sulfate solution?', steps: ['Compare reactivity: iron is above copper', 'So iron is more reactive and takes the place of copper', 'Iron + copper sulfate → iron sulfate + copper'], answer: 'Yes: the iron becomes coated with copper' },
    { type: 'formula', title: 'Extraction and rusting', lines: ['Iron is extracted in the blast furnace: iron oxide + carbon monoxide → iron + carbon dioxide', 'Limestone removes impurities as slag', 'Aluminium is extracted by electrolysis of molten aluminium oxide', 'Rusting needs both oxygen and water', 'Prevent rust by painting, oiling, galvanising (a zinc coat) or using stainless steel'] },
    { type: 'formula', title: 'Alloys', lines: ['An alloy is a mixture of a metal with other elements', 'Steel: iron with a little carbon, harder than pure iron', 'Brass: copper and zinc; bronze: copper and tin', 'Alloys are harder and stronger than the pure metals'] },
    { type: 'takeaway', text: 'The more reactive a metal, the **harder it is to extract** from its ore, and the more it needs electricity.' },
    { type: 'check', prompt: 'Rusting of iron needs:', options: ['Oxygen only', 'Water only', 'Both oxygen and water', 'Neither'], correct: 2, right: 'Correct! Iron rusts when both oxygen and water are present.', wrong: 'Both oxygen and water are required for iron to rust.' },
  ],
  questions: questions(C31, [
    ['Which metal is the most reactive?', ['Copper', 'Iron', 'Sodium', 'Gold'], 2, 'Sodium is near the top of the series.', 'Reacts with cold water.'],
    ['Zinc is added to copper sulfate solution. What happens?', ['Nothing', 'Copper is displaced', 'Zinc dissolves in oxygen', 'Hydrogen forms'], 1, 'Zinc is more reactive than copper.', 'Zinc is above copper.'],
    ['Iron is extracted from its ore by heating with:', ['Carbon', 'Sodium', 'Copper', 'Nitrogen'], 0, 'Carbon (as carbon monoxide) removes the oxygen.', 'Blast furnace.'],
    ['Galvanising means coating iron with:', ['Copper', 'Zinc', 'Gold', 'Water'], 1, 'Zinc is more reactive, so it corrodes instead of iron.', 'Zinc.'],
    ['Aluminium is extracted by:', ['Heating with carbon', 'Electrolysis', 'Filtration', 'Distillation'], 1, 'It is too reactive for carbon to reduce its oxide.', 'Electricity.'],
    ['Steel is stronger than pure iron because it is:', ['An alloy', 'A compound', 'A gas', 'Pure carbon'], 0, 'Carbon atoms stop layers of iron atoms sliding.', 'A mixture.'],
  ]),
};

const organic: Lesson = {
  id: C32,
  title: 'Organic Chemistry: Fuels and Hydrocarbons',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Organic chemistry** is the chemistry of carbon compounds. **Hydrocarbons** contain only carbon and hydrogen. **Crude oil** is a mixture of hydrocarbons, separated by fractional distillation into fuels and raw materials.' },
    { type: 'formula', title: 'Alkanes: saturated hydrocarbons, CₙH₂ₙ₊₂', lines: ['Only single C–C bonds', 'Methane CH₄, ethane C₂H₆, propane C₃H₈, butane C₄H₁₀', 'Fairly unreactive; burn well', 'Complete combustion: hydrocarbon + oxygen → carbon dioxide + water', 'Incomplete combustion (too little oxygen) makes carbon monoxide, a poisonous gas, or soot'] },
    { type: 'formula', title: 'Alkenes: unsaturated hydrocarbons, CₙH₂ₙ', lines: ['Contain a C=C double bond', 'Ethene C₂H₄, propene C₃H₆', 'More reactive than alkanes', 'Test: alkenes turn orange-brown bromine water colourless; alkanes do not', 'Addition reactions: ethene + hydrogen → ethane; ethene + steam → ethanol', 'Many ethene molecules join to make poly(ethene), a polymer'] },
    { type: 'formula', title: 'Fractions of crude oil, from top to bottom', lines: ['Refinery gas (cooking gas), petrol, kerosene (jet fuel), diesel, fuel oil, bitumen (road surface)', 'Smaller molecules: lower boiling point, more runny, burn more easily', 'Cracking breaks long molecules into shorter, more useful ones, including alkenes'] },
    { type: 'formula', title: 'Alcohols and acids', lines: ['Ethanol C₂H₅OH: made by fermenting sugar with yeast, used as fuel and solvent', 'Fermentation: glucose → ethanol + carbon dioxide', 'Ethanoic acid CH₃COOH (vinegar) is a weak acid', 'Ethanol + ethanoic acid → ester + water; esters smell fruity'] },
    { type: 'example', title: 'Complete combustion', question: 'Write a balanced equation for the complete combustion of methane.', steps: ['Methane + oxygen → carbon dioxide + water', 'CH₄ + O₂ → CO₂ + H₂O', 'Balance hydrogen: 2H₂O; then oxygen: 2O₂'], answer: 'CH₄ + 2O₂ → CO₂ + 2H₂O' },
    { type: 'takeaway', text: 'Burning fossil fuels releases **carbon dioxide**, which adds to global warming, and sulfur dioxide, which causes acid rain. Never burn fuels without ventilation: carbon monoxide kills.' },
    { type: 'check', prompt: 'Which test shows that a hydrocarbon is an alkene?', options: ['Limewater test', 'Bromine water is decolourised', 'Damp litmus paper turns red', 'It burns'], correct: 1, right: 'Correct! Alkenes quickly decolourise bromine water.', wrong: 'Only alkenes (with a C=C double bond) turn orange bromine water colourless quickly.' },
  ],
  questions: questions(C32, [
    ['The formula of ethane is:', ['CH₄', 'C₂H₄', 'C₂H₆', 'C₃H₈'], 2, 'Alkane: CₙH₂ₙ₊₂ with n = 2.', '2n + 2.'],
    ['Which is an alkene?', ['C₂H₆', 'C₂H₄', 'CH₄', 'C₃H₈'], 1, 'C₂H₄ (ethene) has a double bond.', 'CₙH₂ₙ.'],
    ['Incomplete combustion of a fuel can produce:', ['Carbon monoxide', 'Pure oxygen', 'Only water', 'Hydrogen'], 0, 'CO is poisonous.', 'Carbon monoxide.'],
    ['Crude oil is separated by:', ['Filtration', 'Fractional distillation', 'Electrolysis', 'Cracking'], 1, 'Fractions boil at different temperatures.', 'Boiling points.'],
    ['Fermentation of glucose by yeast produces:', ['Ethanol and carbon dioxide', 'Ethene and water', 'Methane', 'Oxygen'], 0, 'Yeast ferments glucose to ethanol and CO₂.', 'Palm wine.'],
    ['The complete combustion of 1 molecule of propane (C₃H₈) needs how many O₂ molecules?', ['2', '3', '5', '8'], 2, 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O.', 'Count the oxygens.'],
  ]),
};

/* ------------------------------------------------------------------ Course */

const units: Unit[] = [
  { id: 'chem-ol-1', title: 'Matter and Atoms', short: 'Matter & atoms', blurb: 'States of matter, separation, atoms, the periodic table and bonding', lessons: [matter, atoms] },
  { id: 'chem-ol-2', title: 'Reactions and Acids', short: 'Reactions', blurb: 'Equations, moles, rates, acids, bases and salts', lessons: [reactions, acids] },
  { id: 'chem-ol-3', title: 'Metals and Carbon Chemistry', short: 'Metals & carbon', blurb: 'The reactivity series, extraction and organic chemistry', lessons: [metals, organic] },
];

/** GCE Ordinary Level Chemistry: 6 lessons across matter, reactions, acids, metals and organic chemistry. */
export const chemOL: Course = {
  id: 'chem-ol',
  academicPath: 'GCE_OL',
  subjectId: 'ol-chem',
  subject: 'Chemistry',
  level: 'GCE Ordinary Level',
  levelTag: 'GCE O-Level',
  icon: 'science',
  theme: { accent: '#DB2777', edge: '#BE185D', light: '#F9A8D4', ink: '#BE185D' },
  units,
};
