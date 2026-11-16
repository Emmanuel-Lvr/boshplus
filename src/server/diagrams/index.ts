/**
 * The diagram engine: draws labelled, phone-sized SVG diagrams from a small description ("spec"), for the kinds of diagram
 * whose shape follows from rules (graphs, geometry, circuits, flowcharts, trees, networks, database diagrams, atoms).
 *
 * Why descriptions and not free drawing: an AI (or a person) writes the spec, and this code draws it. Every spec is
 * checked first, and for science the check is real: an atom's electron shells must match its atomic number, a circuit
 * must be closed, a tree must be a tree. A spec that fails is refused, never drawn wrong. Living structures (cells, organs,
 * DNA) are NOT drawn here: they come from openly licensed Commons pictures (knowledge/), because drawing them from rules
 * would mean inventing them.
 *
 * Output is a standalone SVG string: every piece of text is escaped, there are no scripts, links or outside references,
 * so it is safe to show anywhere. Colours are fixed (BoshPlus palette) on a white card, readable in both app themes.
 */

import { compileFunction } from '@/studytools/math/expression';
import { sha256 } from '@/server/knowledge/text';

export type DiagramKind = 'function-graph' | 'geometry' | 'binary-tree' | 'flowchart' | 'network' | 'circuit' | 'bar-chart' | 'er-diagram' | 'atom';

export interface FunctionGraphSpec {
  kind: 'function-graph';
  title: string;
  x: [number, number];
  y?: [number, number];
  functions: { expr: string; label?: string }[];
  points?: { x: number; y: number; label: string }[];
}
export interface GeometrySpec {
  kind: 'geometry';
  title: string;
  points: Record<string, [number, number]>;
  segments?: [string, string][];
  /** Lengths or names written on segments, keyed "A-B". */
  segmentLabels?: Record<string, string>;
  circles?: { center: string; radius: number }[];
  angles?: { at: string; from: string; to: string; label?: string; right?: boolean }[];
}
export interface TreeNode {
  value: string;
  left?: TreeNode | null;
  right?: TreeNode | null;
}
export interface BinaryTreeSpec {
  kind: 'binary-tree';
  title: string;
  root: TreeNode;
}
export interface FlowchartSpec {
  kind: 'flowchart';
  title: string;
  nodes: { id: string; type: 'start' | 'end' | 'process' | 'decision' | 'io'; text: string }[];
  edges: { from: string; to: string; label?: string }[];
}
export interface NetworkSpec {
  kind: 'network';
  title: string;
  topology: 'star' | 'ring' | 'bus' | 'mesh' | 'tree';
  nodes: string[];
  /** The centre of a star, or the root of a tree. */
  hub?: string;
}
export interface CircuitSpec {
  kind: 'circuit';
  title: string;
  arrangement: 'series' | 'parallel';
  source: { kind: 'cell' | 'battery'; label?: string };
  components: { kind: 'resistor' | 'bulb' | 'switch' | 'ammeter' | 'voltmeter' | 'diode' | 'capacitor'; label?: string }[];
}
export interface BarChartSpec {
  kind: 'bar-chart';
  title: string;
  bars: { label: string; value: number }[];
  xLabel?: string;
  yLabel?: string;
}
export interface ErDiagramSpec {
  kind: 'er-diagram';
  title: string;
  entities: { name: string; attributes: string[]; key?: string }[];
  relations: { from: string; to: string; label?: string; cardinality: '1:1' | '1:N' | 'M:N' }[];
}
export interface AtomSpec {
  kind: 'atom';
  title: string;
  symbol: string;
  protons: number;
  neutrons: number;
  /** Electrons per shell, innermost first. Checked against the atomic number. */
  shells: number[];
}

export type DiagramSpec = FunctionGraphSpec | GeometrySpec | BinaryTreeSpec | FlowchartSpec | NetworkSpec | CircuitSpec | BarChartSpec | ErDiagramSpec | AtomSpec;

export type Validation = { ok: true; spec: DiagramSpec } | { ok: false; errors: string[] };

/* ------------------------------------------------------------------ palette and helpers */

const C = { ink: '#14142B', muted: '#5B5D7A', line: '#C9CCE0', grid: '#ECEDF5', primary: '#3D5AFE', violet: '#7C4DFF', teal: '#00A389', gold: '#E0A800', rose: '#E5484D', card: '#FFFFFF', tint: '#F3F4FF' };
const SERIES = [C.primary, C.rose, C.teal, C.violet, C.gold];
const W = 360;

/** Escapes text for SVG: nothing a description holds can become markup. */
export const esc = (s: string): string => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const n = (v: number) => (Math.round(v * 10) / 10).toString();
const text = (x: number, y: number, s: string, o: { size?: number; weight?: number; color?: string; anchor?: 'start' | 'middle' | 'end' } = {}) =>
  `<text x="${n(x)}" y="${n(y)}" font-family="Nunito, Helvetica, Arial, sans-serif" font-size="${o.size ?? 12}" font-weight="${o.weight ?? 700}" fill="${o.color ?? C.ink}" text-anchor="${o.anchor ?? 'middle'}">${esc(s)}</text>`;
const short = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

function frame(title: string, height: number, body: string): string {
  const h = Math.ceil(height + 44);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(title)}"><rect width="${W}" height="${h}" rx="16" fill="${C.card}"/>${text(W / 2, 26, short(title, 44), { size: 15, weight: 800 })}<g transform="translate(0,40)">${body}</g></svg>`;
}

/** Wraps a label into lines of at most `max` characters. */
function wrap(s: string, max: number, lines = 3): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of s.split(/\s+/)) {
    if ((cur + ' ' + word).trim().length > max && cur) {
      out.push(cur);
      cur = word;
    } else cur = (cur + ' ' + word).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) return [...out.slice(0, lines - 1), short(out.slice(lines - 1).join(' '), max)];
  return out;
}

/* ------------------------------------------------------------------ validation */

const isStr = (v: unknown, max = 80): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const range = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) && v[0] < v[1] && v[1] - v[0] <= 1e6;

