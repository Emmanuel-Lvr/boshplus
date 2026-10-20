import { questions } from './author';
import { bioUpperUnits } from './bio-al-upper';
import type { Course, Lesson, Unit } from './types';

/**
 * GCE Advanced Level Biology (0710), Lower Sixth (the Upper Sixth units are in bio-al-upper.ts), Module 1 "The Living World": topics 2 Microscopy, 4 Biomolecules and gene control,
 * 5 Enzymology and 6 Cytology, plus Module 3 topic 1 Environmental biology. Written from the supplied syllabus (see
 * docs/gce-syllabuses/official/A0710-biology-digest.txt): a subject teacher should review every lesson and question before it reaches students.
 */

const B11 = 'bio-al-1-1';
const B12 = 'bio-al-1-2';
const B21 = 'bio-al-2-1';
const B22 = 'bio-al-2-2';
const B31 = 'bio-al-3-1';
const B32 = 'bio-al-3-2';

/* ------------------------------------------------------------------ Unit 1: Seeing and building life */

const microscopy: Lesson = {
  id: B11,
  title: 'Microscopy',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'Most cells are too small to see with the eye, so biologists use **microscopes**. A **light microscope** uses light and glass lenses; an **electron microscope** uses a beam of electrons and shows much finer detail.' },
    { type: 'definition', term: 'Magnification and resolution', text: '**Magnification** is how many times bigger the image is than the real object. **Resolution** is the ability to see two close points as separate. A higher magnification without better resolution only gives a bigger, blurrier picture.' },
    { type: 'formula', title: 'Light and electron microscopes', lines: ['Light: cheap, small, can look at living cells, colour stains; magnifies up to about ×1500', 'Light: low resolution, so small organelles cannot be seen in detail', 'Electron: very high resolution, magnifies up to about ×500 000 or more', 'Electron: expensive, specimen must be dead and in a vacuum, image is black and white'] },
    { type: 'formula', title: 'Parts of a light microscope', lines: ['Eyepiece lens: you look through it', 'Objective lenses: ×4, ×10, ×40 on the revolving nosepiece', 'Stage: holds the slide; clips keep it still', 'Mirror or lamp: lights the specimen; condenser and diaphragm control the light', 'Coarse and fine focus knobs: bring the image into focus'] },
    { type: 'formula', title: 'Working out magnification', lines: ['Total magnification = eyepiece × objective', 'Image size = actual size × magnification', 'Actual size = image size ÷ magnification', '1 mm = 1000 µm (micrometres)'] },
    { type: 'example', title: 'Finding the real size', question: 'A cell measures 30 mm on a drawing made at ×600. What is its real size in µm?', steps: ['Actual size = image size ÷ magnification', '= 30 mm ÷ 600 = 0.05 mm', 'Convert: 0.05 × 1000 = 50 µm'], answer: '50 µm' },
    { type: 'takeaway', text: 'Always start focusing with the **lowest-power objective** and move to higher power only once the image is sharp. A **wet mount** (specimen in a drop of water under a cover slip) lets you look at living material.' },
    { type: 'check', prompt: 'Which microscope can show the inside details of organelles?', options: ['Light microscope', 'Electron microscope', 'Hand lens', 'Both show the same detail'], correct: 1, right: 'Correct! The electron microscope has much higher resolution.', wrong: 'Only the electron microscope has the resolution to show fine organelle detail.' },
  ],
  questions: questions(B11, [
    ['The eyepiece is ×10 and the objective is ×40. The total magnification is:', ['×4', '×50', '×400', '×4000'], 2, '10 × 40 = 400.', 'Multiply the two lenses.'],
    ['Which advantage belongs to the light microscope?', ['It can look at living cells', 'It magnifies ×500 000', 'It needs a vacuum', 'It has the best resolution'], 0, 'Living cells can be viewed with a light microscope; electron microscopes need dead specimens.', 'Think live.'],
    ['Resolution is the ability to:', ['Make the image bigger', 'See two close points as separate', 'Colour the specimen', 'Hold the slide still'], 1, 'Resolution is the detail that can be seen, not the size.', 'Detail, not size.'],
    ['1 millimetre is equal to:', ['10 µm', '100 µm', '1000 µm', '10 000 µm'], 2, '1 mm = 1000 micrometres.', 'Milli to micro is ×1000.'],
    ['Why do you start focusing with the lowest-power objective?', ['It is the brightest', 'It gives the widest view and avoids hitting the slide', 'It magnifies most', 'It needs no light'], 1, 'The low-power lens is further from the slide and shows a wide field, so the specimen is easy to find.', 'Start low.'],
    ['A cell is 20 µm long and is drawn 40 mm long. The magnification is:', ['×200', '×800', '×2000', '×20 000'], 2, '40 mm = 40 000 µm. 40 000 ÷ 20 = ×2000.', 'Use the same unit first.'],
  ]),
};

