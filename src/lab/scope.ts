/**
 * The microscope-and-drawing engine (canvas board Microscope): pick the objective, focus (never the coarse knob at ×40),
 * draw what you see by the drawing rules, and work out a number: the magnification of the drawing, a mitotic index, or
 * the size of an eyepiece-graticule unit.
 */

export type Specimen = 'onion' | 'cheek' | 'flower' | 'roottip' | 'graticule' | 'stem';

export interface Lens {
  label: string;
  /** Total magnification (eyepiece × objective). */
  total: number;
  /** Width of the field of view, mm. */
  fov: number;
}

export interface ScopeCalc {
  title: string;
  formula: string;
  a: { label: string; value: string };
  b: { label: string; value: string };
  /** The answer from the two numbers typed, or null when they are not both positive numbers. */
  out: (a: number, b: number) => { tag: string; line: string; title?: string } | null;
  note: string;
}

export interface ScopePractical {
  id: string;
  prep: [string, string, string];
  specimen: Specimen;
  lenses: Lens[];
  /** A hand lens: no coarse knob, so no warning at high power. */
  hand?: boolean;
  /** Size of one cell (mm), for "about 7 cells across", or null when the field holds the whole specimen. */
  cellMm: number | null;
  /** What the student should see when it is sharp at the highest power. */
  sharp: string;
  drawTitle: string;
  rules: [string, string, string, string];
  labels: string[];
  calc: ScopeCalc;
}

const pos = (v: number) => Number.isFinite(v) && v > 0;
const mag = (subject: string) => (d: number, r: number) =>
  pos(d) && pos(r) ? { tag: 'YOUR DRAWING · +10 XP', line: `${d} ÷ ${r} = ×${d / r >= 10 ? Math.round(d / r) : (d / r).toFixed(1)}`, title: `${subject}  ×${d / r >= 10 ? Math.round(d / r) : (d / r).toFixed(1)}` } : null;

const MICROSCOPE: Lens[] = [
  { label: '×4', total: 40, fov: 4.5 },
  { label: '×10', total: 100, fov: 1.8 },
  { label: '×40', total: 400, fov: 0.45 },
];

const CELL_RULES: [string, string, string, string] = ['Clear, continuous pencil lines, no shading', 'Label lines ruled, touching the part, never crossing', 'Only what you see: 3–4 cells, in proportion', 'A title and the magnification of your drawing'];