/** The ground-state shells of the first 20 elements (2, 8, 8, then 2 in the fourth shell), which O and A Level use. */
export function expectedShells(protons: number): number[] | null {
  if (!Number.isInteger(protons) || protons < 1 || protons > 20) return null;
  const caps = [2, 8, 8, 2];
  const out: number[] = [];
  let left = protons;
  for (const cap of caps) {
    if (left <= 0) break;
    out.push(Math.min(cap, left));
    left -= cap;
  }
  return out;
}

const SYMBOLS = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca'];

/** Checks a spec completely. Never throws. */
export function validateDiagram(input: unknown): Validation {
  const errors: string[] = [];
  const s = input as Record<string, unknown>;
  if (!s || typeof s !== 'object') return { ok: false, errors: ['not a diagram description'] };
  if (!isStr(s.title, 120)) errors.push('title is required (at most 120 characters)');
  switch (s.kind) {
    case 'function-graph': {
      if (!range(s.x)) errors.push('x must be [min, max]');
      if (s.y !== undefined && !range(s.y)) errors.push('y must be [min, max]');
      const fns = s.functions as FunctionGraphSpec['functions'];
      if (!Array.isArray(fns) || fns.length < 1 || fns.length > 4) errors.push('1 to 4 functions');
      else for (const f of fns) if (!isStr(f?.expr, 120) || !compileFunction(f.expr).ok) errors.push(`cannot read the function "${String(f?.expr).slice(0, 40)}"`);
      const pts = (s.points ?? []) as FunctionGraphSpec['points'];
      if (!Array.isArray(pts) || pts.length > 8 || pts.some((p) => !isNum(p?.x) || !isNum(p?.y) || !isStr(p?.label, 20))) errors.push('points must be up to 8 {x, y, label}');
      // A labelled point said to be on a curve must really be on it (no invented coordinates).
      if (Array.isArray(fns) && fns.length === 1 && Array.isArray(pts) && compileFunction(fns[0]?.expr ?? '').ok) {
        const f = (compileFunction(fns[0].expr) as { ok: true; f: (x: number) => number }).f;
        for (const p of pts ?? []) {
          const y = f(p.x);
          if (Number.isFinite(y) && Math.abs(y - p.y) > Math.max(0.05, Math.abs(y) * 0.02)) errors.push(`point ${p.label} (${p.x}, ${p.y}) is not on y = ${fns[0].expr} (y = ${Math.round(y * 100) / 100} there)`);
        }
      }
      break;
    }
    case 'geometry': {
      const pts = s.points as Record<string, unknown>;
      const names = pts && typeof pts === 'object' ? Object.keys(pts) : [];
      if (names.length < 2 || names.length > 12) errors.push('2 to 12 points');
      for (const k of names) {
        const p = pts[k];
        if (!/^[A-Z][0-9']?$/.test(k) || !Array.isArray(p) || p.length !== 2 || !isNum(p[0]) || !isNum(p[1])) errors.push(`point ${k} must be named like A or B1 and have [x, y]`);
      }
      const known = new Set(names);
      for (const seg of (s.segments ?? []) as unknown[]) if (!Array.isArray(seg) || !known.has(seg[0]) || !known.has(seg[1])) errors.push('segments must join named points');
      for (const c of (s.circles ?? []) as GeometrySpec['circles'] & unknown[]) if (!known.has(c?.center) || !isNum(c?.radius) || c.radius <= 0) errors.push('circles need a named centre and a positive radius');
      for (const a of (s.angles ?? []) as GeometrySpec['angles'] & unknown[]) {
        if (!known.has(a?.at) || !known.has(a?.from) || !known.has(a?.to)) errors.push('angles must use named points');
        else if (a.right) {
          // A right-angle mark must sit on a real right angle.
          const P = pts as Record<string, [number, number]>;
          const u = [P[a.from][0] - P[a.at][0], P[a.from][1] - P[a.at][1]];
          const v = [P[a.to][0] - P[a.at][0], P[a.to][1] - P[a.at][1]];
          const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1);
          if (Math.abs(cos) > 0.01) errors.push(`angle ${a.from}${a.at}${a.to} is marked as a right angle but is not 90°`);
        }
      }
      break;
    }
    case 'binary-tree': {
      let count = 0;
      const walk = (node: unknown, depth: number): void => {
        if (node == null) return;
        const t = node as TreeNode;
        count++;
        if (!isStr(t.value, 12)) errors.push('every node needs a short value');
        if (depth > 6) errors.push('at most 6 levels');
        if (count > 40) return;
        walk(t.left, depth + 1);
        walk(t.right, depth + 1);
      };
      walk(s.root, 1);
      if (count === 0) errors.push('the tree needs a root');
      if (count > 31) errors.push('at most 31 nodes');
      break;
    }
    case 'flowchart': {
      const nodes = s.nodes as FlowchartSpec['nodes'];
      const edges = s.edges as FlowchartSpec['edges'];
      if (!Array.isArray(nodes) || nodes.length < 2 || nodes.length > 14) {
        errors.push('2 to 14 boxes');
        break;
      }
      const ids = new Set<string>();
      for (const node of nodes) {
        if (!isStr(node?.id, 20) || ids.has(node.id)) errors.push('every box needs a unique id');
        ids.add(node?.id);
        if (!['start', 'end', 'process', 'decision', 'io'].includes(node?.type)) errors.push(`box ${node?.id}: unknown type`);
        if (!isStr(node?.text, 60)) errors.push(`box ${node?.id}: text is required (60 characters at most)`);
      }
      if (nodes.filter((x) => x.type === 'start').length !== 1) errors.push('exactly one start box');
      if (!nodes.some((x) => x.type === 'end')) errors.push('at least one end box');
      if (!Array.isArray(edges) || edges.length === 0 || edges.length > 24) errors.push('1 to 24 arrows');
      else for (const e of edges) if (!ids.has(e?.from) || !ids.has(e?.to)) errors.push('arrows must join existing boxes');
      for (const d of nodes.filter((x) => x.type === 'decision')) if ((edges ?? []).filter((e) => e.from === d.id).length !== 2) errors.push(`decision ${d.id} needs exactly two arrows out (yes and no)`);
      break;
    }
    case 'network': {
      const nodes = s.nodes as string[];
      if (!['star', 'ring', 'bus', 'mesh', 'tree'].includes(s.topology as string)) errors.push('unknown topology');
      if (!Array.isArray(nodes) || nodes.length < 3 || nodes.length > 10 || nodes.some((x) => !isStr(x, 14)) || new Set(nodes).size !== nodes.length) errors.push('3 to 10 differently named devices');
      if ((s.topology === 'star' || s.topology === 'tree') && s.hub !== undefined && !nodes?.includes(s.hub as string)) errors.push('the hub must be one of the devices');
      break;
    }
    case 'circuit': {
      const src = s.source as CircuitSpec['source'];
      const parts = s.components as CircuitSpec['components'];
      if (!['series', 'parallel'].includes(s.arrangement as string)) errors.push('arrangement must be series or parallel');
      if (!src || !['cell', 'battery'].includes(src.kind)) errors.push('a cell or battery is required: a circuit with no source is not a circuit');
      if (!Array.isArray(parts) || parts.length < 1 || parts.length > 6) errors.push('1 to 6 components');
      else for (const p of parts) if (!['resistor', 'bulb', 'switch', 'ammeter', 'voltmeter', 'diode', 'capacitor'].includes(p?.kind)) errors.push(`unknown component ${String(p?.kind)}`);
      // A voltmeter in series, or an ammeter on its own parallel branch, would be drawn wrong: refuse it.
      if (s.arrangement === 'series' && parts?.some((p) => p.kind === 'voltmeter')) errors.push('a voltmeter is connected in parallel, never in series');
      if (s.arrangement === 'parallel' && parts?.some((p) => p.kind === 'ammeter') && parts.length < 2) errors.push('an ammeter cannot be a branch on its own');
      break;
    }
    case 'bar-chart': {
      const bars = s.bars as BarChartSpec['bars'];
      if (!Array.isArray(bars) || bars.length < 1 || bars.length > 12 || bars.some((b) => !isStr(b?.label, 16) || !isNum(b?.value) || b.value < 0)) errors.push('1 to 12 bars with a label and a value of 0 or more');
      break;
    }
    case 'er-diagram': {
      const ents = s.entities as ErDiagramSpec['entities'];
      const rels = s.relations as ErDiagramSpec['relations'];
      if (!Array.isArray(ents) || ents.length < 1 || ents.length > 6) {
        errors.push('1 to 6 entities');
        break;
      }
      const names = new Set(ents.map((e) => e?.name));
      for (const e of ents) {
        if (!isStr(e?.name, 20) || !Array.isArray(e.attributes) || e.attributes.length < 1 || e.attributes.length > 8 || e.attributes.some((a) => !isStr(a, 24))) errors.push(`entity ${String(e?.name)}: a name and 1 to 8 attributes`);
        if (e?.key !== undefined && !e.attributes?.includes(e.key)) errors.push(`entity ${e.name}: its key must be one of its attributes`);
      }
      for (const r of rels ?? []) if (!names.has(r?.from) || !names.has(r?.to) || !['1:1', '1:N', 'M:N'].includes(r?.cardinality)) errors.push('relations must join entities and give 1:1, 1:N or M:N');
      break;
    }
    case 'atom': {
      const z = s.protons as number;
      const shells = s.shells as number[];
      if (!Number.isInteger(z) || z < 1 || z > 20) errors.push('atoms from hydrogen (1) to calcium (20) only');
      else {
        if (s.symbol !== SYMBOLS[z - 1]) errors.push(`the element with ${z} protons is ${SYMBOLS[z - 1]}, not ${String(s.symbol)}`);
        const expected = expectedShells(z)!;
        if (!Array.isArray(shells) || shells.join(',') !== expected.join(',')) errors.push(`the electron arrangement of ${SYMBOLS[z - 1]} is ${expected.join(',')}`);
      }
      if (!Number.isInteger(s.neutrons) || (s.neutrons as number) < 0 || (s.neutrons as number) > 30) errors.push('neutrons must be a whole number from 0 to 30');
      break;
    }
    default:
      errors.push(`unknown diagram kind "${String(s.kind)}"`);
  }
  return errors.length ? { ok: false, errors: [...new Set(errors)].slice(0, 10) } : { ok: true, spec: s as unknown as DiagramSpec };
}

/* ------------------------------------------------------------------ drawing */

function drawGraph(s: FunctionGraphSpec): string {
  const [x0, x1] = s.x;
  const fns = s.functions.map((f) => (compileFunction(f.expr) as { ok: true; f: (x: number) => number }).f);
  const steps = 240;
  const samples = fns.map((f) => Array.from({ length: steps + 1 }, (_, i) => x0 + ((x1 - x0) * i) / steps).map((x) => [x, f(x)] as [number, number]));
  let [y0, y1] = s.y ?? [Infinity, -Infinity];
  if (!s.y) {
    for (const ser of samples) for (const [, y] of ser) if (Number.isFinite(y)) [y0, y1] = [Math.min(y0, y), Math.max(y1, y)];
    if (!Number.isFinite(y0)) [y0, y1] = [-1, 1];
    if (y0 === y1) [y0, y1] = [y0 - 1, y1 + 1];
    const pad = (y1 - y0) * 0.08;
    [y0, y1] = [y0 - pad, y1 + pad];
  }
  const L = 34;
  const R = W - 14;
  const T = 6;
  const B = 250;
  const px = (x: number) => L + ((x - x0) / (x1 - x0)) * (R - L);
  const py = (y: number) => B - ((y - y0) / (y1 - y0)) * (B - T);
  const parts: string[] = [`<rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="${C.tint}"/>`];
  const tick = (a: number, b: number) => {
    const raw = (b - a) / 6;
    const mag = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map((m) => m * mag).find((t) => t >= raw) ?? raw;
  };
  const tx = tick(x0, x1);
  for (let v = Math.ceil(x0 / tx) * tx; v <= x1 + 1e-9; v += tx) parts.push(`<line x1="${n(px(v))}" y1="${T}" x2="${n(px(v))}" y2="${B}" stroke="${C.grid}"/>`, text(px(v), B + 14, n(v), { size: 10, weight: 600, color: C.muted }));
  const ty = tick(y0, y1);
  for (let v = Math.ceil(y0 / ty) * ty; v <= y1 + 1e-9; v += ty) parts.push(`<line x1="${L}" y1="${n(py(v))}" x2="${R}" y2="${n(py(v))}" stroke="${C.grid}"/>`, text(L - 4, py(v) + 3, n(v), { size: 10, weight: 600, color: C.muted, anchor: 'end' }));
  if (x0 < 0 && x1 > 0) parts.push(`<line x1="${n(px(0))}" y1="${T}" x2="${n(px(0))}" y2="${B}" stroke="${C.ink}" stroke-width="1.2"/>`);
  if (y0 < 0 && y1 > 0) parts.push(`<line x1="${L}" y1="${n(py(0))}" x2="${R}" y2="${n(py(0))}" stroke="${C.ink}" stroke-width="1.2"/>`);
  samples.forEach((ser, i) => {
    let d = '';
    let pen = false;
    for (const [x, y] of ser) {
      if (!Number.isFinite(y) || y < y0 - (y1 - y0) || y > y1 + (y1 - y0)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${n(px(x))},${n(Math.min(Math.max(py(y), T - 40), B + 40))}`;
      pen = true;
    }
    parts.push(`<path d="${d}" fill="none" stroke="${SERIES[i]}" stroke-width="2.5" clip-path="url(#plot)"/>`);
  });
  for (const p of s.points ?? []) parts.push(`<circle cx="${n(px(p.x))}" cy="${n(py(p.y))}" r="4" fill="${C.ink}"/>`, text(px(p.x) + 6, py(p.y) - 6, p.label, { size: 11, anchor: 'start' }));
  const legend = s.functions.map((f, i) => `<rect x="${L + i * 80}" y="${B + 26}" width="12" height="4" rx="2" fill="${SERIES[i]}"/>${text(L + i * 80 + 16, B + 31, short(f.label ?? `y = ${f.expr}`, 12), { size: 10, anchor: 'start' })}`).join('');
  return frame(s.title, B + 40, `<defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath></defs>${parts.join('')}${legend}`);
}

function drawGeometry(s: GeometrySpec): string {
  const pts = Object.entries(s.points);
  const xs = pts.map(([, p]) => p[0]).concat((s.circles ?? []).flatMap((c) => [s.points[c.center][0] - c.radius, s.points[c.center][0] + c.radius]));
  const ys = pts.map(([, p]) => p[1]).concat((s.circles ?? []).flatMap((c) => [s.points[c.center][1] - c.radius, s.points[c.center][1] + c.radius]));
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = 280;
  const k = size / Math.max(maxX - minX, maxY - minY, 1e-9);
  const ox = (W - (maxX - minX) * k) / 2;
  const P = (p: [number, number]) => [ox + (p[0] - minX) * k, 20 + (maxY - p[1]) * k] as const;
  const parts: string[] = [];
  for (const c of s.circles ?? []) {
    const [cx, cy] = P(s.points[c.center]);
    parts.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(c.radius * k)}" fill="none" stroke="${C.violet}" stroke-width="2"/>`);
  }
  for (const [a, b] of s.segments ?? []) {
    const [x1, y1] = P(s.points[a]);
    const [x2, y2] = P(s.points[b]);
    parts.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${C.primary}" stroke-width="2.5" stroke-linecap="round"/>`);
    const label = s.segmentLabels?.[`${a}-${b}`] ?? s.segmentLabels?.[`${b}-${a}`];
    if (label) {
      const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      parts.push(text(mx + ((y2 - y1) / len) * 12, my - ((x2 - x1) / len) * 12 + 4, label, { size: 11, color: C.muted }));
    }
  }
  for (const a of s.angles ?? []) {
    const [cx, cy] = P(s.points[a.at]);
    const [fx, fy] = P(s.points[a.from]);
    const [tx, ty] = P(s.points[a.to]);
    const a1 = Math.atan2(fy - cy, fx - cx);
    const a2 = Math.atan2(ty - cy, tx - cx);
    if (a.right) {
      const r = 12;
      const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
      const p2 = [cx + r * Math.cos(a2), cy + r * Math.sin(a2)];
      parts.push(`<path d="M${n(p1[0])},${n(p1[1])} L${n(p1[0] + p2[0] - cx)},${n(p1[1] + p2[1] - cy)} L${n(p2[0])},${n(p2[1])}" fill="none" stroke="${C.ink}" stroke-width="1.5"/>`);
    } else {
      let d = a2 - a1;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const r = 20;
      parts.push(`<path d="M${n(cx + r * Math.cos(a1))},${n(cy + r * Math.sin(a1))} A${r},${r} 0 0 ${d > 0 ? 1 : 0} ${n(cx + r * Math.cos(a1 + d))},${n(cy + r * Math.sin(a1 + d))}" fill="none" stroke="${C.gold}" stroke-width="2"/>`);
      if (a.label) parts.push(text(cx + 32 * Math.cos(a1 + d / 2), cy + 32 * Math.sin(a1 + d / 2) + 4, a.label, { size: 11, color: C.ink }));
    }
  }
  const cxAll = pts.reduce((m, [, p]) => m + P(p)[0], 0) / pts.length;
  const cyAll = pts.reduce((m, [, p]) => m + P(p)[1], 0) / pts.length;
  for (const [name, p] of pts) {
    const [x, y] = P(p);
    const dx = x - cxAll;
    const dy = y - cyAll;
    const len = Math.hypot(dx, dy) || 1;
    parts.push(`<circle cx="${n(x)}" cy="${n(y)}" r="3.5" fill="${C.ink}"/>`, text(x + (dx / len) * 14, y + (dy / len) * 14 + 4, name, { size: 13, weight: 800 }));
  }
  return frame(s.title, size + 40, parts.join(''));
}

function drawTree(s: BinaryTreeSpec): string {
  const order: { node: TreeNode; depth: number; i: number }[] = [];
  let i = 0;
  const inorder = (node: TreeNode | null | undefined, depth: number) => {
    if (!node) return;
    inorder(node.left, depth + 1);
    order.push({ node, depth, i: i++ });
    inorder(node.right, depth + 1);
  };
  inorder(s.root, 0);
  const depth = Math.max(...order.map((o) => o.depth));
  const pos = new Map<TreeNode, [number, number]>();
  const gap = (W - 40) / Math.max(order.length, 1);
  for (const o of order) pos.set(o.node, [20 + gap * (o.i + 0.5), 24 + o.depth * 56]);
  const r = Math.min(16, gap / 2 - 1);
  const parts: string[] = [];
  for (const { node } of order) {
    const [x, y] = pos.get(node)!;
    for (const child of [node.left, node.right]) {
      if (!child) continue;
      const [cx, cy] = pos.get(child)!;
      parts.push(`<line x1="${n(x)}" y1="${n(y)}" x2="${n(cx)}" y2="${n(cy)}" stroke="${C.line}" stroke-width="2"/>`);
    }
  }
  for (const { node } of order) {
    const [x, y] = pos.get(node)!;
    parts.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${node === s.root ? C.primary : C.tint}" stroke="${C.primary}" stroke-width="2"/>`, text(x, y + 4, short(node.value, 4), { size: r < 13 ? 9 : 12, weight: 800, color: node === s.root ? '#FFFFFF' : C.ink }));
  }
  return frame(s.title, 48 + depth * 56, parts.join(''));
}

function drawFlowchart(s: FlowchartSpec): string {
  // Layers by the longest path from the start (back-edges, i.e. loops, are ignored for layering).
  const level = new Map<string, number>();
  const start = s.nodes.find((x) => x.type === 'start')!;
  level.set(start.id, 0);
  const queue = [start.id];
  const seen = new Set<string>([start.id]);
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of s.edges.filter((x) => x.from === id)) {
      if (seen.has(e.to)) continue;
      seen.add(e.to);
      level.set(e.to, (level.get(id) ?? 0) + 1);
      queue.push(e.to);
    }
  }
  let extra = Math.max(...level.values()) + 1;
  for (const node of s.nodes) if (!level.has(node.id)) level.set(node.id, extra++);
  const rows = new Map<number, string[]>();
  for (const node of s.nodes) rows.set(level.get(node.id)!, [...(rows.get(level.get(node.id)!) ?? []), node.id]);
  const boxW = 132;
  const boxH = 40;
  const rowH = 70;
  const pos = new Map<string, [number, number]>();
  for (const [lv, ids] of rows) ids.forEach((id, k) => pos.set(id, [(W / (ids.length + 1)) * (k + 1), 10 + lv * rowH + boxH / 2]));
  const parts: string[] = ['<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#5B5D7A"/></marker></defs>'];
  for (const e of s.edges) {
    const [x1, y1] = pos.get(e.from)!;
    const [x2, y2] = pos.get(e.to)!;
    const down = y2 > y1;
    const sy = down ? y1 + boxH / 2 : y1;
    const ey = down ? y2 - boxH / 2 - 2 : y2;
    if (down) parts.push(`<path d="M${n(x1)},${n(sy)} C${n(x1)},${n(sy + 18)} ${n(x2)},${n(ey - 18)} ${n(x2)},${n(ey)}" fill="none" stroke="${C.muted}" stroke-width="1.8" marker-end="url(#arrow)"/>`);
    else {
      // A loop back up: around the right-hand side.
      const side = Math.min(W - 8, Math.max(x1, x2) + boxW / 2 + 14);
      parts.push(`<path d="M${n(x1 + boxW / 2)},${n(y1)} L${n(side)},${n(y1)} L${n(side)},${n(y2)} L${n(x2 + boxW / 2 + 2)},${n(y2)}" fill="none" stroke="${C.muted}" stroke-width="1.8" marker-end="url(#arrow)"/>`);
    }
    if (e.label) parts.push(text((x1 + x2) / 2 + (x1 === x2 ? 14 : 0), down ? (sy + ey) / 2 + 4 : y1 - 4, short(e.label, 10), { size: 10, color: C.violet }));
  }
  for (const node of s.nodes) {
    const [x, y] = pos.get(node.id)!;
    const fill = node.type === 'decision' ? '#FFF6D6' : node.type === 'start' || node.type === 'end' ? '#E3F7F2' : node.type === 'io' ? '#F1EAFF' : C.tint;
    const stroke = node.type === 'decision' ? C.gold : node.type === 'start' || node.type === 'end' ? C.teal : node.type === 'io' ? C.violet : C.primary;
    if (node.type === 'decision') parts.push(`<path d="M${n(x)},${n(y - boxH / 2 - 4)} L${n(x + boxW / 2)},${n(y)} L${n(x)},${n(y + boxH / 2 + 4)} L${n(x - boxW / 2)},${n(y)} z" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);
    else if (node.type === 'io') parts.push(`<path d="M${n(x - boxW / 2 + 10)},${n(y - boxH / 2)} L${n(x + boxW / 2)},${n(y - boxH / 2)} L${n(x + boxW / 2 - 10)},${n(y + boxH / 2)} L${n(x - boxW / 2)},${n(y + boxH / 2)} z" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);
    else parts.push(`<rect x="${n(x - boxW / 2)}" y="${n(y - boxH / 2)}" width="${boxW}" height="${boxH}" rx="${node.type === 'process' ? 6 : boxH / 2}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);
    const lines = wrap(node.text, node.type === 'decision' ? 16 : 20, 2);
    lines.forEach((ln, k) => parts.push(text(x, y + 4 + (k - (lines.length - 1) / 2) * 13, ln, { size: 11 })));
  }
  return frame(s.title, 20 + (Math.max(...level.values()) + 1) * rowH, parts.join(''));
}

function drawNetwork(s: NetworkSpec): string {
  const nodes = s.nodes;
  const cx = W / 2;
  const cy = 130;
  const pos = new Map<string, [number, number]>();
  const edges: [string, string][] = [];
  if (s.topology === 'bus') {
    nodes.forEach((d, i) => pos.set(d, [30 + ((W - 60) / Math.max(nodes.length - 1, 1)) * i, i % 2 ? 190 : 70]));
  } else if (s.topology === 'star' || s.topology === 'tree') {
    const hub = s.hub ?? nodes[0];
    const rest = nodes.filter((d) => d !== hub);
    if (s.topology === 'star') {
      pos.set(hub, [cx, cy]);
      rest.forEach((d, i) => pos.set(d, [cx + 110 * Math.cos((2 * Math.PI * i) / rest.length - Math.PI / 2), cy + 100 * Math.sin((2 * Math.PI * i) / rest.length - Math.PI / 2)]));
      for (const d of rest) edges.push([hub, d]);
    } else {
      pos.set(hub, [cx, 30]);
      const mid = rest.slice(0, Math.min(3, rest.length));
      const leaves = rest.slice(mid.length);
      mid.forEach((d, i) => {
        pos.set(d, [(W / (mid.length + 1)) * (i + 1), 120]);
        edges.push([hub, d]);
      });
      leaves.forEach((d, i) => {
        pos.set(d, [(W / (leaves.length + 1)) * (i + 1), 215]);
        edges.push([mid[i % mid.length], d]);
      });
    }
  } else {
    nodes.forEach((d, i) => pos.set(d, [cx + 115 * Math.cos((2 * Math.PI * i) / nodes.length - Math.PI / 2), cy + 100 * Math.sin((2 * Math.PI * i) / nodes.length - Math.PI / 2)]));
    if (s.topology === 'ring') nodes.forEach((d, i) => edges.push([d, nodes[(i + 1) % nodes.length]]));
    else for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) edges.push([nodes[i], nodes[j]]);
  }
  const parts: string[] = [];
  if (s.topology === 'bus') {
    parts.push(`<line x1="14" y1="130" x2="${W - 14}" y2="130" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>`, `<rect x="8" y="122" width="8" height="16" fill="${C.rose}"/><rect x="${W - 16}" y="122" width="8" height="16" fill="${C.rose}"/>`);
    for (const d of nodes) {
      const [x, y] = pos.get(d)!;
      parts.push(`<line x1="${n(x)}" y1="${n(y)}" x2="${n(x)}" y2="130" stroke="${C.muted}" stroke-width="2"/>`);
    }
  }
  for (const [a, b] of edges) {
    const [x1, y1] = pos.get(a)!;
    const [x2, y2] = pos.get(b)!;
    parts.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${C.muted}" stroke-width="2"/>`);
  }
  for (const d of nodes) {
    const [x, y] = pos.get(d)!;
    const hub = (s.topology === 'star' || s.topology === 'tree') && d === (s.hub ?? nodes[0]);
    parts.push(`<rect x="${n(x - 34)}" y="${n(y - 15)}" width="68" height="30" rx="8" fill="${hub ? C.primary : C.tint}" stroke="${C.primary}" stroke-width="2"/>`, text(x, y + 4, short(d, 10), { size: 11, color: hub ? '#FFFFFF' : C.ink }));
  }
  return frame(s.title, 250, parts.join(''));
}

/** One circuit symbol centred at (x, y), drawn along a horizontal wire unless `vertical`. */
function symbol(kind: CircuitSpec['components'][number]['kind'] | 'cell' | 'battery', x: number, y: number, vertical = false): string {
  const g = (inner: string) => `<g transform="translate(${n(x)},${n(y)})${vertical ? ' rotate(90)' : ''}">${inner}</g>`;
  const gap = `<rect x="-20" y="-3" width="40" height="6" fill="${C.card}"/>`;
  switch (kind) {
    case 'resistor':
      return g(`${gap}<rect x="-18" y="-7" width="36" height="14" fill="${C.card}" stroke="${C.ink}" stroke-width="2"/>`);
    case 'bulb':
      return g(`${gap}<circle r="11" fill="${C.card}" stroke="${C.ink}" stroke-width="2"/><path d="M-7.8,-7.8 L7.8,7.8 M-7.8,7.8 L7.8,-7.8" stroke="${C.ink}" stroke-width="2"/>`);
    case 'ammeter':
    case 'voltmeter':
      return g(`${gap}<circle r="11" fill="${C.card}" stroke="${C.ink}" stroke-width="2"/>${text(0, 4.5, kind === 'ammeter' ? 'A' : 'V', { size: 13, weight: 800 })}`);
    case 'switch':
      return g(`${gap}<circle cx="-14" r="2.5" fill="${C.ink}"/><circle cx="14" r="2.5" fill="${C.ink}"/><line x1="-14" y1="0" x2="12" y2="-11" stroke="${C.ink}" stroke-width="2"/>`);
    case 'diode':
      return g(`${gap}<line x1="-14" y1="0" x2="14" y2="0" stroke="${C.ink}" stroke-width="2"/><path d="M-8,-9 L6,0 L-8,9 z" fill="${C.ink}"/><line x1="7" y1="-9" x2="7" y2="9" stroke="${C.ink}" stroke-width="2.5"/>`);
    case 'capacitor':
      return g(`${gap}<line x1="-4" y1="-11" x2="-4" y2="11" stroke="${C.ink}" stroke-width="2.5"/><line x1="4" y1="-11" x2="4" y2="11" stroke="${C.ink}" stroke-width="2.5"/>`);
    case 'cell':
      return g(`${gap}<line x1="-4" y1="-13" x2="-4" y2="13" stroke="${C.ink}" stroke-width="2"/><line x1="4" y1="-7" x2="4" y2="7" stroke="${C.ink}" stroke-width="4"/>`);
    case 'battery':
      return g(`${gap}<line x1="-12" y1="-13" x2="-12" y2="13" stroke="${C.ink}" stroke-width="2"/><line x1="-4" y1="-7" x2="-4" y2="7" stroke="${C.ink}" stroke-width="4"/><line x1="4" y1="-13" x2="4" y2="13" stroke="${C.ink}" stroke-width="2"/><line x1="12" y1="-7" x2="12" y2="7" stroke="${C.ink}" stroke-width="4"/>`);
  }
}

function drawCircuit(s: CircuitSpec): string {
  const L = 40;
  const R = W - 40;
  const T = 30;
  const parts: string[] = [];
  const label = (x: number, y: number, t?: string) => (t ? text(x, y, short(t, 12), { size: 10, color: C.muted }) : '');
  if (s.arrangement === 'series') {
    const B = 190;
    parts.push(`<rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="none" stroke="${C.ink}" stroke-width="2"/>`);
    parts.push(symbol(s.source.kind, W / 2, B), label(W / 2, B + 26, s.source.label ?? (s.source.kind === 'cell' ? 'cell' : 'battery')));
    const top = s.components.slice(0, 3);
    const right = s.components.slice(3);
    top.forEach((c, i) => parts.push(symbol(c.kind, L + ((R - L) / (top.length + 1)) * (i + 1), T), label(L + ((R - L) / (top.length + 1)) * (i + 1), T - 16, c.label ?? c.kind)));
    right.forEach((c, i) => parts.push(symbol(c.kind, i % 2 ? L : R, T + ((B - T) / (right.length + 1)) * (i + 1), true), label((i % 2 ? L : R) + (i % 2 ? 34 : -34), T + ((B - T) / (right.length + 1)) * (i + 1) + 4, c.label ?? c.kind)));
    return frame(s.title, B + 36, parts.join(''));
  }
  // Parallel: the source on the left rail, each component on its own rung; ammeters stay in the main line.
  const branches = s.components.filter((c) => c.kind !== 'ammeter');
  const meters = s.components.filter((c) => c.kind === 'ammeter');
  const rung = 52;
  const B = T + rung * Math.max(branches.length, 1);
  parts.push(`<line x1="${L}" y1="${T}" x2="${L}" y2="${B}" stroke="${C.ink}" stroke-width="2"/>`, `<line x1="${R}" y1="${T}" x2="${R}" y2="${B}" stroke="${C.ink}" stroke-width="2"/>`);
  parts.push(`<line x1="${L}" y1="${B}" x2="${L}" y2="${B + 40}" stroke="${C.ink}" stroke-width="2"/><line x1="${L}" y1="${B + 40}" x2="${R}" y2="${B + 40}" stroke="${C.ink}" stroke-width="2"/><line x1="${R}" y1="${B + 40}" x2="${R}" y2="${B}" stroke="${C.ink}" stroke-width="2"/>`);
  parts.push(symbol(s.source.kind, W / 2 - (meters.length ? 50 : 0), B + 40), label(W / 2 - (meters.length ? 50 : 0), B + 66, s.source.label ?? s.source.kind));
  meters.forEach((m, i) => parts.push(symbol('ammeter', W / 2 + 50 + i * 40, B + 40), label(W / 2 + 50 + i * 40, B + 66, m.label ?? 'ammeter')));
  branches.forEach((c, i) => {
    const y = T + rung * i;
    parts.push(`<line x1="${L}" y1="${y}" x2="${R}" y2="${y}" stroke="${C.ink}" stroke-width="2"/>`, symbol(c.kind, W / 2, y), label(W / 2, y - 16, c.label ?? c.kind));
  });
  return frame(s.title, B + 76, parts.join(''));
}

function drawBars(s: BarChartSpec): string {
  const L = 40;
  const B = 220;
  const max = Math.max(...s.bars.map((b) => b.value), 1);
  const bw = (W - L - 16) / s.bars.length;
  const parts: string[] = [`<line x1="${L}" y1="10" x2="${L}" y2="${B}" stroke="${C.ink}" stroke-width="1.5"/>`, `<line x1="${L}" y1="${B}" x2="${W - 10}" y2="${B}" stroke="${C.ink}" stroke-width="1.5"/>`];
  for (let k = 0; k <= 4; k++) {
    const v = (max * k) / 4;
    const y = B - ((B - 14) * k) / 4;
    parts.push(`<line x1="${L}" y1="${n(y)}" x2="${W - 10}" y2="${n(y)}" stroke="${C.grid}"/>`, text(L - 4, y + 3, n(v), { size: 10, weight: 600, color: C.muted, anchor: 'end' }));
  }
  s.bars.forEach((b, i) => {
    const h = ((B - 14) * b.value) / max;
    const x = L + bw * i + bw * 0.15;
    parts.push(`<rect x="${n(x)}" y="${n(B - h)}" width="${n(bw * 0.7)}" height="${n(h)}" rx="4" fill="${SERIES[i % SERIES.length]}"/>`, text(x + bw * 0.35, B + 14, short(b.label, Math.max(3, Math.floor(bw / 6))), { size: 10, weight: 600 }));
  });
  if (s.xLabel) parts.push(text(W / 2, B + 32, s.xLabel, { size: 11, color: C.muted }));
  if (s.yLabel) parts.push(`<g transform="translate(12,${B / 2}) rotate(-90)">${text(0, 0, s.yLabel, { size: 11, color: C.muted })}</g>`);
  return frame(s.title, B + 40, parts.join(''));
}

function drawEr(s: ErDiagramSpec): string {
  const cols = s.entities.length <= 2 ? s.entities.length : 2;
  const boxW = 150;
  const pos = new Map<string, [number, number, number]>();
  let y = 6;
  for (let i = 0; i < s.entities.length; i += cols) {
    const row = s.entities.slice(i, i + cols);
    const h = Math.max(...row.map((e) => 28 + e.attributes.length * 16));
    row.forEach((e, k) => pos.set(e.name, [cols === 1 ? W / 2 - boxW / 2 : 12 + k * (W - 24 - boxW), y, 28 + e.attributes.length * 16]));
    y += h + 50;
  }
  const parts: string[] = [];
  for (const r of s.relations) {
    const [ax, ay, ah] = pos.get(r.from)!;
    const [bx, by, bh] = pos.get(r.to)!;
    const a = [ax + boxW / 2, ay + ah / 2];
    const b = [bx + boxW / 2, by + bh / 2];
    parts.push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="${C.violet}" stroke-width="2"/>`);
    const [l, rgt] = r.cardinality.split(':');
    const near = (p: number[], q: number[], t: number) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const pa = near(a, b, 0.32);
    const pb = near(a, b, 0.68);
    parts.push(`<rect x="${n(pa[0] - 9)}" y="${n(pa[1] - 9)}" width="18" height="18" rx="9" fill="${C.card}"/>`, text(pa[0], pa[1] + 4, l, { size: 11, color: C.violet }));
    parts.push(`<rect x="${n(pb[0] - 9)}" y="${n(pb[1] - 9)}" width="18" height="18" rx="9" fill="${C.card}"/>`, text(pb[0], pb[1] + 4, rgt, { size: 11, color: C.violet }));
    if (r.label) parts.push(text((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 8, short(r.label, 14), { size: 10, color: C.muted }));
  }
  for (const e of s.entities) {
    const [x, y0, h] = pos.get(e.name)!;
    parts.push(`<rect x="${n(x)}" y="${n(y0)}" width="${boxW}" height="${h}" rx="8" fill="${C.card}" stroke="${C.primary}" stroke-width="2"/>`, `<path d="M${n(x)},${n(y0 + 24)} L${n(x + boxW)},${n(y0 + 24)}" stroke="${C.primary}" stroke-width="1.5"/>`);
    parts.push(`<rect x="${n(x)}" y="${n(y0)}" width="${boxW}" height="24" rx="8" fill="${C.primary}"/>`, text(x + boxW / 2, y0 + 16, short(e.name, 18), { size: 12, weight: 800, color: '#FFFFFF' }));
    // The primary key is marked "PK", as in most textbooks' ER notation.
    e.attributes.forEach((a, k) => parts.push(text(x + 10, y0 + 40 + k * 16, `${short(a, 18)}${a === e.key ? '  PK' : ''}`, { size: 11, weight: a === e.key ? 800 : 600, anchor: 'start', color: a === e.key ? C.ink : C.muted })));
  }
  return frame(s.title, y - 40, parts.join(''));
}

function drawAtom(s: AtomSpec): string {
  const cx = W / 2;
  const cy = 130;
  const parts: string[] = [];
  s.shells.forEach((count, i) => {
    const r = 46 + i * 28;
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.line}" stroke-width="2"/>`);
    for (let k = 0; k < count; k++) {
      const a = (2 * Math.PI * k) / count - Math.PI / 2;
      parts.push(`<circle cx="${n(cx + r * Math.cos(a))}" cy="${n(cy + r * Math.sin(a))}" r="5.5" fill="${C.primary}"/>`, `<text x="${n(cx + r * Math.cos(a))}" y="${n(cy + r * Math.sin(a) + 3)}" font-family="Helvetica, Arial, sans-serif" font-size="8" font-weight="800" fill="#FFFFFF" text-anchor="middle">−</text>`);
    }
  });
  parts.push(`<circle cx="${cx}" cy="${cy}" r="30" fill="#FFE9E9" stroke="${C.rose}" stroke-width="2"/>`, text(cx, cy - 2, `${s.protons} p⁺`, { size: 11, color: C.rose }), text(cx, cy + 12, `${s.neutrons} n`, { size: 11, color: C.muted }));
  parts.push(text(cx, cy + 46 + (s.shells.length - 1) * 28 + 26, `${s.symbol}: ${s.shells.join(', ')}`, { size: 13, weight: 800 }));
  return frame(s.title, cy + 46 + (s.shells.length - 1) * 28 + 36, parts.join(''));
}

