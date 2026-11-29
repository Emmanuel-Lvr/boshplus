/**
 * The Practical Lab's equipment pictures (docs/app-images-lab.md): realistic renders on transparent backgrounds, trimmed
 * (glassware with no padding, so the measurements below line up) and saved as webp. The glass is drawn pale and solid, so
 * liquids, scales and colour changes are drawn on top of it by the app, which keeps every reading exact.
 */
export const LAB_PICTURES = {
  ammeter: require('../../../assets/images/lab/lab-ammeter.webp'),
  beaker: require('../../../assets/images/lab/lab-beaker.webp'),
  burette: require('../../../assets/images/lab/lab-burette.webp'),
  conicalFlask: require('../../../assets/images/lab/lab-conical-flask.webp'),
  dropperBottle: require('../../../assets/images/lab/lab-dropper-bottle.webp'),
  pipette: require('../../../assets/images/lab/lab-pipette.webp'),
  retortStand: require('../../../assets/images/lab/lab-retort-stand.webp'),
  testTube: require('../../../assets/images/lab/lab-test-tube.webp'),
  testTubeRack: require('../../../assets/images/lab/lab-test-tube-rack.webp'),
  washBottle: require('../../../assets/images/lab/lab-wash-bottle.webp'),
  whiteTile: require('../../../assets/images/lab/lab-white-tile.webp'),
  bunsen: require('../../../assets/images/lab/lab-bunsen-burner.webp'),
  cells: require('../../../assets/images/lab/lab-cells.webp'),
  micrometer: require('../../../assets/images/lab/lab-micrometer.webp'),
  microscope: require('../../../assets/images/lab/lab-microscope.webp'),
  pendulum: require('../../../assets/images/lab/lab-pendulum.webp'),
  resistor: require('../../../assets/images/lab/lab-resistor.webp'),
  stopwatch: require('../../../assets/images/lab/lab-stopwatch.webp'),
  thermometer: require('../../../assets/images/lab/lab-thermometer.webp'),
  tripod: require('../../../assets/images/lab/lab-tripod-gauze.webp'),
  vernier: require('../../../assets/images/lab/lab-vernier-calipers.webp'),
  waterBath: require('../../../assets/images/lab/lab-water-bath.webp'),
  // Round 2 (2026-11-29), for the every-practical engines: measure and plot, crystals, microscope, flame and gas tests.
  spring: require('../../../assets/images/lab/lab-spring.webp'),
  metreRule: require('../../../assets/images/lab/lab-metre-rule.webp'),
  slottedMasses: require('../../../assets/images/lab/lab-slotted-masses.webp'),
  evaporatingBasin: require('../../../assets/images/lab/lab-evaporating-basin.webp'),
  filterFunnel: require('../../../assets/images/lab/lab-filter-funnel.webp'),
  measuringCylinder: require('../../../assets/images/lab/lab-measuring-cylinder.webp'),
  spatulaRod: require('../../../assets/images/lab/lab-spatula-rod.webp'),
  slide: require('../../../assets/images/lab/lab-slide.webp'),
  flameLoop: require('../../../assets/images/lab/lab-flame-loop.webp'),
  deliveryTube: require('../../../assets/images/lab/lab-delivery-tube.webp'),
  splint: require('../../../assets/images/lab/lab-splint.webp'),
  gasJar: require('../../../assets/images/lab/lab-gas-jar.webp'),
} as const;

export type LabPicture = keyof typeof LAB_PICTURES;

/** Width ÷ height of each picture, so it is shown whole without stretching. */
export const LAB_ASPECT: Record<LabPicture, number> = {
  ammeter: 640 / 632,
  beaker: 495 / 640,
  burette: 174 / 1100,
  conicalFlask: 608 / 900,
  dropperBottle: 202 / 640,
  pipette: 637 / 640,
  retortStand: 563 / 900,
  testTube: 205 / 900,
  testTubeRack: 640 / 496,
  washBottle: 310 / 640,
  whiteTile: 640 / 417,
  bunsen: 388 / 640,
  cells: 543 / 640,
  micrometer: 640 / 303,
  microscope: 364 / 640,
  pendulum: 396 / 640,
  resistor: 640 / 461,
  stopwatch: 534 / 640,
  thermometer: 80 / 640,
  tripod: 526 / 640,
  vernier: 640 / 219,
  waterBath: 632 / 640,
  spring: 121 / 640,
  metreRule: 65 / 900,
  slottedMasses: 271 / 640,
  evaporatingBasin: 640 / 399,
  filterFunnel: 411 / 640,
  measuringCylinder: 311 / 900,
  spatulaRod: 640 / 618,
  slide: 640 / 188,
  flameLoop: 623 / 640,
  deliveryTube: 376 / 640,
  splint: 640 / 565,
  gasJar: 342 / 640,
};

