/**
 * The step-by-step engine (canvas board Walkthrough): a practical as a short method, each step with the equipment it uses,
 * why it is done, any safety point, and a quick check that must be right before moving on.
 */

import type { LabPicture } from '@/components/lab/pictures';

export interface MethodStep {
  title: string;
  body: string;
  why: string;
  safety?: string;
  pictures: LabPicture[];
  q: string;
  opts: [string, string, string];
  correct: 0 | 1 | 2;
}

export interface StepsPractical {
  id: string;
  tag: string;
  /** The reaction or the idea, shown above the steps. */
  lead: { title: string; line: string; body: string };
  steps: MethodStep[];
  done: { title: string; body: string };
}

export const STEPS_PRACTICALS: StepsPractical[] = [
  {
    id: 'o-crystals',
    tag: 'MAKING A SALT',
    lead: { title: 'THE REACTION', line: 'CuO(s) + H₂SO₄(aq) → CuSO₄(aq) + H₂O(l)', body: 'Black solid + colourless acid → blue solution. An insoluble base, so add it in excess and filter.' },
    steps: [
      { title: 'Warm the acid', body: 'Pour 25 cm³ of dilute sulphuric acid into a beaker and warm it gently on a tripod and gauze. Do not boil.', why: 'Warm acid reacts faster with the copper(II) oxide.', safety: 'Goggles on: hot acid can spit.', pictures: ['beaker', 'tripod', 'bunsen'], q: 'Why warm the acid?', opts: ['So the reaction goes faster', 'To make the acid stronger', 'To clean the beaker'], correct: 0 },
      { title: 'Add copper(II) oxide in excess', body: 'Turn off the Bunsen. Add CuO a spatula at a time, stirring, until some black solid stays undissolved.', why: 'Excess makes sure all the acid is used up, so none ends up in your crystals.', pictures: ['beaker', 'spatulaRod'], q: 'Why stop only when some solid stays?', opts: ['To make the solution bluer', 'So all the acid is used up', 'To speed up filtering'], correct: 1 },
      { title: 'Filter off the excess', body: 'Filter the warm mixture through a folded filter paper into an evaporating basin. The black CuO stays on the paper.', why: 'It leaves a pure blue copper(II) sulphate solution, the filtrate.', pictures: ['filterFunnel', 'evaporatingBasin'], q: 'What stays on the filter paper?', opts: ['Copper(II) sulphate', 'Unreacted copper(II) oxide', 'Water'], correct: 1 },
      { title: 'Heat to the crystallisation point', body: 'Heat the filtrate until about half has evaporated. Dip in a glass rod: if crystals form on it as it cools, stop heating.', why: 'Boiling to dryness drives off the water of crystallisation and leaves a white powder, not blue crystals.', safety: 'Heat gently; the basin and solution stay hot.', pictures: ['evaporatingBasin', 'tripod', 'bunsen'], q: 'Why not boil it until it is dry?', opts: ['It wastes gas', 'You lose the water of crystallisation', 'The crystals turn black'], correct: 1 },
      { title: 'Cool and crystallise', body: 'Leave the basin on the bench to cool slowly. Blue crystals grow as the solution cools.', why: 'Slow cooling gives bigger, better-shaped crystals.', pictures: ['evaporatingBasin'], q: 'How do you get bigger crystals?', opts: ['Cool it slowly', 'Cool it in ice', 'Stir while it cools'], correct: 0 },
      { title: 'Dry the crystals', body: 'Filter off the crystals, rinse with a little cold distilled water, and pat dry between filter papers.', why: 'Heating would dehydrate CuSO₄·5H₂O, so dry them cold.', pictures: ['filterFunnel', 'washBottle'], q: 'Why pat them dry instead of heating?', opts: ['Heat would drive off the water of crystallisation', 'Paper is quicker', 'Heat makes them dissolve'], correct: 0 },
    ],
    done: { title: 'Blue crystals of CuSO₄·5H₂O', body: 'You can now write this method from memory. Try it as a planning question next.' },
  },
  {
    id: 'o-chromatography',
    tag: 'SEPARATION',
    lead: { title: 'THE IDEA', line: 'Rf = distance moved by the spot ÷ distance moved by the solvent', body: 'Dyes that dissolve better in the solvent travel further up the paper, so a mixture separates into spots.' },
    steps: [
      { title: 'Draw a pencil base line', body: 'Rule a line in pencil 2 cm from the bottom of the chromatography paper.', why: 'Pencil does not dissolve in the solvent, so it does not run up the paper like ink.', pictures: ['metreRule'], q: 'Why draw the base line in pencil?', opts: ['Pencil does not dissolve and run', 'It is easier to rub out', 'Ink is too dark to see'], correct: 0 },
      { title: 'Spot the inks', body: 'Put a small spot of each ink on the line with a capillary tube. Let it dry, then spot again on top.', why: 'Small, concentrated spots give sharp, separate dyes.', pictures: ['dropperBottle'], q: 'Why keep the spots small?', opts: ['So the dyes separate clearly', 'To save ink', 'So the paper stays dry'], correct: 0 },
      { title: 'Stand it in the solvent', body: 'Stand the paper in a beaker with the solvent below the base line, and cover the beaker.', why: 'If the solvent covered the spots, the inks would dissolve into it instead of moving up the paper.', safety: 'Keep flammable solvents away from flames.', pictures: ['beaker'], q: 'Why must the solvent be below the base line?', opts: ['So the spots do not dissolve into the solvent', 'So it rises faster', 'To stop the paper falling'], correct: 0 },
      { title: 'Mark the solvent front', body: 'When the solvent is near the top, take the paper out and mark the solvent front in pencil at once. Let it dry.', why: 'The front disappears as the solvent evaporates, and you need it to work out Rf.', pictures: ['beaker', 'metreRule'], q: 'Why mark the front straight away?', opts: ['It disappears as the solvent evaporates', 'It changes colour', 'The dyes keep moving'], correct: 0 },
      { title: 'Work out the Rf values', body: 'Measure from the base line to the centre of each spot, and to the solvent front.', why: 'Rf is the same for a dye in the same solvent, so you can match it against known dyes.', pictures: ['metreRule'], q: 'A spot moves 3.0 cm and the solvent 7.5 cm. What is Rf?', opts: ['0.40', '2.5', '4.5'], correct: 0 },
    ],
    done: { title: 'Your chromatogram', body: 'A pure substance gives one spot; a mixture gives several. Matching Rf values identify the dyes.' },
  },
  {
    id: 'o-leaf-starch',
    tag: 'PHOTOSYNTHESIS',
    lead: { title: 'THE IDEA', line: 'carbon dioxide + water → glucose + oxygen (light, chlorophyll)', body: 'Leaves store the glucose they make as starch, so starch in a leaf shows it has been photosynthesising.' },
    steps: [
      { title: 'Boil the leaf', body: 'Drop the leaf into boiling water for about a minute.', why: 'Boiling kills the cells and breaks their membranes, so the iodine can get in later.', pictures: ['beaker', 'tripod', 'bunsen'], q: 'Why boil the leaf first?', opts: ['To break the membranes so iodine can enter', 'To remove the starch', 'To make it greener'], correct: 0 },
      { title: 'Remove the chlorophyll', body: 'Turn the Bunsen off. Put the leaf in a boiling tube of ethanol standing in the hot water.', why: 'Ethanol dissolves the chlorophyll, so the colour of the iodine test can be seen.', safety: 'Ethanol is flammable: never heat it over a flame.', pictures: ['testTube', 'waterBath'], q: 'Why turn the Bunsen off first?', opts: ['Ethanol vapour catches fire easily', 'The leaf would burn', 'Iodine only works cold'], correct: 0 },
      { title: 'Soften the leaf', body: 'Dip the white, brittle leaf back into the hot water for a few seconds.', why: 'Ethanol leaves it brittle; the water softens it so it spreads flat without cracking.', pictures: ['beaker'], q: 'Why dip it in water again?', opts: ['To soften it', 'To add starch', 'To stain it'], correct: 0 },
      { title: 'Test with iodine', body: 'Spread the leaf on a white tile and cover it with iodine solution.', why: 'The white tile shows the colour clearly.', pictures: ['whiteTile', 'dropperBottle'], q: 'What colour shows starch?', opts: ['Blue-black', 'Orange-brown', 'Brick-red'], correct: 0 },
      { title: 'Compare with a destarched leaf', body: 'Repeat with a leaf from a plant kept in the dark for 48 hours. It stays orange-brown.', why: 'It is the control: it shows the starch was made in the light, by photosynthesis.', pictures: ['whiteTile'], q: 'Why keep a plant in the dark for 48 hours?', opts: ['To use up its starch, as a control', 'To make more starch', 'To kill it'], correct: 0 },
    ],
    done: { title: 'Blue-black leaf: starch made in light', body: 'Next, try a variegated leaf: only the green parts turn blue-black, so chlorophyll is needed too.' },
  },
  {
    id: 'o-germination',
    tag: 'CONTROLLED EXPERIMENT',
    lead: { title: 'THE QUESTION', line: 'Do seeds need water, oxygen and warmth to germinate?', body: 'Four tubes, each missing one condition, compared with a control that has them all.' },
    steps: [
      { title: 'Tube A: no water', body: 'Put cress seeds on dry cotton wool in tube A, at room temperature.', why: 'It tests whether seeds need water.', pictures: ['testTubeRack'], q: 'What is missing from tube A?', opts: ['Water', 'Air', 'Warmth'], correct: 0 },
      { title: 'Tube B: the control', body: 'Put seeds on moist cotton wool in tube B, at room temperature, open to the air.', why: 'It has all three conditions, so the other tubes can be compared with it.', pictures: ['testTube'], q: 'Why do you need tube B?', opts: ['It is the control, with every condition', 'It has extra seeds', 'It tests light'], correct: 0 },
      { title: 'Tube C: no oxygen', body: 'Cover seeds with boiled, cooled water in tube C and pour a thin layer of oil on top.', why: 'Boiling drives out dissolved oxygen, and the oil stops air dissolving back in.', pictures: ['testTube', 'beaker'], q: 'Why is the water boiled first?', opts: ['To remove dissolved oxygen', 'To kill only the bacteria', 'To warm the seeds'], correct: 0 },
      { title: 'Tube D: cold', body: 'Put seeds on moist cotton wool in tube D and keep it in a refrigerator at about 4 °C.', why: 'It tests whether seeds need warmth.', pictures: ['testTube', 'thermometer'], q: 'What does tube D test?', opts: ['Warmth', 'Water', 'Light'], correct: 0 },
      { title: 'Read the results after 3 days', body: 'Only the seeds in tube B have germinated. A, C and D have not.', why: 'Seeds need water, oxygen and a suitable temperature to germinate.', pictures: ['testTubeRack'], q: 'Which tube shows that seeds need oxygen?', opts: ['C', 'A', 'D'], correct: 0 },
    ],
    done: { title: 'Water, oxygen and warmth', body: 'Change one condition at a time and keep everything else the same: that is what makes it a fair test.' },
  },
  {
    id: 'a-aspirin',
    tag: 'PURIFICATION',
    lead: { title: 'THE IDEA', line: 'More soluble hot, less soluble cold', body: 'Dissolve in the least hot solvent; insoluble impurities are filtered off hot, soluble ones stay in the cold solvent.' },
    steps: [
      { title: 'Dissolve in the least hot solvent', body: 'Warm the impure aspirin with the smallest volume of hot ethanol–water that just dissolves it.', why: 'With the least solvent, most of the aspirin crystallises out again on cooling.', safety: 'Ethanol is flammable: heat it in a water bath, not over a flame.', pictures: ['conicalFlask', 'waterBath'], q: 'Why use the minimum volume of hot solvent?', opts: ['So as much as possible crystallises on cooling', 'To make it dissolve faster', 'To dilute the impurities'], correct: 0 },
      { title: 'Filter while hot', body: 'Filter the hot solution quickly through a warmed funnel and fluted filter paper.', why: 'Insoluble impurities stay on the paper; a warm funnel stops aspirin crystallising in it.', pictures: ['filterFunnel', 'conicalFlask'], q: 'Why keep everything hot?', opts: ['So aspirin does not crystallise in the funnel', 'To kill bacteria', 'To dry the paper'], correct: 0 },
      { title: 'Cool slowly', body: 'Let the filtrate cool to room temperature, then stand it in iced water.', why: 'Soluble impurities stay dissolved while the purer aspirin crystallises.', pictures: ['beaker', 'thermometer'], q: 'Where do the soluble impurities end up?', opts: ['Dissolved in the cold solvent', 'In the crystals', 'On the filter paper'], correct: 0 },
      { title: 'Filter under reduced pressure', body: 'Collect the crystals by suction filtration and wash them with a little ice-cold solvent.', why: 'Ice-cold solvent rinses impurities off the surface without dissolving much aspirin.', pictures: ['filterFunnel', 'washBottle'], q: 'Why wash with ice-cold solvent?', opts: ['To rinse off impurities without dissolving the crystals', 'To cool them for storage', 'To make bigger crystals'], correct: 0 },
      { title: 'Dry the crystals', body: 'Dry them between filter papers, or in a warm oven well below the melting point.', why: 'Solvent left in the crystals would lower the melting point.', pictures: ['whiteTile'], q: 'Why must the crystals be dry before the melting point?', opts: ['Solvent left in lowers the melting point', 'Wet crystals weigh less', 'They would dissolve in the tube'], correct: 0 },
      { title: 'Take the melting point', body: 'Heat a little in a capillary tube in melting-point apparatus. Pure aspirin melts sharply at about 136 °C.', why: 'An impure sample melts lower, and over a range of temperatures.', pictures: ['thermometer'], q: 'An impure sample melts…', opts: ['lower, over a range', 'higher, and sharply', 'at exactly 136 °C'], correct: 0 },
    ],
    done: { title: 'Pure aspirin, melting sharply near 136 °C', body: 'The percentage yield is lower than 100 %: some aspirin always stays dissolved in the cold solvent.' },
  },
  {
    id: 'a-pigments',
    tag: 'CHROMATOGRAPHY',
    lead: { title: 'THE IDEA', line: 'Rf = distance moved by pigment ÷ distance moved by solvent', body: 'A leaf holds several pigments; each travels its own distance up the paper.' },
    steps: [
      { title: 'Extract the pigments', body: 'Grind a few leaves with a little sand and propanone in a pestle and mortar.', why: 'Grinding breaks open the cells and chloroplasts; propanone dissolves the pigments.', safety: 'Propanone is flammable: no flames nearby.', pictures: ['beaker', 'spatulaRod'], q: 'Why grind with sand?', opts: ['To break open the cells', 'To filter the extract', 'To add colour'], correct: 0 },
      { title: 'Build a concentrated spot', body: 'Put a tiny spot of extract on a pencil line 2 cm from the bottom. Dry it, then spot again ten times or more.', why: 'A small, concentrated spot gives sharp, well-separated bands.', pictures: ['dropperBottle'], q: 'Why spot many times, drying in between?', opts: ['To make a small, concentrated spot', 'To make the spot bigger', 'To speed up the solvent'], correct: 0 },
      { title: 'Run the chromatogram', body: 'Stand the paper in a sealed tube of solvent, with the solvent below the spot, away from bright light.', why: 'A sealed tube keeps the air full of solvent vapour; darkness stops the pigments fading.', pictures: ['testTube'], q: 'Why seal the tube?', opts: ['So the solvent does not evaporate off the paper', 'To keep the light in', 'To stop the paper moving'], correct: 0 },
      { title: 'Mark the front and the bands', body: 'Take the paper out before the solvent reaches the top. Mark the solvent front and the centre of each band in pencil.', why: 'You need both distances to work out Rf.', pictures: ['metreRule'], q: 'What do you measure for Rf?', opts: ['Band and solvent distances from the base line', 'The width of each band', 'The volume of solvent'], correct: 0 },
      { title: 'Identify the pigments', body: 'Carotene runs furthest (Rf near 0.95), then the xanthophylls and chlorophyll a, with chlorophyll b lowest.', why: 'Each pigment has its own Rf in a given solvent, so it can be identified.', pictures: ['metreRule'], q: 'A band moves 4.6 cm and the solvent 7.0 cm. What is its Rf?', opts: ['0.66', '1.52', '2.4'], correct: 0 },
    ],
    done: { title: 'Several pigments, each with its own Rf', body: 'Different pigments absorb different wavelengths, so together the leaf uses more of the light.' },
  },
  {
    id: 'a-quadrat',
    tag: 'ECOLOGY',
    lead: { title: 'THE IDEA', line: 'Random samples → an unbiased estimate', body: 'You cannot count every plant in a field, so you sample it fairly and take the mean.' },
    steps: [
      { title: 'Lay out the area', body: 'Mark out the field with two measuring tapes at right angles, as axes.', why: 'The axes give every point in the field a pair of coordinates.', pictures: ['metreRule'], q: 'Why use the tapes as axes?', opts: ['To give each point coordinates', 'To measure the plants', 'To keep animals out'], correct: 0 },
      { title: 'Pick random coordinates', body: 'Use random numbers, from a calculator or a table, to choose the coordinates of each quadrat.', why: 'Random placing avoids bias: you might otherwise choose the most interesting patches.', pictures: ['metreRule'], q: 'Why choose positions at random?', opts: ['To avoid bias', 'To save time', 'To find rare plants'], correct: 0 },
      { title: 'Place the quadrat', body: 'Put the 0.5 m × 0.5 m quadrat with its corner on each coordinate.', why: 'The same size, placed the same way every time, makes the samples comparable.', pictures: ['metreRule'], q: 'Why always use the same quadrat?', opts: ['So the samples can be compared', 'It is lighter', 'To count more animals'], correct: 0 },
      { title: 'Estimate percentage cover', body: 'The quadrat has 100 small squares. Count the squares more than half covered by the species.', why: 'Percentage cover suits plants such as grasses that are hard to count one by one.', pictures: ['metreRule'], q: 'A species fills 37 of the 100 squares. Its cover is…', opts: ['37 %', '63 %', '0.37 %'], correct: 0 },
      { title: 'Take enough samples', body: 'Do at least 10 quadrats and work out the mean percentage cover.', why: 'More samples make the mean represent the whole area better.', pictures: ['metreRule'], q: 'Why take the mean of 10 or more?', opts: ['So the result represents the whole area', 'To finish faster', 'So each quadrat is bigger'], correct: 0 },
    ],
    done: { title: 'Mean percentage cover', body: 'To see how cover changes across a habitat, use a transect instead: quadrats at regular intervals along a line.' },
  },
];

export const findSteps = (id: string | undefined): StepsPractical | undefined => STEPS_PRACTICALS.find((p) => p.id === id);