const biomolecules: Lesson = {
  id: B12,
  title: 'Carbohydrates, Lipids and Proteins',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Living things are built from a few large molecules called **biomolecules**: carbohydrates, lipids, proteins and nucleic acids. Many are **polymers**, long chains made of small repeating units called **monomers**.' },
    { type: 'formula', title: 'Carbohydrates (C, H, O)', lines: ['General formula Cₓ(H₂O)ᵧ', 'Monosaccharides: glucose, fructose, galactose, ribose', 'Disaccharides: maltose (glucose + glucose), sucrose (glucose + fructose), lactose (glucose + galactose)', 'Polysaccharides: starch and glycogen (stores), cellulose (cell walls), chitin (fungi, insects)', 'Two monosaccharides join by a glycosidic bond, releasing water (condensation)'] },
    { type: 'definition', term: 'Condensation and hydrolysis', text: '**Condensation** joins two molecules and releases a molecule of water. **Hydrolysis** uses water to break a bond and split a molecule. Both are used to build and break down all the biomolecules.' },
    { type: 'formula', title: 'Lipids (C, H, O)', lines: ['A triglyceride is one glycerol joined to three fatty acids by ester bonds', 'Saturated fatty acids: no double bonds; unsaturated: one or more double bonds', 'Phospholipids: glycerol, two fatty acids and a phosphate head; they form cell membranes', 'Steroids (such as cholesterol) and terpenes are also lipids', 'Functions: energy store, insulation, protection, membranes, hormones'] },
    { type: 'formula', title: 'Proteins (C, H, O, N and often S)', lines: ['Monomer: amino acid (amine group, carboxyl group, R group)', 'Amino acids join by peptide bonds to make a polypeptide', 'Primary structure: the order of amino acids', 'Secondary: α-helix or β-pleated sheet; tertiary: folded 3D shape; quaternary: several chains', 'Functions: enzymes, hormones, antibodies, transport, structure'] },
    { type: 'formula', title: 'Food tests', lines: ['Starch: add iodine solution; blue-black colour', 'Reducing sugar: heat with Benedict’s solution; green, yellow or brick-red', 'Non-reducing sugar (sucrose): boil with acid, neutralise, then do Benedict’s test', 'Lipid: ethanol emulsion test; a cloudy white emulsion forms', 'Protein: biuret test; lilac or purple'] },
    { type: 'takeaway', text: 'Starch stores energy in **plants**; glycogen stores it in **animals** and fungi. Cellulose is not for energy: it makes the strong **cell wall**.' },
    { type: 'check', prompt: 'A positive Benedict’s test after heating shows the presence of:', options: ['Starch', 'A reducing sugar', 'Protein', 'Lipid'], correct: 1, right: 'Correct! Reducing sugars turn Benedict’s solution from blue to green, yellow or brick-red.', wrong: 'Benedict’s solution tests for reducing sugars. Iodine tests for starch.' },
  ],
  questions: questions(B12, [
    ['Which disaccharide is made from glucose and fructose?', ['Maltose', 'Sucrose', 'Lactose', 'Cellulose'], 1, 'Sucrose = glucose + fructose.', 'Table sugar.'],
    ['The bond between two amino acids is a:', ['Glycosidic bond', 'Ester bond', 'Peptide bond', 'Hydrogen bond only'], 2, 'Amino acids are joined by peptide bonds.', 'Peptide.'],
    ['Which is a storage polysaccharide in animals?', ['Starch', 'Glycogen', 'Cellulose', 'Glucose'], 1, 'Animals store glucose as glycogen; plants use starch.', 'Animal starch.'],
    ['A triglyceride is made of:', ['Glycerol and one fatty acid', 'Glycerol and three fatty acids', 'Three amino acids', 'Three glucose molecules'], 1, 'One glycerol plus three fatty acids, joined by ester bonds.', 'Tri means three.'],
    ['Which reagent turns blue-black with starch?', ['Biuret', 'Benedict’s', 'Iodine solution', 'Ethanol'], 2, 'Iodine solution gives a blue-black colour with starch.', 'Iodine.'],
    ['When two glucose molecules join, the other product is:', ['Carbon dioxide', 'Water', 'Oxygen', 'Ammonia'], 1, 'Condensation releases a water molecule.', 'Condensation makes water.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 2: Genes and enzymes */

const nucleicAcids: Lesson = {
  id: B21,
  title: 'Nucleic Acids and the Genetic Code',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'The instructions for building an organism are stored in **DNA** (deoxyribonucleic acid), found mostly in the chromosomes inside the nucleus. A **gene** is a length of DNA that codes for one polypeptide.' },
    { type: 'definition', term: 'Nucleotide', text: 'A **nucleotide** is a sugar (ribose or deoxyribose), a phosphate group and a nitrogenous base. Nucleotides join into a **polynucleotide**, a chain with a sugar-phosphate backbone.' },
    { type: 'formula', title: 'DNA and RNA compared', lines: ['DNA: deoxyribose sugar; bases A, T, C, G; double helix; very long; stays in the nucleus', 'RNA: ribose sugar; bases A, U, C, G; usually one strand; shorter', 'Base pairing in DNA: A with T, and C with G (hydrogen bonds)', 'RNA types: mRNA (the message), tRNA (carries amino acids), rRNA (in ribosomes)'] },
    { type: 'formula', title: 'The central dogma', lines: ['Replication: DNA copies itself before cell division, semi-conservatively', 'Transcription: DNA is copied into mRNA in the nucleus', 'Translation: ribosomes read the mRNA and build the polypeptide', 'DNA → mRNA → protein'] },
    { type: 'definition', term: 'The genetic code', text: 'The code is read in groups of three bases called **codons**. Each codon stands for one amino acid, or for a start or stop signal. The code is **universal** (nearly the same in all living things) and **degenerate** (most amino acids have more than one codon).' },
    { type: 'example', title: 'Base pairing and transcription', question: 'A DNA template strand reads TAC GGA. Write the mRNA made from it.', steps: ['Pair each DNA base with its RNA partner: A with U (not T), T with A, C with G, G with C', 'T → A, A → U, C → G gives AUG', 'G → C, G → C, A → U gives CCU'], answer: 'AUG CCU' },
    { type: 'takeaway', text: 'In **semi-conservative replication** each new DNA molecule keeps one old strand and gets one new strand. **Introns** are non-coding parts of a gene that are removed; **exons** are the coding parts that are kept.' },
    { type: 'check', prompt: 'Which base is found in RNA but not in DNA?', options: ['Thymine', 'Uracil', 'Adenine', 'Guanine'], correct: 1, right: 'Correct! RNA has uracil in place of thymine.', wrong: 'Thymine is in DNA. RNA uses uracil instead.' },
  ],
  questions: questions(B21, [
    ['Which sugar is found in DNA?', ['Ribose', 'Glucose', 'Deoxyribose', 'Sucrose'], 2, 'DNA has deoxyribose; RNA has ribose.', 'Deoxy means one oxygen fewer.'],
    ['A codon is made of:', ['One base', 'Two bases', 'Three bases', 'Four bases'], 2, 'A codon is a triplet of bases.', 'Triplet.'],
    ['If one DNA strand reads ATGC, the matching DNA strand reads:', ['TACG', 'UACG', 'ATGC', 'CGTA'], 0, 'A pairs with T, T with A, G with C, C with G, giving TACG.', 'A–T, C–G.'],
    ['Where does translation happen?', ['On ribosomes', 'In the nucleolus only', 'In the cell wall', 'In the DNA'], 0, 'Ribosomes read mRNA and build the polypeptide.', 'Ribosomes build proteins.'],
    ['Semi-conservative replication means each new DNA molecule has:', ['Two new strands', 'Two old strands', 'One old and one new strand', 'Three strands'], 2, 'One strand is old and one is newly made.', 'Half and half.'],
    ['Which RNA carries amino acids to the ribosome?', ['mRNA', 'tRNA', 'rRNA', 'DNA'], 1, 'tRNA brings amino acids matching the codons.', 'The t is for transfer.'],
  ]),
};

const enzymes: Lesson = {
  id: B22,
  title: 'Enzymes',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Enzymes** are protein catalysts: they speed up chemical reactions in living things without being used up. Without them, the reactions of life would be far too slow at body temperature.' },
    { type: 'definition', term: 'Active site', text: 'The **active site** is the small region of the enzyme where the **substrate** binds. Its shape matches the substrate. The enzyme and substrate form an enzyme-substrate complex, the reaction happens, and the **products** leave.' },
    { type: 'formula', title: 'How enzymes work', lines: ['Lock-and-key: the substrate fits the rigid active site exactly', 'Induced fit: the active site changes shape slightly to hold the substrate', 'Enzymes lower the activation energy of a reaction', 'Enzymes are specific: one enzyme works on one type of substrate'] },
    { type: 'formula', title: 'Factors that affect the rate', lines: ['Temperature: the rate rises to an optimum, then falls sharply as the enzyme is denatured', 'pH: each enzyme has an optimum pH; extremes change its shape (pepsin pH 2, amylase pH 7)', 'Substrate concentration: the rate rises, then levels off when all active sites are busy', 'Enzyme concentration: more enzyme gives a faster rate while there is enough substrate'] },
    { type: 'formula', title: 'Inhibitors and cofactors', lines: ['Competitive inhibitor: has a shape like the substrate and blocks the active site; more substrate reduces the effect', 'Non-competitive inhibitor: binds elsewhere and changes the active site; more substrate does not help', 'Cofactor: a non-protein helper, such as an ion (Cl⁻, Zn²⁺) or a coenzyme (a vitamin-based molecule)'] },
    { type: 'definition', term: 'Denaturation', text: '**Denaturation** is a permanent change in the 3D shape of a protein, caused by high temperature or extreme pH. The active site no longer fits the substrate, so the enzyme stops working.' },
    { type: 'takeaway', text: 'Low temperature does **not** denature enzymes; it only slows the molecules down, and the enzyme works again when warmed. Uses of enzymes include **papain** (pawpaw) and **bromelain** (pineapple) as meat tenderisers, and enzymes in washing powders.' },
    { type: 'check', prompt: 'What happens to an enzyme at a very high temperature?', options: ['It works faster forever', 'It is denatured and stops working', 'It becomes a substrate', 'Nothing changes'], correct: 1, right: 'Correct! The active site changes shape and no longer fits the substrate.', wrong: 'High temperature breaks the bonds that hold the enzyme’s shape: it is denatured.' },
  ],
  questions: questions(B22, [
    ['Enzymes are made of:', ['Lipids', 'Proteins', 'Starch', 'Nucleotides'], 1, 'Enzymes are globular proteins.', 'Protein.'],
    ['The region where the substrate binds is the:', ['Active site', 'Nucleus', 'Product', 'Cofactor'], 0, 'The active site fits the substrate.', 'Active.'],
    ['Why does the rate of an enzyme reaction level off as substrate increases?', ['The enzyme is denatured', 'All active sites are occupied', 'The pH rises', 'The products are heavier'], 1, 'When every active site is busy, adding more substrate cannot raise the rate.', 'Saturation.'],
    ['A competitive inhibitor works by:', ['Binding in the active site', 'Heating the enzyme', 'Making more substrate', 'Adding water'], 0, 'It has a shape like the substrate and blocks the active site.', 'It competes for the same site.'],
    ['Which enzyme works best at a very acidic pH of about 2?', ['Salivary amylase', 'Pepsin', 'Catalase', 'Trypsin'], 1, 'Pepsin works in the acidic stomach.', 'Stomach enzyme.'],
    ['Why does an enzyme work again after being cooled, but not after being boiled?', ['Cooling denatures it', 'Boiling slows molecules only', 'Boiling denatures it; cooling only slows it', 'Enzymes are living'], 2, 'Boiling permanently changes the shape; cooling only slows the molecules.', 'Denatured is permanent.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 3: Cells and ecosystems */

const cytology: Lesson = {
  id: B31,
  title: 'The Cell Membrane and Transport',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Every cell is surrounded by a thin **cell membrane** that controls what enters and leaves. Plant cells also have a strong **cell wall** of cellulose outside the membrane.' },
    { type: 'definition', term: 'Fluid mosaic model', text: 'The membrane is a **double layer of phospholipids** with proteins scattered through it, like tiles in a mosaic, and the parts can move: this is the **fluid mosaic model**. Phospholipid heads face water; their fatty-acid tails face inwards, away from water.' },
    { type: 'formula', title: 'What is in the membrane', lines: ['Phospholipids: form the bilayer, a barrier to most water-soluble substances', 'Proteins: channels, carriers, enzymes and receptors', 'Cholesterol: keeps the membrane firm and stable', 'Glycoproteins and glycolipids: recognition between cells'] },
    { type: 'formula', title: 'Passive transport (no energy from the cell)', lines: ['Diffusion: particles move from high to low concentration, down the gradient', 'Facilitated diffusion: down the gradient through channel or carrier proteins', 'Osmosis: water moves through a partially permeable membrane from a higher water potential to a lower one'] },
    { type: 'formula', title: 'Active and bulk transport', lines: ['Active transport: carrier proteins move particles against the gradient using ATP', 'Endocytosis: the membrane folds in to take in large particles (phagocytosis, pinocytosis)', 'Exocytosis: vesicles fuse with the membrane to release materials'] },
    { type: 'formula', title: 'Solutions and cells', lines: ['Isotonic: same concentration as the cell; no net water movement', 'Hypotonic: more dilute than the cell; water enters, and an animal cell may burst while a plant cell becomes turgid', 'Hypertonic: more concentrated than the cell; water leaves, and an animal cell shrinks while a plant cell becomes plasmolysed'] },
    { type: 'takeaway', text: 'The key difference: **active transport needs ATP and moves against the gradient**; diffusion and osmosis need no energy. Oral rehydration solution for **diarrhoea** uses sugar and salts to help water and ions pass into the body.' },
    { type: 'check', prompt: 'A red blood cell placed in pure water will:', options: ['Shrink', 'Stay the same', 'Take in water and may burst', 'Make starch'], correct: 2, right: 'Correct! Pure water is hypotonic to the cell, so water enters by osmosis.', wrong: 'Pure water has a higher water potential than the cell, so water enters and the cell can burst.' },
  ],
  questions: questions(B31, [
    ['The movement of particles from high to low concentration is:', ['Active transport', 'Diffusion', 'Exocytosis', 'Translation'], 1, 'Diffusion is movement down a concentration gradient.', 'Down the gradient.'],
    ['Active transport needs:', ['ATP', 'A cell wall', 'Chlorophyll', 'Cellulose'], 0, 'Active transport uses energy from ATP.', 'Energy.'],
    ['Osmosis is the movement of:', ['Solutes only', 'Water through a partially permeable membrane', 'Proteins into the nucleus', 'Gases by pumps'], 1, 'Osmosis is the movement of water across a partially permeable membrane.', 'Water only.'],
    ['A plant cell in a hypertonic solution becomes:', ['Turgid', 'Plasmolysed', 'Larger and burst', 'Unchanged'], 1, 'Water leaves, the cytoplasm shrinks away from the wall: plasmolysis.', 'Water leaves.'],
    ['What do phospholipids form in the membrane?', ['A single sheet of protein', 'A bilayer', 'A cell wall', 'A nucleus'], 1, 'They form a double layer with tails inside.', 'Two layers.'],
    ['Which process takes in a large particle by folding the membrane inward?', ['Exocytosis', 'Osmosis', 'Endocytosis', 'Diffusion'], 2, 'Endocytosis engulfs material into a vesicle.', 'Endo means into.'],
  ]),
};

const ecology: Lesson = {
  id: B32,
  title: 'Ecosystems, Energy Flow and Cycles',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **ecosystem** is a community of living things (the **biotic** part) together with their non-living surroundings (the **abiotic** part: light, temperature, water, soil, pH). A **habitat** is where an organism lives; a **population** is one species in an area.' },
    { type: 'formula', title: 'Feeding relationships', lines: ['Producers make food by photosynthesis (green plants, algae)', 'Primary consumers eat producers; secondary consumers eat primary consumers', 'Decomposers (bacteria, fungi) break down dead matter and return minerals to the soil', 'A food chain shows one path of energy; a food web joins many chains', 'Each feeding level is a trophic level'] },
    { type: 'formula', title: 'Energy flow', lines: ['The Sun is the source of energy for almost all ecosystems', 'Only about 10% of the energy passes to the next trophic level', 'The rest is lost as heat from respiration, in waste, and in parts not eaten', 'So food chains are short, and pyramids of energy are always wide at the base'] },
    { type: 'example', title: 'Energy at each level', question: 'Producers hold 10 000 kJ. About 10% passes on at each step. How much reaches the secondary consumers?', steps: ['Primary consumers get 10% of 10 000 = 1000 kJ', 'Secondary consumers get 10% of 1000 = 100 kJ'], answer: 'About 100 kJ' },
    { type: 'formula', title: 'Cycles of matter', lines: ['Carbon cycle: photosynthesis removes CO₂; respiration, decay and burning return it', 'Nitrogen cycle: nitrogen fixation (Rhizobium in legume roots), nitrification, then uptake by plants', 'Denitrifying bacteria return nitrogen gas to the air', 'Water cycle: evaporation, transpiration, condensation, rain, run-off'] },
    { type: 'formula', title: 'Human impact', lines: ['Pollution of water (sewage, fertiliser causing eutrophication), air and land', 'Deforestation: loss of habitats, soil erosion, less carbon dioxide absorbed', 'Greenhouse effect: extra CO₂ and methane trap heat and cause global warming', 'Conservation: protected areas, laws, replanting and sustainable use of resources'] },
    { type: 'takeaway', text: 'Matter is **recycled** in an ecosystem, but energy is not: it flows through in one direction and is finally lost as **heat**. Succession ends in a stable **climax community**.' },
    { type: 'check', prompt: 'Which organisms return minerals from dead matter to the soil?', options: ['Producers', 'Decomposers', 'Primary consumers', 'Herbivores'], correct: 1, right: 'Correct! Bacteria and fungi decompose dead matter.', wrong: 'Decomposers such as bacteria and fungi break down dead matter and release minerals.' },
  ],
  questions: questions(B32, [
    ['In a food chain, the producer is usually a:', ['Green plant', 'Lion', 'Fungus', 'Bacterium that causes decay'], 0, 'Producers make food by photosynthesis.', 'Photosynthesis.'],
    ['About what percentage of energy passes to the next trophic level?', ['1%', '10%', '50%', '90%'], 1, 'Roughly 10% is passed on; the rest is lost.', 'One tenth.'],
    ['Which bacteria fix nitrogen in the root nodules of legumes?', ['Rhizobium', 'Lactobacillus', 'Streptococcus', 'Plasmodium'], 0, 'Rhizobium lives in nodules and fixes nitrogen.', 'Beans and groundnuts.'],
    ['Why are food chains seldom longer than four or five links?', ['Animals are slow', 'Too much energy is lost at each step', 'Plants stop growing', 'There are no decomposers'], 1, 'Little energy is left after a few trophic levels.', 'Energy loss.'],
    ['Which gas increase is the main cause of the enhanced greenhouse effect?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], 2, 'Extra CO₂ (and methane) traps more heat.', 'Burning fuels.'],
    ['Energy in an ecosystem is finally lost mainly as:', ['Water', 'Heat', 'Oxygen', 'Minerals'], 1, 'Respiration releases energy as heat, which cannot be reused by the food chain.', 'Not recycled.'],
  ]),
};

/* ------------------------------------------------------------------ Course */

const lowerUnits: Unit[] = [
  { id: 'bio-al-1', title: 'Seeing and Building Life', short: 'Microscopy & molecules', blurb: 'Microscopes, carbohydrates, lipids and proteins', lessons: [microscopy, biomolecules] },
  { id: 'bio-al-2', title: 'Genes and Enzymes', short: 'Genes & enzymes', blurb: 'DNA, RNA, the genetic code and how enzymes work', lessons: [nucleicAcids, enzymes] },
  { id: 'bio-al-3', title: 'Cells and Ecosystems', short: 'Cells & ecology', blurb: 'The cell membrane, transport, energy flow and cycles', lessons: [cytology, ecology] },
];

/** GCE Advanced Level Biology (Lower and Upper Sixth): 12 lessons from the Living World, Health Education and Environmental Biology modules. */
export const bioAL: Course = {
  id: 'bio-al',
  academicPath: 'GCE_AL',
  subjectId: 'al-bio',
  subject: 'Biology',
  level: 'GCE Advanced Level',
  levelTag: 'GCE A-Level',
  icon: 'mood',
  theme: { accent: '#16A34A', edge: '#15803D', light: '#86EFAC', ink: '#15803D' },
  units: [...lowerUnits, ...bioUpperUnits],
};
