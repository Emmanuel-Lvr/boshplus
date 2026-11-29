/**
 * The "measure and plot" engine (canvas board MeasurePlot): change one thing, take a reading each time, fill the results
 * table, plot the graph and get the answer from the line. Every practical here is plain data: the readings come from the
 * physics (or chemistry, or biology) with a small fixed scatter, so a student sees the same sensible set each time, and the
 * answer is worked out from the student's own line of best fit, never typed in.
 */

import type { LabPicture } from '@/components/lab/pictures';

export type FitKind = 'origin' | 'line' | 'curve' | 'peak' | 'extrapolate';

export interface PlotColumn {
  head: string;
  /** Its name on the card under the picture ("EXTENSION"); without one, the card is left out. */
  card?: string;
  dp: number;
  f: (x: number, r: number) => number;
}

export interface PlotPractical {
  id: string;
  /** What to do, with **bold** for the quantities. */
  intro: string;
  /** The picture above the controls: the design's spring rig, the glass block, or the equipment on a bench. */
  rig: 'spring' | 'glass' | 'bench';
  apparatus: LabPicture[];
  /** The three cards under the picture: what is changed, what is read, and (when there is one) what is worked out. */
  xCard: string;
  xUnit: string;
  instrument: string;
  readUnit: string;
  next: string;
  back: string;
  xs: number[];
  xHead: string;
  xDp: number;
  readHead: string;
  readDp: number;
  /** The true reading for each x. */
  model: (x: number) => number;
  /** Scatter (± this much at most) added to the model, the same each time. */
  noise?: number;
  /** The smallest step the instrument reads (0.5 for a thermometer read to half a degree). Defaults to the table's dp. */
  step?: number;
  /** Readings given exactly, when the scatter matters (the design's own set for Hooke’s law). */
  fixed?: number[];
  derived: PlotColumn[];
  /** What is plotted: 'x', 'r' (the reading) or the index of a derived column. */
  plotX: 'x' | 'r' | number;
  plotY: 'x' | 'r' | number;
  xLabel: string;
  yLabel: string;
  fit: FitKind;
  /** For 'extrapolate': the x the line is drawn back to (the moment of mixing). */
  at?: number;
  result: (g: GraphResult) => { tag: string; line: string; note: string };
}

export interface PlotRow {
  x: number;
  r: number;
  d: number[];
}

export interface GraphResult {
  pts: { x: number; y: number }[];
  /** The straight line (gradient and intercept), for line fits. */
  m: number;
  c: number;
  /** The gradient triangle, over more than half the line. */
  tri: { x1: number; x2: number; y1: number; y2: number } | null;
  /** Where two lines meet ('peak'). */
  meet: { x: number; y: number } | null;
  /** The extrapolated value and the steady value before ('extrapolate'). */
  at: { x: number; y: number; before: number } | null;
  /** The highest point ('curve'). */
  best: { x: number; y: number } | null;
  /** Where the line crosses y = 0. */
  cross: number | null;
}

/* ------------------------------------------------------------------ numbers */

const hash = (s: string): number => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 2147483647, 7) || 7;

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const roundTo = (v: number, step: number): number => Math.round(v / step) * step;

/** A number to `dp` places, with a proper minus sign. */
export const fmt = (v: number, dp: number): string => (Object.is(Math.round(v * 10 ** dp), -0) ? 0 : v).toFixed(dp).replace('-', '−');

/** To `sf` significant figures. */
export function sig(v: number, sf = 3): string {
  if (v === 0 || !Number.isFinite(v)) return '0';
  const dp = Math.max(0, sf - 1 - Math.floor(Math.log10(Math.abs(v))));
  return fmt(Number(v.toPrecision(sf)), dp);
}

