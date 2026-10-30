import { questions } from './author';
import type { Lesson, Unit } from './types';

/**
 * GCE Advanced Level Biology (0710), Upper Sixth. Module 1 "The Living World" topics 10 Nutrition in plants (photosynthesis), 12 Respiration,
 * 14 Classical genetics and 15 Evolution; Module 2 "Health Education" topics 3 Transport in humans and 5 Homeostasis. Written from the
 * supplied syllabus (docs/gce-syllabuses/official/A0710-biology-digest.txt): a subject teacher should review every lesson and question.
 */

const B41 = 'bio-al-4-1';
const B42 = 'bio-al-4-2';
const B51 = 'bio-al-5-1';
const B52 = 'bio-al-5-2';
const B61 = 'bio-al-6-1';
const B62 = 'bio-al-6-2';

/* ------------------------------------------------------------------ Unit 4: Energy in living things */

const photosynthesis: Lesson = {
  id: B41,
  title: 'Photosynthesis',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Photosynthesis** is how green plants, algae and some bacteria turn light energy into chemical energy stored in sugar. It happens in the **chloroplasts**, which contain the green pigment **chlorophyll**.' },
    { type: 'formula', title: 'The equation', lines: ['6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂ (in light, with chlorophyll)', 'Carbon dioxide enters through the stomata', 'Water comes up from the roots in the xylem', 'Glucose is turned into starch, or moved in the phloem; oxygen leaves through the stomata'] },
    { type: 'formula', title: 'Two stages', lines: ['Light-dependent reactions (in the grana): chlorophyll absorbs light; water is split (photolysis), releasing O₂; ATP and reduced NADP are made', 'Light-independent reactions (in the stroma, the Calvin cycle): CO₂ is fixed and reduced to sugar using the ATP and reduced NADP', 'The light stage supplies the energy; the second stage builds the sugar'] },
    { type: 'formula', title: 'Pigments', lines: ['Chlorophyll a and b absorb mostly red and blue-violet light and reflect green', 'Carotenoids (yellow, orange) absorb other wavelengths and protect chlorophyll', 'Absorption spectrum: how much light each pigment absorbs at each wavelength', 'Action spectrum: the rate of photosynthesis at each wavelength; it matches the absorption spectrum', 'Chromatography separates the pigments of a leaf extract'] },
    { type: 'formula', title: 'Limiting factors', lines: ['Light intensity, carbon dioxide concentration and temperature', 'The factor in shortest supply sets the rate', 'Raising a non-limiting factor makes no difference', 'Enzymes of the Calvin cycle are denatured at high temperature'] },
    { type: 'formula', title: 'C3, C4 and CAM plants', lines: ['C3 plants (beans, rice, wheat): CO₂ is fixed directly by Rubisco; photorespiration wastes some energy in heat', 'C4 plants (maize, sugar cane): CO₂ is first fixed in mesophyll cells and passed to bundle sheath cells; efficient in hot, bright places', 'CAM plants (pineapple, cacti): stomata open at night to take in CO₂ and close by day to save water'] },
    { type: 'takeaway', text: 'The oxygen released in photosynthesis comes from **water**, not from carbon dioxide. A plant makes sugar only in **light**, but the Calvin cycle needs the ATP and reduced NADP made by the light stage.' },
    { type: 'check', prompt: 'Where do the light-dependent reactions take place?', options: ['Stroma', 'Grana of the chloroplast', 'Nucleus', 'Cell wall'], correct: 1, right: 'Correct! Chlorophyll is in the thylakoid membranes of the grana.', wrong: 'The light stage is in the grana. The Calvin cycle is in the stroma.' },
  ],
  questions: questions(B41, [
    ['The oxygen released in photosynthesis comes from:', ['Carbon dioxide', 'Water', 'Glucose', 'The air in the soil'], 1, 'Photolysis splits water and releases oxygen.', 'Photolysis.'],
    ['The Calvin cycle takes place in the:', ['Grana', 'Stroma', 'Nucleus', 'Mitochondria'], 1, 'The light-independent stage is in the stroma.', 'The fluid part.'],
    ['Chlorophyll reflects mostly which colour?', ['Red', 'Blue', 'Green', 'Violet'], 2, 'Green light is reflected, so leaves look green.', 'The colour we see.'],
    ['Which is a C4 plant?', ['Maize', 'Beans', 'Wheat', 'Rice'], 0, 'Maize and sugar cane are C4 plants.', 'Hot, bright places.'],
    ['In bright light with no extra CO₂, increasing light further does not raise the rate. The limiting factor is:', ['Light', 'Carbon dioxide', 'Chlorophyll colour', 'Oxygen'], 1, 'Carbon dioxide is now in shortest supply.', 'Not light.'],
    ['CAM plants open their stomata at night in order to:', ['Lose heat', 'Take in CO₂ while losing little water', 'Make oxygen', 'Absorb light'], 1, 'Cooler nights mean less water loss.', 'Save water.'],
  ]),
};