export const SCOPE_PRACTICALS: ScopePractical[] = [
  {
    id: 'o-onion',
    prep: ['PEEL THE EPIDERMIS', 'IODINE STAIN', 'COVERSLIP AT 45°'],
    specimen: 'onion',
    lenses: MICROSCOPE,
    cellMm: 0.25,
    sharp: 'Sharp. Walls, nuclei and nucleoli are clear: draw 3–4 cells. The ring at top right is an air bubble — don’t draw it.',
    drawTitle: 'Onion epidermis cells',
    rules: CELL_RULES,
    labels: ['cell wall', 'cytoplasm', 'nucleus'],
    calc: {
      title: 'Work Out the Magnification',
      formula: 'magnification = drawing size ÷ actual size',
      a: { label: 'ON YOUR DRAWING / mm', value: '50' },
      b: { label: 'REAL CELL / mm', value: '0.25' },
      out: mag('Onion epidermis cells'),
      note: 'The real length comes from the eyepiece graticule, or from the field of view: 1.8 mm across at ×100 holds about 7 cells.',
    },
  },
  {
    id: 'o-cheek',
    prep: ['SCRAPE THE CHEEK GENTLY', 'METHYLENE BLUE', 'COVERSLIP AT 45°'],
    specimen: 'cheek',
    lenses: MICROSCOPE,
    cellMm: 0.06,
    sharp: 'Sharp. Each cell has a dark blue nucleus and a thin membrane, with no cell wall. Draw 2–3 cells as you see them.',
    drawTitle: 'Human cheek cells',
    rules: CELL_RULES,
    labels: ['cell membrane', 'cytoplasm', 'nucleus'],
    calc: {
      title: 'Work Out the Magnification',
      formula: 'magnification = drawing size ÷ actual size',
      a: { label: 'ON YOUR DRAWING / mm', value: '40' },
      b: { label: 'REAL CELL / mm', value: '0.06' },
      out: mag('Human cheek cells'),
      note: 'Cheek cells are about 0.06 mm across: at ×400 the 0.45 mm field holds about 7 of them.',
    },
  },
  {
    id: 'o-flower',
    prep: ['CUT DOWN THE MIDDLE', 'A SHARP SCALPEL', 'LAY IT FLAT'],
    specimen: 'flower',
    lenses: [
      { label: 'Eye', total: 1, fov: 40 },
      { label: '×5', total: 5, fov: 16 },
      { label: '×10', total: 10, fov: 8 },
    ],
    hand: true,
    cellMm: null,
    sharp: 'Sharp through the lens: petals, stamens and the carpel are clear. Draw the whole half-flower, larger than life.',
    drawTitle: 'Half-flower',
    rules: ['Clear, continuous pencil lines, no shading', 'Label lines ruled, touching the part, never crossing', 'Every part in proportion, the cut surface shown', 'A title and the magnification of your drawing'],
    labels: ['petal', 'sepal', 'stamen', 'stigma', 'ovary'],
    calc: {
      title: 'Work Out the Magnification',
      formula: 'magnification = drawing length ÷ real length',
      a: { label: 'ON YOUR DRAWING / mm', value: '120' },
      b: { label: 'REAL FLOWER / mm', value: '30' },
      out: mag('Half-flower'),
      note: 'Measure the same line on the flower (with a ruler) and on your drawing, from the stalk to the top of the petals.',
    },
  },
  {
    id: 'a-mitosis',
    prep: ['TIP IN WARM HCl', 'ACETIC ORCEIN STAIN', 'SQUASH UNDER THE COVERSLIP'],
    specimen: 'roottip',
    lenses: MICROSCOPE,
    cellMm: 0.02,
    sharp: 'Sharp. The chromosomes are stained dark: find prophase, metaphase, anaphase and telophase among cells in interphase.',
    drawTitle: 'Root-tip cells in mitosis',
    rules: ['Clear, continuous pencil lines, no shading', 'Chromosomes drawn as you see them in each stage', 'One cell in each stage, labelled with its name', 'A title and the magnification'],
    labels: ['prophase', 'metaphase', 'anaphase', 'telophase'],
    calc: {
      title: 'Work Out the Mitotic Index',
      formula: 'mitotic index = cells in mitosis ÷ total cells',
      a: { label: 'CELLS IN MITOSIS', value: '14' },
      b: { label: 'TOTAL CELLS', value: '80' },
      out: (a, b) => (pos(a) && pos(b) && a <= b ? { tag: 'MITOTIC INDEX · +10 XP', line: `${a} ÷ ${b} = ${(a / b).toFixed(2)} (${Math.round((a / b) * 100)} % of cells dividing)` } : null),
      note: 'Count every cell in the field once, with a tally. The meristem just behind the tip divides fastest.',
    },
  },
  {
    id: 'a-graticule',
    prep: ['STAGE MICROMETER AT ×400', 'LINE UP BOTH SCALES', 'THEN THE ONION SLIDE'],
    specimen: 'graticule',
    lenses: MICROSCOPE,
    cellMm: 0.08,
    sharp: 'Sharp. The graticule scale lies over the cells: count how many eyepiece units one cell spans.',
    drawTitle: 'Onion cells with graticule',
    rules: ['Graticule lined up along the cell, end to end', 'Calibrated at the same objective you measure with', 'The mean of several cells, not one', 'Answer in µm, to the right precision'],
    labels: ['cell wall', 'nucleus'],
    calc: {
      title: 'Calibrate the Graticule',
      formula: '1 eyepiece unit = stage divisions × 10 µm ÷ eyepiece units',
      a: { label: 'STAGE DIVISIONS', value: '10' },
      b: { label: 'EYEPIECE UNITS', value: '40' },
      out: (a, b) => {
        if (!pos(a) || !pos(b)) return null;
        const epu = (a * 10) / b;
        return { tag: 'CALIBRATED · +10 XP', line: `1 eyepiece unit = ${a} × 10 µm ÷ ${b} = ${epu.toFixed(2)} µm, so a cell 32 units long is ${(32 * epu).toFixed(0)} µm` };
      },
      note: 'Each stage-micrometer division is 0.01 mm (10 µm). Recalibrate if you change the objective.',
    },
  },
  {
    id: 'a-tissue',
    prep: ['THIN TRANSVERSE SECTION', 'TOLUIDINE BLUE STAIN', 'LOW POWER FOR A PLAN'],
    specimen: 'stem',
    lenses: MICROSCOPE,
    cellMm: null,
    sharp: 'At ×400 you see single cells, which a plan leaves out. Go back to ×40 to draw the tissues.',
    drawTitle: 'Plan of a stem (T.S.)',
    rules: ['Outlines of tissues only, no single cells', 'Each tissue in proportion to the others', 'Every vascular bundle in its place', 'A title and the magnification'],
    labels: ['epidermis', 'cortex', 'vascular bundle', 'pith'],
    calc: {
      title: 'Work Out the Magnification',
      formula: 'magnification = drawing size ÷ actual size',
      a: { label: 'PLAN WIDTH / mm', value: '90' },
      b: { label: 'REAL STEM / mm', value: '3.0' },
      out: mag('Plan of a stem (T.S.)'),
      note: 'The real width comes from the field of view: at ×40 the 4.5 mm field holds the 3 mm stem with room to spare.',
    },
  },
];

export const findScope = (id: string | undefined): ScopePractical | undefined => SCOPE_PRACTICALS.find((p) => p.id === id);