/** Draws a checked spec. */
export function renderDiagram(spec: DiagramSpec): string {
  switch (spec.kind) {
    case 'function-graph':
      return drawGraph(spec);
    case 'geometry':
      return drawGeometry(spec);
    case 'binary-tree':
      return drawTree(spec);
    case 'flowchart':
      return drawFlowchart(spec);
    case 'network':
      return drawNetwork(spec);
    case 'circuit':
      return drawCircuit(spec);
    case 'bar-chart':
      return drawBars(spec);
    case 'er-diagram':
      return drawEr(spec);
    case 'atom':
      return drawAtom(spec);
  }
}

/** A stable hash of a spec (keys sorted), so the same diagram is stored and drawn once. */
export function specHash(spec: unknown): string {
  const stable = (v: unknown): unknown => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, stable((v as Record<string, unknown>)[k])])) : v);
  return sha256(JSON.stringify(stable(spec)));
}

export type DrawResult = { ok: true; svg: string; hash: string; spec: DiagramSpec } | { ok: false; errors: string[] };

/** Checks and draws in one step. */
export function draw(input: unknown): DrawResult {
  const checked = validateDiagram(input);
  if (!checked.ok) return checked;
  return { ok: true, svg: renderDiagram(checked.spec), hash: specHash(checked.spec), spec: checked.spec };
}