const respiration: Lesson = {
  id: B42,
  title: 'Cellular Respiration',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Respiration** releases energy from food and stores it in **ATP**, the energy carrier of the cell. It is different from breathing: it happens in every living cell, all the time.' },
    { type: 'formula', title: 'Aerobic respiration', lines: ['C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + energy (about 38 ATP)', 'Glycolysis: in the cytoplasm, glucose → 2 pyruvate, with a net gain of 2 ATP', 'Link reaction and Krebs (TCA) cycle: in the mitochondrial matrix, pyruvate is broken down to CO₂ and reduced carriers', 'Electron transport chain: on the inner membrane of the mitochondrion; oxygen is the final acceptor and forms water; most ATP is made here'] },
    { type: 'formula', title: 'Anaerobic respiration (no oxygen)', lines: ['Only glycolysis works, giving 2 ATP per glucose', 'In animals and muscle: glucose → lactic acid', 'In yeast and plants: glucose → ethanol + CO₂ (fermentation)', 'Used to make bread, beer and palm wine'] },
    { type: 'example', title: 'Comparing the energy yield', question: 'How many times more ATP does aerobic respiration give than anaerobic respiration from one glucose (about 38 against 2)?', steps: ['Divide aerobic by anaerobic: 38 ÷ 2 = 19'], answer: 'About 19 times more' },
    { type: 'formula', title: 'A good respiratory surface', lines: ['Large surface area (alveoli, gills, folded membranes)', 'Thin, so the diffusion distance is short', 'Moist, so gases can dissolve', 'Good blood supply to carry gases away', 'Respiratory pigments: haemoglobin carries oxygen in blood'] },
    { type: 'takeaway', text: 'In muscles, a build-up of **lactic acid** during hard exercise causes cramp. After the exercise, the extra oxygen taken in is the **oxygen debt**, used to remove it. **Oxidative phosphorylation** uses energy from oxidation; **photophosphorylation** uses light.' },
    { type: 'check', prompt: 'Where is most ATP made in a cell?', options: ['Ribosome', 'Mitochondrion', 'Cell wall', 'Vacuole'], correct: 1, right: 'Correct! The electron transport chain is in the mitochondrion.', wrong: 'The mitochondria are the site of most ATP production.' },
  ],
  questions: questions(B42, [
    ['Glycolysis takes place in the:', ['Cytoplasm', 'Mitochondrial matrix', 'Nucleus', 'Chloroplast'], 0, 'Glycolysis occurs in the cytoplasm and needs no oxygen.', 'Outside the mitochondria.'],
    ['In yeast, anaerobic respiration produces:', ['Lactic acid', 'Ethanol and carbon dioxide', 'Water only', 'Oxygen'], 1, 'Yeast ferments glucose to ethanol and CO₂.', 'Bread and beer.'],
    ['The final acceptor of electrons in the electron transport chain is:', ['Glucose', 'Carbon dioxide', 'Oxygen', 'Pyruvate'], 2, 'Oxygen accepts the electrons and forms water.', 'Why we breathe.'],
    ['Which is a feature of a good respiratory surface?', ['Thick and dry', 'Small area', 'Thin and moist', 'No blood supply'], 2, 'Thin and moist surfaces let gases diffuse quickly.', 'Short and wet.'],
    ['Anaerobic respiration in muscle produces:', ['Ethanol', 'Lactic acid', 'Starch', 'Glycogen'], 1, 'Muscles make lactic acid when oxygen is short.', 'Cramp.'],
    ['The net gain of ATP from glycolysis of one glucose is:', ['1', '2', '18', '38'], 1, 'Glycolysis nets 2 ATP.', 'Small, but quick.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 5: Inheritance and change */

const genetics: Lesson = {
  id: B51,
  title: 'Classical Genetics',
  minutes: 10,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Gregor Mendel** crossed pea plants and found that traits are passed on by units we now call **genes**. Thomas Hunt Morgan later showed, with fruit flies, that genes lie on chromosomes and can be **linked**.' },
    { type: 'formula', title: 'Genetic terms', lines: ['Allele: a version of a gene (for example T for tall, t for dwarf)', 'Genotype: the alleles an organism has (TT, Tt, tt)', 'Phenotype: what can be seen (tall or dwarf)', 'Homozygous: two identical alleles; heterozygous: two different alleles', 'Dominant: shows in the phenotype in the heterozygote; recessive: hidden unless homozygous'] },
    { type: 'formula', title: 'Mendel’s laws', lines: ['Law of segregation: the two alleles separate, so each gamete carries only one', 'Law of independent assortment: alleles of different genes are inherited independently (if on different chromosomes)', 'A monohybrid cross follows one gene; a dihybrid cross follows two'] },
    { type: 'example', title: 'A monohybrid cross', question: 'Two heterozygous tall pea plants (Tt × Tt) are crossed. What are the genotype and phenotype ratios in the offspring?', steps: ['Gametes of each parent: T or t', 'Combine them: TT, Tt, Tt, tt', 'Genotype ratio 1 TT : 2 Tt : 1 tt', 'TT and Tt are tall, tt is dwarf: phenotype ratio 3 tall : 1 dwarf'], answer: '1 : 2 : 1 genotypes; 3 tall : 1 dwarf' },
    { type: 'formula', title: 'Beyond simple dominance', lines: ['Incomplete dominance: the heterozygote is in between (red × white gives pink)', 'Codominance: both alleles show (AB blood group)', 'Multiple alleles: more than two alleles exist for a gene (ABO: Iᴬ, Iᴮ, i)', 'Dihybrid cross of two heterozygotes gives 9 : 3 : 3 : 1', 'Linked genes lie on the same chromosome and tend to be inherited together'] },
    { type: 'formula', title: 'Test cross', lines: ['Cross the unknown individual with a homozygous recessive (tt)', 'All offspring show the dominant trait: the unknown was homozygous (TT)', 'Some offspring show the recessive trait: the unknown was heterozygous (Tt)', 'Breeders use it to find pure-breeding stock'] },
    { type: 'takeaway', text: 'A **ratio** such as 3 : 1 is a probability, not a guarantee: small families can differ from it. Always write the **gametes** first, then fill the Punnett square.' },
    { type: 'check', prompt: 'A pea plant with genotype Tt is:', options: ['Homozygous dominant', 'Heterozygous', 'Homozygous recessive', 'A gamete'], correct: 1, right: 'Correct! It has two different alleles.', wrong: 'Tt has two different alleles, so it is heterozygous.' },
  ],
  questions: questions(B51, [
    ['Which cross gives a 3 : 1 phenotype ratio?', ['TT × tt', 'Tt × Tt', 'tt × tt', 'TT × TT'], 1, 'Two heterozygotes give 3 dominant to 1 recessive.', 'Both parents Tt.'],
    ['The visible trait of an organism is its:', ['Genotype', 'Phenotype', 'Allele', 'Gamete'], 1, 'The phenotype is what can be observed.', 'Look.'],
    ['TT × tt gives offspring that are all:', ['TT', 'tt', 'Tt', 'Half Tt, half tt'], 2, 'Each parent gives one allele: T and t.', 'F1.'],
    ['Blood group AB shows:', ['Incomplete dominance', 'Codominance', 'Recessive inheritance', 'Mutation'], 1, 'Both Iᴬ and Iᴮ are fully expressed.', 'Both show.'],
    ['A dihybrid cross of two heterozygotes (AaBb × AaBb) gives the ratio:', ['3 : 1', '1 : 1', '9 : 3 : 3 : 1', '1 : 2 : 1'], 2, 'The classic dihybrid ratio is 9 : 3 : 3 : 1.', 'Sixteen squares.'],
    ['A test cross uses an individual that is:', ['Homozygous dominant', 'Heterozygous', 'Homozygous recessive', 'A hybrid'], 2, 'The unknown is crossed with a homozygous recessive.', 'tt.'],
  ]),
};

const evolution: Lesson = {
  id: B52,
  title: 'Evolution',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Evolution** is the gradual change in the inherited features of populations over many generations. **Charles Darwin** and **Alfred Russel Wallace** each proposed that it works by **natural selection**, helped by the ideas of Thomas Malthus on populations.' },
    { type: 'formula', title: 'Natural selection', lines: ['Organisms produce more offspring than can survive', 'Individuals of a species vary', 'There is a struggle for food, space and mates', 'Those best suited to the environment survive and breed more (survival of the fittest)', 'They pass their useful alleles to the next generation, so the population changes'] },
    { type: 'formula', title: 'Sources of variation', lines: ['Mutation: a random change in DNA, the original source of new alleles', 'Meiosis: crossing over and independent assortment shuffle alleles', 'Random fertilisation: any sperm may join any egg', 'Migration (gene flow) can bring new alleles into a population'] },
    { type: 'formula', title: 'Darwinism and neo-Darwinism', lines: ['Darwin did not know about genes', 'Neo-Darwinism joins natural selection with genetics and mutation', 'Genetic drift: chance changes in allele frequency, strongest in small populations'] },
    { type: 'formula', title: 'Speciation', lines: ['A species is a group that can interbreed and produce fertile offspring', 'Geographical isolation (a river, mountain or sea) splits a population', 'Each part meets different conditions and changes differently', 'Eventually they can no longer interbreed: reproductive isolation, and a new species forms'] },
    { type: 'formula', title: 'Evidence for evolution', lines: ['Fossils show change through time', 'Homologous structures (the pentadactyl limb) show a common ancestor', 'DNA and protein comparison: more closely related species have more similar sequences', 'Observed examples: antibiotic-resistant bacteria and pesticide-resistant mosquitoes'] },
    { type: 'takeaway', text: 'Individuals do not evolve; **populations** do. Mutations happen at random, but natural selection is **not** random: the environment selects which survive.' },
    { type: 'check', prompt: 'Which is the original source of new alleles?', options: ['Mutation', 'Crossing over', 'Fertilisation', 'Selection'], correct: 0, right: 'Correct! Mutation creates new alleles; the others only shuffle or select them.', wrong: 'Crossing over and fertilisation mix existing alleles. Only mutation makes new ones.' },
  ],
  questions: questions(B52, [
    ['Who proposed natural selection together with Darwin?', ['Mendel', 'Wallace', 'Fleming', 'Morgan'], 1, 'Alfred Russel Wallace reached the same idea independently.', 'Co-discoverer.'],
    ['Resistance of bacteria to an antibiotic is an example of:', ['Natural selection', 'A learned habit', 'Use and disuse', 'Growth'], 0, 'Resistant bacteria survive treatment and multiply.', 'Survivors breed.'],
    ['What usually begins the formation of a new species?', ['Geographical isolation', 'More food', 'A long life', 'Bigger bodies'], 0, 'Isolated populations evolve separately.', 'Separated.'],
    ['Homologous structures are:', ['Similar structure from a common ancestor', 'Same function but different ancestry', 'Useless organs only', 'Found only in fossils'], 0, 'They share a basic plan, for example limb bones.', 'Common ancestor.'],
    ['Evolution acts on:', ['A single organism', 'A population', 'One cell', 'The environment'], 1, 'Allele frequencies change in populations.', 'Not an individual.'],
    ['Which does NOT produce variation?', ['Mutation', 'Crossing over', 'Random fertilisation', 'Identical twin copying'], 3, 'Mutation, crossing over and random fertilisation all produce variation.', 'Clones do not vary.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 6: The human body at work */

const transport: Lesson = {
  id: B61,
  title: 'The Heart and Blood',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Humans have a **double circulation** in a closed system: blood passes through the heart twice on each complete trip. The **pulmonary circuit** goes heart → lungs → heart; the **systemic circuit** goes heart → body → heart.' },
    { type: 'formula', title: 'The heart', lines: ['Four chambers: two thin-walled atria (receive blood) and two thick-walled ventricles (pump blood out)', 'The left ventricle wall is thickest: it pumps blood to the whole body', 'Right side: deoxygenated blood to the lungs via the pulmonary artery', 'Left side: oxygenated blood to the body via the aorta', 'Valves (tricuspid, bicuspid, semilunar) stop blood flowing backwards'] },
    { type: 'formula', title: 'Blood vessels', lines: ['Arteries: thick, elastic walls; carry blood away from the heart at high pressure', 'Veins: thinner walls, valves; carry blood back to the heart at low pressure', 'Capillaries: one cell thick, so substances exchange easily with tissues'] },
    { type: 'formula', title: 'Blood', lines: ['Plasma: water with dissolved food, hormones, urea and CO₂', 'Red cells: contain haemoglobin and carry oxygen; no nucleus', 'White cells: fight infection (phagocytes and lymphocytes)', 'Platelets: help the blood to clot'] },
    { type: 'formula', title: 'Blood groups', lines: ['ABO groups: A, B, AB and O', 'Group O has no A or B antigens (universal donor of red cells)', 'Group AB has no anti-A or anti-B antibodies (universal recipient)', 'Mismatched transfusion makes red cells clump (agglutination)', 'Rhesus factor: Rh-positive or Rh-negative'] },
    { type: 'formula', title: 'Heart diseases and care', lines: ['Atherosclerosis: fatty deposits narrow arteries; the risk rises with a fatty diet, smoking and no exercise', 'Hypertension: high blood pressure', 'Prevention: balanced diet, exercise, no smoking, less salt', 'First aid for bleeding: press firmly on the wound with a clean cloth and raise the limb'] },
    { type: 'takeaway', text: 'Arteries carry blood **away** from the heart; veins carry it **back**. The pulmonary artery is the exception to “arteries carry oxygenated blood”: it carries **deoxygenated** blood to the lungs.' },
    { type: 'check', prompt: 'Which chamber of the heart has the thickest wall?', options: ['Right atrium', 'Left atrium', 'Right ventricle', 'Left ventricle'], correct: 3, right: 'Correct! The left ventricle pumps blood around the whole body.', wrong: 'The left ventricle has the thickest wall because it pumps blood at high pressure to the body.' },
  ],
  questions: questions(B61, [
    ['Which vessel carries blood from the heart to the lungs?', ['Aorta', 'Pulmonary artery', 'Vena cava', 'Pulmonary vein'], 1, 'The pulmonary artery carries deoxygenated blood to the lungs.', 'To the lungs.'],
    ['Valves in veins:', ['Pump blood', 'Prevent backflow', 'Make red cells', 'Carry oxygen'], 1, 'Valves keep blood moving one way.', 'One-way doors.'],
    ['A person of blood group O is a universal donor because their red cells have:', ['No A or B antigens', 'Both antigens', 'Only anti-A', 'Rhesus factor'], 0, 'With no A or B antigens, red cells do not trigger clumping.', 'Nothing to attack.'],
    ['Capillary walls are one cell thick so that:', ['Blood is pumped faster', 'Substances exchange easily', 'They can clot', 'They store blood'], 1, 'The short distance helps diffusion.', 'Thin walls.'],
    ['Which blood component helps clotting?', ['Red cells', 'Platelets', 'Plasma proteins only', 'Phagocytes'], 1, 'Platelets start the clotting process.', 'Stop bleeding.'],
    ['Fatty deposits in arteries are called:', ['Atherosclerosis', 'Anaemia', 'Diabetes', 'Asthma'], 0, 'Atherosclerosis narrows the arteries.', 'Hardening.'],
  ]),
};

const homeostasis: Lesson = {
  id: B62,
  title: 'Homeostasis and the Kidney',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Homeostasis** is keeping the internal environment steady (temperature, blood sugar, water and pH) so that cells work well. It uses **negative feedback**: a change is detected, and a response reverses it.' },
    { type: 'formula', title: 'Negative feedback', lines: ['Receptor detects a change from the set point', 'Control centre (often the brain or pancreas) processes it', 'Effector (muscle or gland) produces a response', 'The response brings the level back to normal, and the correction stops'] },
    { type: 'formula', title: 'Body temperature (about 37 °C)', lines: ['The hypothalamus in the brain is the control centre', 'Too hot: sweating, vasodilation (skin vessels widen), hairs lie flat', 'Too cold: shivering, vasoconstriction (vessels narrow), hairs rise, less sweat'] },
    { type: 'formula', title: 'Blood sugar', lines: ['Rise after a meal: the pancreas releases insulin; the liver turns glucose into glycogen', 'Fall between meals: the pancreas releases glucagon; glycogen is turned back into glucose', 'Diabetes mellitus: the body does not make or respond to insulin, so blood sugar stays high', 'Test: Benedict’s test or a test strip on urine, or a blood glucose meter'] },
    { type: 'formula', title: 'The kidney and the nephron', lines: ['The nephron is the working unit: glomerulus, Bowman’s capsule, tubule and loop of Henlé', 'Ultrafiltration: pressure forces water, glucose, salts and urea out of the blood into the capsule; cells and large proteins stay in', 'Selective reabsorption: all the glucose and most of the water and salts return to the blood', 'Urine: water, urea and extra salts pass to the bladder'] },
    { type: 'formula', title: 'Water balance', lines: ['Low water in the blood: the pituitary gland releases more ADH', 'ADH makes the collecting duct more permeable to water, so more is reabsorbed and urine is small and concentrated', 'High water in the blood: less ADH, so the urine is large and dilute', 'The liver removes urea from amino acid breakdown (deamination)'] },
    { type: 'takeaway', text: 'Glucose should **not** be in healthy urine: it is all reabsorbed. If glucose or protein is found in urine, it can signal **diabetes** or **kidney damage**. Drinking enough water protects the kidney.' },
    { type: 'check', prompt: 'Which hormone lowers blood sugar?', options: ['Glucagon', 'ADH', 'Insulin', 'Adrenaline'], correct: 2, right: 'Correct! Insulin makes the liver and muscles take up glucose.', wrong: 'Insulin lowers blood sugar. Glucagon raises it.' },
  ],
  questions: questions(B62, [
    ['Which organ makes insulin?', ['Liver', 'Pancreas', 'Kidney', 'Stomach'], 1, 'The islets of Langerhans in the pancreas make insulin.', 'P.'],
    ['In hot weather the body loses heat by:', ['Vasoconstriction', 'Shivering', 'Sweating and vasodilation', 'Raising hairs'], 2, 'Sweat evaporates and wider skin vessels lose heat.', 'Cooling.'],
    ['Which substance is NOT normally found in urine?', ['Urea', 'Water', 'Glucose', 'Salts'], 2, 'All glucose is reabsorbed in healthy kidneys.', 'Reabsorbed.'],
    ['ADH acts on the:', ['Collecting duct of the kidney', 'Glomerulus', 'Liver', 'Pancreas'], 0, 'ADH increases water reabsorption in the collecting duct.', 'Water saving.'],
    ['Negative feedback means a change is:', ['Increased further', 'Reversed to return to normal', 'Ignored', 'Stored'], 1, 'Responses reduce the change.', 'Opposes.'],
    ['Ultrafiltration happens in the:', ['Glomerulus and Bowman’s capsule', 'Loop of Henlé only', 'Bladder', 'Ureter'], 0, 'High pressure forces small molecules out of the blood there.', 'Start of the nephron.'],
  ]),
};

export const bioUpperUnits: Unit[] = [
  { id: 'bio-al-4', title: 'Energy in Living Things', short: 'Energy', blurb: 'Photosynthesis and cellular respiration', lessons: [photosynthesis, respiration] },
  { id: 'bio-al-5', title: 'Inheritance and Change', short: 'Genetics & evolution', blurb: 'Mendel’s crosses, variation and natural selection', lessons: [genetics, evolution] },
  { id: 'bio-al-6', title: 'The Human Body at Work', short: 'Body systems', blurb: 'The heart and blood, homeostasis and the kidney', lessons: [transport, homeostasis] },
];