/** Where the blank screen sits on the stopwatch picture, as fractions of its width and height. */
export const STOPWATCH_SCREEN = { left: 0.196, right: 0.8, top: 0.367, bottom: 0.594 };

/**
 * Measured from the trimmed pictures, in the picture's own pixels. The burette is 174 × 1100: its glass tube runs from x 54
 * to 108 inside, the 0 mark sits at y 80 and the 50 mark at y 820, the stopcock starts at y 873. The conical flask is
 * 608 × 900 and the test tube 205 × 900.
 */
export const BURETTE_GEOMETRY = { w: 174, h: 1100, tubeCx: 81, innerLeft: 54, innerRight: 108, zero: 80, fifty: 820, liquidBottom: 860 };
export const FLASK_GEOMETRY = { w: 608, h: 900 };
/** The flask's inside up to `top` (a y in the picture): along its sloping walls, then round its base. */
export function flaskLiquidPath(top: number): string {
  const wall = (y: number) => (y - 260) * (197 / 520);
  const l = 201 - wall(top) + 8;
  const r = 405 + wall(top) - 8;
  return `M${l} ${top} L${r} ${top} L598 780 L592 830 L568 860 L520 880 L304 892 L88 880 L40 860 L16 830 L10 780 Z`;
}
export const TUBE_GEOMETRY = { w: 205, h: 900, left: 30, right: 174 };
/** The test tube's inside from `top` down to its round bottom. */
export const tubeLiquidPath = (top: number): string => `M30 ${top} L174 ${top} L174 838 L166 864 L146 882 L102 892 L60 882 L40 864 L30 838 Z`;

/** The meter picture's blank dial, as fractions of its width and height (the needle swings up and to the left). */
export const METER_DIAL = { left: 0.122, right: 0.873, top: 0.082, bottom: 0.606 };

/** The Practical Lab's tile pictures (docs/app-images-lab-tiles.md): glossy 3D icons that match the rest of the app. */
export const LAB_TILES = {
  practical: require('../../../assets/images/lab-tiles/lab-tile-practical.webp'),
  endpoint: require('../../../assets/images/lab-tiles/lab-tile-endpoint.webp'),
  qualitative: require('../../../assets/images/lab-tiles/lab-tile-qualitative.webp'),
  titration: require('../../../assets/images/lab-tiles/lab-tile-titration.webp'),
  reading: require('../../../assets/images/lab-tiles/lab-tile-reading.webp'),
  uncertainty: require('../../../assets/images/lab-tiles/lab-tile-uncertainty.webp'),
  planChem: require('../../../assets/images/lab-tiles/lab-tile-plan-chem.webp'),
  notebook: require('../../../assets/images/lab-tiles/lab-tile-notebook.webp'),
  foodTests: require('../../../assets/images/lab-tiles/lab-tile-food-tests.webp'),
  planBio: require('../../../assets/images/lab-tiles/lab-tile-plan-bio.webp'),
  pendulum: require('../../../assets/images/lab-tiles/lab-tile-pendulum.webp'),
  circuit: require('../../../assets/images/lab-tiles/lab-tile-circuit.webp'),
  examMode: require('../../../assets/images/lab-tiles/lab-tile-exam-mode.webp'),
  measurePlot: require('../../../assets/images/lab-tiles/lab-tile-measure-plot.webp'),
  microscope: require('../../../assets/images/lab-tiles/lab-tile-microscope.webp'),
  crystals: require('../../../assets/images/lab-tiles/lab-tile-crystals.webp'),
  flameTest: require('../../../assets/images/lab-tiles/lab-tile-flame-test.webp'),
  gasTests: require('../../../assets/images/lab-tiles/lab-tile-gas-tests.webp'),
  redox: require('../../../assets/images/lab-tiles/lab-tile-redox.webp'),
} as const;