/** What the lesson engine and Ollie are told about the kinds they may ask for. */
export const DIAGRAM_GUIDE = `Diagram kinds you may describe (JSON). Use them only for rule-based diagrams; never for cells, organs, DNA or other living structures.
- {"kind":"function-graph","title":"...","x":[-5,5],"functions":[{"expr":"x^2-2*x","label":"y = x² − 2x"}],"points":[{"x":1,"y":-1,"label":"min (1, −1)"}]}  points must lie on the curve
- {"kind":"geometry","title":"...","points":{"A":[0,0],"B":[4,0],"C":[0,3]},"segments":[["A","B"],["B","C"],["C","A"]],"segmentLabels":{"A-B":"4 cm"},"angles":[{"at":"A","from":"B","to":"C","right":true}]}
- {"kind":"circuit","title":"...","arrangement":"series"|"parallel","source":{"kind":"cell"|"battery","label":"6 V"},"components":[{"kind":"resistor"|"bulb"|"switch"|"ammeter"|"voltmeter"|"diode"|"capacitor","label":"R1 = 4 Ω"}]}  voltmeters only in parallel
- {"kind":"flowchart","title":"...","nodes":[{"id":"s","type":"start"|"end"|"process"|"decision"|"io","text":"..."}],"edges":[{"from":"s","to":"a","label":"Yes"}]}  one start, decisions have two arrows
- {"kind":"binary-tree","title":"...","root":{"value":"8","left":{"value":"3"},"right":{"value":"10"}}}
- {"kind":"network","title":"...","topology":"star"|"ring"|"bus"|"mesh"|"tree","nodes":["Switch","PC1","PC2"],"hub":"Switch"}
- {"kind":"er-diagram","title":"...","entities":[{"name":"Student","attributes":["StudentID","Name"],"key":"StudentID"}],"relations":[{"from":"Student","to":"Course","cardinality":"M:N","label":"enrols"}]}
- {"kind":"bar-chart","title":"...","bars":[{"label":"Mon","value":3}],"xLabel":"...","yLabel":"..."}
- {"kind":"atom","title":"...","symbol":"Na","protons":11,"neutrons":12,"shells":[2,8,1]}  elements 1 to 20, shells must be the real arrangement`;