/** 2.03 × 10¹¹ */
export function sci(v: number, sf = 3): string {
  if (v === 0 || !Number.isFinite(v)) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  const sup = String(e).replace('-', '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${fmt(v / 10 ** e, sf - 1)} × 10${sup}`;
}

/** The readings a practical gives: the model plus its fixed scatter, rounded to what the instrument reads. */
export function plotRows(p: PlotPractical): PlotRow[] {
  const rnd = seeded(hash(p.id));
  const step = p.step ?? 10 ** -p.readDp;
  return p.xs.map((x, i) => {
    const raw = p.fixed ? p.fixed[i] : p.model(x) + (p.noise ?? 0) * (rnd() * 2 - 1);
    const r = Number(roundTo(raw, step).toFixed(p.readDp));
    return { x, r, d: p.derived.map((c) => Number(c.f(x, r).toFixed(c.dp))) };
  });
}

const pick = (row: PlotRow, which: 'x' | 'r' | number): number => (which === 'x' ? row.x : which === 'r' ? row.r : row.d[which]);

export const plotPoint = (p: PlotPractical, row: PlotRow) => ({ x: pick(row, p.plotX), y: pick(row, p.plotY) });

function leastSquares(pts: { x: number; y: number }[], throughOrigin: boolean): { m: number; c: number } {
  if (pts.length === 0) return { m: 0, c: 0 };
  if (throughOrigin) {
    const sxx = pts.reduce((a, q) => a + q.x * q.x, 0);
    return { m: sxx ? pts.reduce((a, q) => a + q.x * q.y, 0) / sxx : 0, c: 0 };
  }
  const n = pts.length;
  const mx = pts.reduce((a, q) => a + q.x, 0) / n;
  const my = pts.reduce((a, q) => a + q.y, 0) / n;
  const sxx = pts.reduce((a, q) => a + (q.x - mx) ** 2, 0);
  const m = sxx ? pts.reduce((a, q) => a + (q.x - mx) * (q.y - my), 0) / sxx : 0;
  return { m, c: my - m * mx };
}

/** Everything the graph and the answer need, from the rows plotted so far. */
export function analyse(p: PlotPractical, rows: PlotRow[]): GraphResult {
  const pts = rows.map((r) => plotPoint(p, r));
  const empty: GraphResult = { pts, m: 0, c: 0, tri: null, meet: null, at: null, best: null, cross: null };
  if (pts.length < 2) return empty;
  if (p.fit === 'origin' || p.fit === 'line') {
    const { m, c } = leastSquares(pts, p.fit === 'origin');
    const xs = pts.map((q) => q.x);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    // The triangle covers the middle 70 % of the line: "more than half", as examiners ask.
    const x1 = lo + (hi - lo) * 0.15;
    const x2 = lo + (hi - lo) * 0.85;
    return { ...empty, m, c, tri: { x1, x2, y1: m * x1 + c, y2: m * x2 + c }, cross: m ? -c / m : null };
  }
  if (p.fit === 'peak') {
    const top = pts.reduce((b, q, i) => (q.y > pts[b].y ? i : b), 0);
    const up = leastSquares(pts.slice(0, top + 1), false);
    const down = leastSquares(pts.slice(top), false);
    if (top === 0 || top === pts.length - 1 || up.m === down.m) return { ...empty, best: pts[top] };
    const x = (down.c - up.c) / (up.m - down.m);
    return { ...empty, meet: { x, y: up.m * x + up.c }, best: pts[top] };
  }
  if (p.fit === 'extrapolate') {
    const at = p.at ?? 0;
    const before = pts.filter((q) => q.x < at);
    const top = pts.reduce((b, q, i) => (q.y > pts[b].y ? i : b), 0);
    const after = pts.filter((q, i) => q.x > at && i > top);
    if (after.length < 2 || before.length === 0) return { ...empty, best: pts[top] };
    const { m, c } = leastSquares(after, false);
    return { ...empty, m, c, at: { x: at, y: m * at + c, before: before.reduce((a, q) => a + q.y, 0) / before.length }, best: pts[top] };
  }
  const best = pts.reduce((b, q) => (q.y > b.y ? q : b), pts[0]);
  return { ...empty, best };
}

/** What the examiner looks for on this kind of graph, the last line depending on the line drawn. */
export function examinerChecks(p: PlotPractical, n: number, total: number): { text: string; ok: boolean }[] {
  const last: Record<FitKind, string> = {
    origin: 'One thin straight line of best fit; triangle over half the line',
    line: 'One thin straight line of best fit; triangle over half the line',
    curve: 'One smooth curve through the points, not joined dot to dot',
    peak: 'Two straight lines of best fit, extended until they meet',
    extrapolate: 'The cooling line drawn back to the moment of mixing',
  };
  return [
    { text: `Axes labelled with quantity and unit: ${p.yLabel}, ${p.xLabel}`, ok: n >= 1 },
    { text: 'Points plotted to half a small square, as crosses', ok: n >= 1 },
    { text: 'Points fill more than half the grid', ok: n >= Math.ceil(total / 2) },
    { text: last[p.fit], ok: n >= total },
  ];
}

/* ------------------------------------------------------------------ the practicals */

const SUCROSE_KPA: [number, number][] = [
  [0, 0],
  [0.1, -260],
  [0.2, -540],
  [0.3, -860],
  [0.4, -1120],
  [0.5, -1450],
  [0.6, -1800],
];
/** The water potential of a sucrose solution (kPa), read from the usual table. */
export function sucroseWaterPotential(c: number): number {
  const i = SUCROSE_KPA.findIndex(([k]) => k >= c);
  if (i <= 0) return i === 0 ? 0 : SUCROSE_KPA[SUCROSE_KPA.length - 1][1];
  const [c0, w0] = SUCROSE_KPA[i - 1];
  const [c1, w1] = SUCROSE_KPA[i];
  return w0 + ((w1 - w0) * (c - c0)) / (c1 - c0);
}

const pct = (start: number) => (_: number, r: number) => ((r - start) / start) * 100;
const inv = (_: number, r: number) => 1000 / r;
const deg = (v: number) => (v * 180) / Math.PI;
const rad = (v: number) => (v * Math.PI) / 180;
const triD = (g: GraphResult) => (g.tri ? { dx: g.tri.x2 - g.tri.x1, dy: g.tri.y2 - g.tri.y1 } : { dx: 0, dy: 0 });

export const PLOT_PRACTICALS: PlotPractical[] = [
  /* ---------------- O Level Physics */
  {
    id: 'o-hooke',
    intro: 'Hang 100 g slotted masses (1.0 N each) on the spring one at a time. Read the pointer against the metre rule each time, then plot **load F** against **extension e** and find the spring constant **k**.',
    rig: 'spring',
    apparatus: ['spring', 'metreRule', 'slottedMasses'],
    xCard: 'LOAD',
    xUnit: 'N',
    instrument: 'POINTER',
    readUnit: 'cm',
    next: 'Add 100 g',
    back: 'Take one off',
    xs: [0, 1, 2, 3, 4, 5],
    xHead: 'F / N',
    xDp: 1,
    readHead: 'POINTER / cm',
    readDp: 1,
    model: (f) => 20 + 4 * f,
    fixed: [20.0, 24.1, 27.9, 32.0, 36.2, 39.9],
    derived: [{ head: 'e / cm', card: 'EXTENSION', dp: 1, f: (_, r) => r - 20.0 }],
    plotX: 0,
    plotY: 'x',
    xLabel: 'extension e / cm',
    yLabel: 'load F / N',
    fit: 'origin',
    result: (g) => {
      const { dx, dy } = triD(g);
      return {
        tag: 'SPRING CONSTANT · +15 XP',
        line: `k = ΔF ÷ Δe = ${fmt(dy, 1)} N ÷ ${fmt(dx / 100, 3)} m = ${sig((dy / dx) * 100, 2)} N m⁻¹`,
        note: 'A straight line through the origin: extension is proportional to load, so the spring obeys Hooke’s law.',
      };
    },
  },
  {
    id: 'o-moments',
    intro: 'A metre rule balances on a knife edge at its 50.0 cm mark. Hang a load **W** 10.0 cm from the pivot, then slide a 1.0 N weight along the other side until the rule balances again and read its distance **d** from the pivot.',
    rig: 'bench',
    apparatus: ['metreRule', 'slottedMasses'],
    xCard: 'LOAD W',
    xUnit: 'N',
    instrument: 'DISTANCE d',
    readUnit: 'cm',
    next: 'Next load',
    back: 'Back one',
    xs: [0.5, 1.0, 1.5, 2.0, 2.5, 3.0],
    xHead: 'W / N',
    xDp: 1,
    readHead: 'd / cm',
    readDp: 1,
    model: (w) => (w * 10.0) / 1.0,
    noise: 0.3,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'load W / N',
    yLabel: 'distance d / cm',
    fit: 'origin',
    result: (g) => ({
      tag: 'PRINCIPLE OF MOMENTS · +15 XP',
      line: `Gradient = ${fmt(g.m, 1)} cm N⁻¹; the theory gives 10.0 cm ÷ 1.0 N = 10.0 cm N⁻¹`,
      note: 'W × 10.0 cm = 1.0 N × d at every balance: the clockwise moment equals the anticlockwise moment.',
    }),
  },
  {
    id: 'o-refraction',
    intro: 'Shine a ray into the glass block at angle of incidence **i**, mark where it leaves, join the points and measure the angle of refraction **r** with a protractor. Plot **sin i** against **sin r**.',
    rig: 'glass',
    apparatus: [],
    xCard: 'ANGLE i',
    xUnit: '°',
    instrument: 'ANGLE r',
    readUnit: '°',
    next: 'Next angle',
    back: 'Back one',
    xs: [20, 30, 40, 50, 60, 70],
    xHead: 'i / °',
    xDp: 0,
    readHead: 'r / °',
    readDp: 0,
    model: (i) => deg(Math.asin(Math.sin(rad(i)) / 1.5)),
    noise: 0.6,
    derived: [
      { head: 'sin i', dp: 3, f: (i) => Math.sin(rad(i)) },
      { head: 'sin r', dp: 3, f: (_, r) => Math.sin(rad(r)) },
    ],
    plotX: 1,
    plotY: 0,
    xLabel: 'sin r',
    yLabel: 'sin i',
    fit: 'origin',
    result: (g) => ({
      tag: 'REFRACTIVE INDEX · +15 XP',
      line: `n = gradient = sin i ÷ sin r = ${fmt(g.m, 2)}`,
      note: 'sin i ÷ sin r is the same for every angle (Snell’s law). For glass it is about 1.5.',
    }),
  },
  {
    id: 'o-ohm',
    intro: 'Connect the resistor in series with an ammeter and a rheostat, with a voltmeter across the resistor. Set each current **I** with the rheostat and read the voltage **V**. Plot **V** against **I**.',
    rig: 'bench',
    apparatus: ['cells', 'ammeter', 'resistor'],
    xCard: 'AMMETER',
    xUnit: 'A',
    instrument: 'VOLTMETER',
    readUnit: 'V',
    next: 'Turn the rheostat',
    back: 'Back one',
    xs: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
    xHead: 'I / A',
    xDp: 2,
    readHead: 'V / V',
    readDp: 2,
    model: (i) => 4.7 * i,
    noise: 0.03,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'current I / A',
    yLabel: 'p.d. V / V',
    fit: 'origin',
    result: (g) => {
      const { dx, dy } = triD(g);
      return {
        tag: 'RESISTANCE · +15 XP',
        line: `R = ΔV ÷ ΔI = ${fmt(dy, 2)} V ÷ ${fmt(dx, 2)} A = ${sig(dy / dx, 2)} Ω`,
        note: 'A straight line through the origin: V is proportional to I, so the resistor obeys Ohm’s law at a steady temperature.',
      };
    },
  },
  {
    id: 'o-lens',
    intro: 'Place the object at distance **u** from the converging lens and move the screen until the image is sharp. Read the image distance **v**. Plot **1/v** against **1/u**.',
    rig: 'bench',
    apparatus: ['metreRule'],
    xCard: 'OBJECT u',
    xUnit: 'cm',
    instrument: 'IMAGE v',
    readUnit: 'cm',
    next: 'Move the object',
    back: 'Back one',
    xs: [20, 25, 30, 35, 40, 50],
    xHead: 'u / cm',
    xDp: 1,
    readHead: 'v / cm',
    readDp: 1,
    model: (u) => (u * 15) / (u - 15),
    noise: 0.3,
    derived: [
      { head: '1/u / cm⁻¹', dp: 4, f: (u) => 1 / u },
      { head: '1/v / cm⁻¹', dp: 4, f: (_, v) => 1 / v },
    ],
    plotX: 0,
    plotY: 1,
    xLabel: '1/u / cm⁻¹',
    yLabel: '1/v / cm⁻¹',
    fit: 'line',
    result: (g) => ({
      tag: 'FOCAL LENGTH · +15 XP',
      line: `1/f = intercept = ${fmt(g.c, 4)} cm⁻¹, so f = ${sig(1 / g.c, 3)} cm`,
      note: `The line has gradient ${fmt(g.m, 2)} (about −1) because 1/u + 1/v = 1/f.`,
    }),
  },
  {
    id: 'o-density',
    intro: 'Fill a measuring cylinder to 50.0 cm³. Weigh each piece of the same rock, lower it in on a thread and read the new water level. Plot the **total mass** against the **volume of water displaced**.',
    rig: 'bench',
    apparatus: ['measuringCylinder', 'beaker'],
    xCard: 'MASS IN',
    xUnit: 'g',
    instrument: 'WATER LEVEL',
    readUnit: 'cm³',
    next: 'Add a piece',
    back: 'Take one out',
    xs: [0, 26.0, 51.5, 78.0, 104.5, 130.0],
    xHead: 'm / g',
    xDp: 1,
    readHead: 'LEVEL / cm³',
    readDp: 1,
    step: 0.5,
    model: (m) => 50 + m / 2.6,
    noise: 0.3,
    derived: [{ head: 'V / cm³', card: 'VOLUME', dp: 1, f: (_, r) => r - 50.0 }],
    plotX: 0,
    plotY: 'x',
    xLabel: 'volume V / cm³',
    yLabel: 'mass m / g',
    fit: 'origin',
    result: (g) => ({
      tag: 'DENSITY · +15 XP',
      line: `ρ = gradient = ${fmt(g.m, 2)} g cm⁻³ = ${sig(g.m * 1000, 2)} kg m⁻³`,
      note: 'Each piece pushes the water up by its own volume, so mass is proportional to volume for one material.',
    }),
  },
  {
    id: 'o-cooling',
    intro: 'Fill a beaker with hot water, stir gently and read the thermometer every 30 s for five minutes. Plot **temperature** against **time**.',
    rig: 'bench',
    apparatus: ['beaker', 'thermometer', 'stopwatch'],
    xCard: 'TIME',
    xUnit: 's',
    instrument: 'THERMOMETER',
    readUnit: '°C',
    next: 'Wait 30 s',
    back: 'Back one',
    xs: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300],
    xHead: 't / s',
    xDp: 0,
    readHead: 'θ / °C',
    readDp: 1,
    step: 0.5,
    model: (t) => 22 + 58 * Math.exp(-t / 260),
    noise: 0.2,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'time t / s',
    yLabel: 'temperature θ / °C',
    fit: 'curve',
    result: (g) => {
      const first = g.pts[0].y - g.pts[2].y;
      const last = g.pts[g.pts.length - 3].y - g.pts[g.pts.length - 1].y;
      return {
        tag: 'COOLING CURVE · +15 XP',
        line: `It fell ${fmt(first, 1)} °C in the first minute but only ${fmt(last, 1)} °C in the last`,
        note: 'The further the water is above room temperature, the faster it loses heat, so the curve gets flatter.',
      };
    },
  },
  /* ---------------- O Level Chemistry */
  {
    id: 'o-rate',
    intro: 'Make each sodium thiosulphate solution up to 50 cm³ with water, add 10 cm³ of dilute hydrochloric acid and start the clock. Stop it when the cross under the flask disappears. Plot **1/t** against the **volume of thiosulphate**.',
    rig: 'bench',
    apparatus: ['conicalFlask', 'measuringCylinder', 'stopwatch'],
    xCard: 'THIOSULPHATE',
    xUnit: 'cm³',
    instrument: 'STOPWATCH',
    readUnit: 's',
    next: 'Next mixture',
    back: 'Back one',
    xs: [10, 20, 30, 40, 50],
    xHead: 'V / cm³',
    xDp: 1,
    readHead: 't / s',
    readDp: 1,
    model: (v) => 1100 / v,
    noise: 1.2,
    derived: [{ head: '1/t / 10⁻³ s⁻¹', dp: 1, f: inv }],
    plotX: 'x',
    plotY: 0,
    xLabel: 'volume of thiosulphate / cm³',
    yLabel: '1/t / 10⁻³ s⁻¹',
    fit: 'origin',
    result: (g) => ({
      tag: 'RATE · +15 XP',
      line: `A straight line through the origin, gradient ${fmt(g.m, 2)} × 10⁻³ s⁻¹ per cm³`,
      note: 'The total volume stays 50 cm³, so the volume of thiosulphate measures its concentration: rate is proportional to concentration.',
    }),
  },
  {
    id: 'o-temp-change',
    intro: 'Put 25.0 cm³ of dilute HCl in a polystyrene cup. Add aqueous NaOH 5.0 cm³ at a time, stir and read the highest temperature each time. Plot **temperature** against **volume of NaOH added**.',
    rig: 'bench',
    apparatus: ['beaker', 'thermometer', 'measuringCylinder'],
    xCard: 'NaOH ADDED',
    xUnit: 'cm³',
    instrument: 'THERMOMETER',
    readUnit: '°C',
    next: 'Add 5 cm³',
    back: 'Back one',
    xs: [0, 5, 10, 15, 20, 25, 30, 35, 40],
    xHead: 'V / cm³',
    xDp: 1,
    readHead: 'θ / °C',
    readDp: 1,
    step: 0.5,
    model: (v) => (v <= 25 ? 24.0 + 0.28 * v : 31.0 - 0.12 * (v - 25)),
    noise: 0.15,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'volume of NaOH / cm³',
    yLabel: 'temperature θ / °C',
    fit: 'peak',
    result: (g) => ({
      tag: 'END POINT · +15 XP',
      line: g.meet ? `The lines meet at ${fmt(g.meet.x, 1)} cm³ and ${fmt(g.meet.y, 1)} °C: a rise of ${fmt(g.meet.y - g.pts[0].y, 1)} °C` : 'Draw a line through each set of points.',
      note: 'Until the acid is used up the reaction gives out heat; after that, cool alkali only cools the mixture. Where the lines meet, the acid is just neutralised.',
    }),
  },
  /* ---------------- O Level Biology */
  {
    id: 'o-osmosis',
    intro: 'Six potato cylinders, each 2.50 g, stand in sucrose solutions for 30 minutes. Blot each one dry and weigh it again. Plot the **percentage change in mass** against **concentration**.',
    rig: 'bench',
    apparatus: ['beaker', 'measuringCylinder'],
    xCard: 'SUCROSE',
    xUnit: 'mol dm⁻³',
    instrument: 'BALANCE',
    readUnit: 'g',
    next: 'Next solution',
    back: 'Back one',
    xs: [0, 0.2, 0.4, 0.6, 0.8, 1.0],
    xHead: 'c / mol dm⁻³',
    xDp: 1,
    readHead: 'MASS AFTER / g',
    readDp: 2,
    model: (c) => 2.5 * (1 + (12 - 40 * c) / 100),
    noise: 0.02,
    derived: [{ head: 'CHANGE / %', card: 'CHANGE', dp: 1, f: pct(2.5) }],
    plotX: 'x',
    plotY: 0,
    xLabel: 'sucrose / mol dm⁻³',
    yLabel: 'change in mass / %',
    fit: 'line',
    result: (g) => ({
      tag: 'NO CHANGE · +15 XP',
      line: g.cross === null ? 'Draw the line.' : `The line crosses zero at ${fmt(g.cross, 2)} mol dm⁻³ sucrose`,
      note: 'At that concentration the potato neither gains nor loses water: its cells have the same concentration as the solution.',
    }),
  },
  {
    id: 'o-enzymes',
    intro: 'Mix amylase and starch in a water bath at each temperature. Every 30 s, put a drop on a spotting tile with iodine. Record the time when it no longer turns blue-black, then plot the **rate (1/t)** against **temperature**.',
    rig: 'bench',
    apparatus: ['waterBath', 'testTubeRack', 'dropperBottle'],
    xCard: 'WATER BATH',
    xUnit: '°C',
    instrument: 'STARCH GONE AT',
    readUnit: 's',
    next: 'Next temperature',
    back: 'Back one',
    xs: [10, 20, 30, 40, 50, 60],
    xHead: 'θ / °C',
    xDp: 0,
    readHead: 't / s',
    readDp: 0,
    step: 30,
    model: () => 0,
    fixed: [300, 150, 90, 60, 120, 390],
    derived: [{ head: '1/t / 10⁻³ s⁻¹', dp: 1, f: inv }],
    plotX: 'x',
    plotY: 0,
    xLabel: 'temperature / °C',
    yLabel: 'rate 1/t / 10⁻³ s⁻¹',
    fit: 'curve',
    result: (g) => ({
      tag: 'OPTIMUM · +15 XP',
      line: g.best ? `Fastest at ${fmt(g.best.x, 0)} °C: the optimum temperature` : 'Plot the points.',
      note: 'The rate rises with temperature up to the optimum, then falls as the amylase is denatured.',
    }),
  },
  {
    id: 'o-transpiration',
    intro: 'A leafy shoot sits in a bubble potometer with a fan blowing on it. Read how far the air bubble has moved along the scale each minute, then plot **distance** against **time**.',
    rig: 'bench',
    apparatus: ['metreRule', 'stopwatch'],
    xCard: 'TIME',
    xUnit: 'min',
    instrument: 'BUBBLE MOVED',
    readUnit: 'mm',
    next: 'Wait 1 minute',
    back: 'Back one',
    xs: [0, 1, 2, 3, 4, 5],
    xHead: 't / min',
    xDp: 0,
    readHead: 'd / mm',
    readDp: 0,
    model: (t) => 11 * t,
    noise: 0.6,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'time / min',
    yLabel: 'distance moved / mm',
    fit: 'origin',
    result: (g) => ({
      tag: 'RATE OF WATER UPTAKE · +15 XP',
      line: `Rate = gradient = ${fmt(g.m, 1)} mm min⁻¹ in moving air, against 4 mm min⁻¹ in still air`,
      note: 'Moving air carries water vapour away from the leaves, so they lose water faster and the shoot takes up more.',
    }),
  },
  /* ---------------- A Level Chemistry */
  {
    id: 'a-hess',
    intro: 'Read the temperature of 50.0 cm³ of water every 30 s. At 150 s add 4.00 g of anhydrous CuSO₄ and stir. Plot **temperature** against **time** and extrapolate the cooling line back to 150 s for the true rise.',
    rig: 'bench',
    apparatus: ['beaker', 'thermometer', 'stopwatch'],
    xCard: 'TIME',
    xUnit: 's',
    instrument: 'THERMOMETER',
    readUnit: '°C',
    next: 'Wait 30 s',
    back: 'Back one',
    xs: [0, 30, 60, 90, 120, 180, 210, 240, 270, 300, 330, 360],
    xHead: 't / s',
    xDp: 0,
    readHead: 'θ / °C',
    readDp: 1,
    model: (t) => (t < 150 ? 21.0 : t === 180 ? 28.5 : 29.75 - 0.005 * t),
    noise: 0.1,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'time / s',
    yLabel: 'temperature / °C',
    fit: 'extrapolate',
    at: 150,
    result: (g) => {
      if (!g.at) return { tag: 'ENTHALPY · +15 XP', line: 'Draw the cooling line.', note: '' };
      const dT = g.at.y - g.at.before;
      const n = 4.0 / 159.6;
      const dH1 = -(50.0 * 4.18 * dT) / n / 1000;
      return {
        tag: 'ENTHALPY · +15 XP',
        line: `ΔT = ${fmt(dT, 1)} K, so ΔH₁ = −(50.0 × 4.18 × ${fmt(dT, 1)}) ÷ 0.0251 = ${fmt(dH1, 1)} kJ mol⁻¹`,
        note: `With ΔH₂ = +11.7 kJ mol⁻¹ for dissolving the hydrated salt, Hess’s law gives ΔH(hydration) = ΔH₁ − ΔH₂ = ${fmt(dH1 - 11.7, 1)} kJ mol⁻¹.`,
      };
    },
  },
  {
    id: 'a-order',
    intro: 'Mix potassium iodide at five concentrations with peroxodisulphate, a little thiosulphate and starch. Time how long until the blue-black colour appears. Plot **1/t** against **[I⁻]**.',
    rig: 'bench',
    apparatus: ['beaker', 'measuringCylinder', 'stopwatch'],
    xCard: '[I⁻]',
    xUnit: 'mol dm⁻³',
    instrument: 'STOPWATCH',
    readUnit: 's',
    next: 'Next mixture',
    back: 'Back one',
    xs: [0.02, 0.04, 0.06, 0.08, 0.1],
    xHead: '[I⁻] / mol dm⁻³',
    xDp: 3,
    readHead: 't / s',
    readDp: 0,
    model: (c) => 2.4 / c,
    noise: 1,
    derived: [{ head: '1/t / 10⁻³ s⁻¹', dp: 1, f: inv }],
    plotX: 'x',
    plotY: 0,
    xLabel: '[I⁻] / mol dm⁻³',
    yLabel: '1/t / 10⁻³ s⁻¹',
    fit: 'origin',
    result: (g) => ({
      tag: 'ORDER · +15 XP',
      line: `A straight line through the origin, gradient ${sig(g.m / 1000, 3)} dm³ mol⁻¹ s⁻¹`,
      note: 'Rate is proportional to [I⁻], so the reaction is first order with respect to iodide.',
    }),
  },
  /* ---------------- A Level Physics */
  {
    id: 'a-young',
    intro: 'A steel wire 2.00 m long hangs beside a reference wire. Add 10 N at a time and read the extension **e** on the vernier. Plot **load F** against **e**; the diameter, 0.50 mm, is the mean of micrometer readings.',
    rig: 'bench',
    apparatus: ['vernier', 'micrometer', 'slottedMasses'],
    xCard: 'LOAD',
    xUnit: 'N',
    instrument: 'VERNIER',
    readUnit: 'mm',
    next: 'Add 10 N',
    back: 'Take 10 N off',
    xs: [0, 10, 20, 30, 40, 50, 60],
    xHead: 'F / N',
    xDp: 0,
    readHead: 'e / mm',
    readDp: 2,
    model: (f) => f * 0.0509,
    noise: 0.01,
    derived: [],
    plotX: 'r',
    plotY: 'x',
    xLabel: 'extension e / mm',
    yLabel: 'load F / N',
    fit: 'origin',
    result: (g) => {
      const A = Math.PI * (0.5e-3 / 2) ** 2;
      const k = g.m * 1000;
      return {
        tag: 'YOUNG MODULUS · +15 XP',
        line: `E = gradient × L ÷ A = ${sig(k, 3)} N m⁻¹ × 2.00 m ÷ 1.96 × 10⁻⁷ m² = ${sci((k * 2.0) / A, 2)} Pa`,
        note: 'A = πd²/4 with d = 0.50 mm. The reference wire cancels any sag of the support or change in temperature.',
      };
    },
  },
  {
    id: 'a-resistivity',
    intro: 'Clip the crocodile clip at length **l** along a constantan wire of diameter 0.28 mm. Read the current and voltage and work out **R = V ÷ I** each time. Plot **R** against **l**.',
    rig: 'bench',
    apparatus: ['cells', 'ammeter', 'micrometer'],
    xCard: 'LENGTH l',
    xUnit: 'm',
    instrument: 'R = V ÷ I',
    readUnit: 'Ω',
    next: 'Move the clip',
    back: 'Back one',
    xs: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
    xHead: 'l / m',
    xDp: 3,
    readHead: 'R / Ω',
    readDp: 2,
    model: (l) => 7.96 * l + 0.1,
    noise: 0.04,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'length l / m',
    yLabel: 'resistance R / Ω',
    fit: 'line',
    result: (g) => {
      const A = Math.PI * (0.28e-3 / 2) ** 2;
      return {
        tag: 'RESISTIVITY · +15 XP',
        line: `ρ = gradient × A = ${fmt(g.m, 2)} Ω m⁻¹ × 6.16 × 10⁻⁸ m² = ${sci(g.m * A, 2)} Ω m`,
        note: `The intercept, ${fmt(g.c, 2)} Ω, is the resistance of the clips and leads; the gradient leaves it out.`,
      };
    },
  },
  {
    id: 'a-internal',
    intro: 'Connect a cell to a rheostat and an ammeter, with a voltmeter across the cell. Change the current **I** with the rheostat and read the terminal p.d. **V**. Plot **V** against **I**.',
    rig: 'bench',
    apparatus: ['cells', 'ammeter', 'resistor'],
    xCard: 'AMMETER',
    xUnit: 'A',
    instrument: 'VOLTMETER',
    readUnit: 'V',
    next: 'Turn the rheostat',
    back: 'Back one',
    xs: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
    xHead: 'I / A',
    xDp: 2,
    readHead: 'V / V',
    readDp: 2,
    model: (i) => 1.5 - 0.8 * i,
    noise: 0.01,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'current I / A',
    yLabel: 'terminal p.d. V / V',
    fit: 'line',
    result: (g) => ({
      tag: 'INTERNAL RESISTANCE · +15 XP',
      line: `e.m.f. = intercept = ${fmt(g.c, 2)} V; internal resistance r = −gradient = ${fmt(-g.m, 2)} Ω`,
      note: 'V = E − Ir: the more current flows, the more volts are lost inside the cell.',
    }),
  },
  {
    id: 'a-mass-spring',
    intro: 'Hang a mass **m** on the spring, pull it down a little and let go. Time 20 oscillations, work out the period **T**, and plot **T²** against **m**.',
    rig: 'bench',
    apparatus: ['spring', 'slottedMasses', 'stopwatch'],
    xCard: 'MASS',
    xUnit: 'kg',
    instrument: '20 OSCILLATIONS',
    readUnit: 's',
    next: 'Add 100 g',
    back: 'Take one off',
    xs: [0.1, 0.2, 0.3, 0.4, 0.5],
    xHead: 'm / kg',
    xDp: 3,
    readHead: '20T / s',
    readDp: 1,
    model: (m) => 20 * 2 * Math.PI * Math.sqrt(m / 20),
    noise: 0.1,
    derived: [
      { head: 'T / s', card: 'PERIOD', dp: 3, f: (_, r) => r / 20 },
      { head: 'T² / s²', dp: 3, f: (_, r) => (r / 20) ** 2 },
    ],
    plotX: 'x',
    plotY: 1,
    xLabel: 'mass m / kg',
    yLabel: 'T² / s²',
    fit: 'origin',
    result: (g) => ({
      tag: 'SPRING CONSTANT · +15 XP',
      line: `k = 4π² ÷ gradient = 39.5 ÷ ${fmt(g.m, 3)} = ${sig((4 * Math.PI ** 2) / g.m, 3)} N m⁻¹`,
      note: 'Timing 20 oscillations and dividing by 20 makes your reaction-time error 20 times smaller.',
    }),
  },
  {
    id: 'a-resonance',
    intro: 'Hold a sounding tuning fork over a tube in water and raise the tube until the sound is loudest. Read the length **l** of air above the water. Repeat for six forks and plot **l** against **1/f**.',
    rig: 'bench',
    apparatus: ['measuringCylinder', 'metreRule'],
    xCard: 'FORK',
    xUnit: 'Hz',
    instrument: 'LENGTH l',
    readUnit: 'cm',
    next: 'Next fork',
    back: 'Back one',
    xs: [256, 288, 320, 384, 480, 512],
    xHead: 'f / Hz',
    xDp: 0,
    readHead: 'l / cm',
    readDp: 1,
    model: (f) => 34000 / (4 * f) - 1.2,
    noise: 0.2,
    derived: [{ head: '1/f / 10⁻³ s', dp: 3, f: (f) => 1000 / f }],
    plotX: 0,
    plotY: 'r',
    xLabel: '1/f / 10⁻³ s',
    yLabel: 'length l / cm',
    fit: 'line',
    result: (g) => ({
      tag: 'SPEED OF SOUND · +15 XP',
      line: `v = 4 × gradient = 4 × ${sig(g.m * 10, 3)} m s⁻¹ = ${sig(g.m * 40, 3)} m s⁻¹`,
      note: `l = v/4f − e. The intercept, ${fmt(g.c, 1)} cm, gives the end correction e = ${fmt(-g.c, 1)} cm: the air vibrates a little past the open end.`,
    }),
  },
  {
    id: 'a-grating',
    intro: 'Shine sodium light through a grating of 300 lines per mm. Measure the angle **θ** of each bright order **n** either side of the centre and take the mean. Plot **sin θ** against **n**.',
    rig: 'bench',
    apparatus: [],
    xCard: 'ORDER n',
    xUnit: '',
    instrument: 'ANGLE θ',
    readUnit: '°',
    next: 'Next order',
    back: 'Back one',
    xs: [1, 2, 3, 4],
    xHead: 'n',
    xDp: 0,
    readHead: 'θ / °',
    readDp: 1,
    model: (n) => deg(Math.asin((n * 589e-9) / (1e-3 / 300))),
    noise: 0.1,
    derived: [{ head: 'sin θ', dp: 4, f: (_, t) => Math.sin(rad(t)) }],
    plotX: 'x',
    plotY: 0,
    xLabel: 'order n',
    yLabel: 'sin θ',
    fit: 'origin',
    result: (g) => ({
      tag: 'WAVELENGTH · +15 XP',
      line: `λ = gradient × d = ${fmt(g.m, 4)} × 3.33 × 10⁻⁶ m = ${sig(g.m * (1e-3 / 300) * 1e9, 3)} nm`,
      note: 'd sin θ = nλ for every order, so sin θ rises in equal steps of λ/d.',
    }),
  },
  {
    id: 'a-capacitor',
    intro: 'Charge the capacitor to 6.0 V, then let it discharge through a 100 kΩ resistor. Read the voltmeter every 10 s and plot **ln V** against **t**.',
    rig: 'bench',
    apparatus: ['cells', 'resistor', 'stopwatch'],
    xCard: 'TIME',
    xUnit: 's',
    instrument: 'VOLTMETER',
    readUnit: 'V',
    next: 'Wait 10 s',
    back: 'Back one',
    xs: [0, 10, 20, 30, 40, 50, 60],
    xHead: 't / s',
    xDp: 0,
    readHead: 'V / V',
    readDp: 2,
    model: (t) => 6.0 * Math.exp(-t / 47),
    noise: 0.02,
    derived: [{ head: 'ln (V / V)', dp: 3, f: (_, v) => Math.log(v) }],
    plotX: 'x',
    plotY: 0,
    xLabel: 'time t / s',
    yLabel: 'ln (V / V)',
    fit: 'line',
    result: (g) => {
      const rc = -1 / g.m;
      return {
        tag: 'TIME CONSTANT · +15 XP',
        line: `RC = −1 ÷ gradient = −1 ÷ (${fmt(g.m, 4)}) = ${sig(rc, 3)} s`,
        note: `With R = 100 kΩ that gives C = ${sig((rc / 1e5) * 1e6, 3)} µF, close to the 470 µF on the label.`,
      };
    },
  },
  /* ---------------- A Level Biology */
  {
    id: 'a-catalase',
    intro: 'Add potato extract (catalase) to hydrogen peroxide in a buffer at each pH. Collect the oxygen in an upturned measuring cylinder for 2 minutes. Plot **volume of oxygen** against **pH**.',
    rig: 'bench',
    apparatus: ['conicalFlask', 'measuringCylinder', 'stopwatch'],
    xCard: 'BUFFER',
    xUnit: 'pH',
    instrument: 'O₂ IN 2 MIN',
    readUnit: 'cm³',
    next: 'Next buffer',
    back: 'Back one',
    xs: [4, 5, 6, 7, 8, 9],
    xHead: 'pH',
    xDp: 0,
    readHead: 'O₂ / cm³',
    readDp: 1,
    model: () => 0,
    fixed: [3.5, 9.0, 15.0, 18.5, 15.5, 8.5],
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'pH',
    yLabel: 'oxygen in 2 min / cm³',
    fit: 'curve',
    result: (g) => ({
      tag: 'OPTIMUM pH · +15 XP',
      line: g.best ? `Most oxygen at pH ${fmt(g.best.x, 0)}: the optimum pH of catalase` : 'Plot the points.',
      note: 'Away from the optimum the active site changes shape, so fewer enzyme–substrate complexes form.',
    }),
  },
  {
    id: 'a-photosynthesis',
    intro: 'Put Elodea in sodium hydrogencarbonate solution and set a lamp at distance **d**. Leave it 2 minutes to settle, then count the bubbles in one minute. Plot the **rate** against **light intensity (1/d²)**.',
    rig: 'bench',
    apparatus: ['beaker', 'thermometer', 'stopwatch'],
    xCard: 'LAMP AT',
    xUnit: 'cm',
    instrument: 'BUBBLES',
    readUnit: 'min⁻¹',
    next: 'Move the lamp',
    back: 'Back one',
    xs: [10, 15, 20, 25, 30, 40],
    xHead: 'd / cm',
    xDp: 0,
    readHead: 'BUBBLES / min⁻¹',
    readDp: 0,
    model: () => 0,
    fixed: [61, 52, 39, 29, 22, 14],
    derived: [{ head: '1/d² / 10⁻³ cm⁻²', dp: 2, f: (d) => 1000 / (d * d) }],
    plotX: 0,
    plotY: 'r',
    xLabel: 'light intensity 1/d² / 10⁻³ cm⁻²',
    yLabel: 'bubbles per minute',
    fit: 'curve',
    result: (g) => ({
      tag: 'LIMITING FACTORS · +15 XP',
      line: g.best ? `The rate climbs steeply in dim light, then levels off near ${fmt(g.best.y, 0)} bubbles a minute` : 'Plot the points.',
      note: 'In bright light something else, carbon dioxide or temperature, becomes the limiting factor. The thermometer shows the lamp did not warm the water.',
    }),
  },
  {
    id: 'a-water-potential',
    intro: 'Seven potato cylinders, each 2.50 g, stand in sucrose solutions for an hour. Blot and reweigh each one, then plot the **percentage change in mass** against **concentration** and read where the line crosses zero.',
    rig: 'bench',
    apparatus: ['beaker', 'measuringCylinder'],
    xCard: 'SUCROSE',
    xUnit: 'mol dm⁻³',
    instrument: 'BALANCE',
    readUnit: 'g',
    next: 'Next solution',
    back: 'Back one',
    xs: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
    xHead: 'c / mol dm⁻³',
    xDp: 1,
    readHead: 'MASS AFTER / g',
    readDp: 2,
    model: (c) => 2.5 * (1 + (10 - 28.6 * c) / 100),
    noise: 0.015,
    derived: [{ head: 'CHANGE / %', card: 'CHANGE', dp: 1, f: pct(2.5) }],
    plotX: 'x',
    plotY: 0,
    xLabel: 'sucrose / mol dm⁻³',
    yLabel: 'change in mass / %',
    fit: 'line',
    result: (g) => ({
      tag: 'WATER POTENTIAL · +15 XP',
      line: g.cross === null ? 'Draw the line.' : `No change in mass at ${fmt(g.cross, 2)} mol dm⁻³ sucrose`,
      note: g.cross === null ? '' : `From the sucrose table, that solution has a water potential of about ${sig(sucroseWaterPotential(g.cross), 2)} kPa, so the potato cells do too.`,
    }),
  },
  {
    id: 'a-respirometer',
    intro: 'Germinating seeds sit in a sealed tube over soda lime, joined to a capillary with a drop of coloured liquid. Read how far the drop has moved every 2 minutes and plot **distance** against **time**.',
    rig: 'bench',
    apparatus: ['testTube', 'thermometer', 'stopwatch'],
    xCard: 'TIME',
    xUnit: 'min',
    instrument: 'DROP MOVED',
    readUnit: 'mm',
    next: 'Wait 2 minutes',
    back: 'Back one',
    xs: [0, 2, 4, 6, 8, 10],
    xHead: 't / min',
    xDp: 0,
    readHead: 'd / mm',
    readDp: 0,
    model: (t) => 3.1 * t,
    noise: 0.5,
    derived: [],
    plotX: 'x',
    plotY: 'r',
    xLabel: 'time / min',
    yLabel: 'distance moved / mm',
    fit: 'origin',
    result: (g) => ({
      tag: 'RATE OF RESPIRATION · +15 XP',
      line: `O₂ taken in = πr² × gradient = 3.14 × 0.50² × ${fmt(g.m, 2)} = ${fmt(Math.PI * 0.25 * g.m, 2)} mm³ min⁻¹`,
      note: 'The soda lime absorbs the carbon dioxide given out, so the drop moves only as the seeds use oxygen.',
    }),
  },
];

export const findPlot = (id: string | undefined): PlotPractical | undefined => PLOT_PRACTICALS.find((p) => p.id === id);
