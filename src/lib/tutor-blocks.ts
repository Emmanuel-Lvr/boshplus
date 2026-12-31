/**
 * Professor Ollie's lesson blocks: the one safe way the AI can ask the app to draw something richer than text.
 *
 * The model never sends code, HTML or pictures. Inside its normal Markdown answer it writes small tagged pieces:
 *
 *   <plan>
 *   text | The idea
 *   diagram | How it works
 *   quiz | Check yourself
 *   </plan>
 *   ...Markdown...
 *   <block type="quiz">{"question": "...", "options": ["...", "..."], "answer": 1, "why": "..."}</block>
 *
 * `parseLesson` (used by the server as the answer streams) turns that into plain text with a placeholder line where each
 * block sits (`[[ollie:b1]]`), plus the list of blocks. Every block is checked against the rules below on the server AND
 * again in the app (`checkBlock`), because chats also come back from the cloud backup. A block that is unknown, malformed
 * or too big is dropped; its text fallback (`blockAsText`) is what copy, Listen, revision cards and the chat history see.
 *
 * Pure TypeScript with no app imports: the server route and the app share it.
 */

/* ------------------------------------------------------------------------------------------------ registries */

/** Labelled diagrams the app draws itself, and the numbered parts each one has (Ollie may add a note to any part). */
export const DIAGRAMS = {
  induction: ['magnet', 'coil', 'current', 'meter'],
  transformer: ['primary', 'core', 'secondary', 'output'],
  circuit: ['cell', 'switch', 'resistor', 'ammeter', 'voltmeter'],
  wave: ['wavelength', 'amplitude', 'crest', 'trough'],
  atom: ['nucleus', 'proton', 'neutron', 'electron', 'shell'],
  'animal-cell': ['membrane', 'nucleus', 'cytoplasm', 'mitochondrion', 'ribosome'],
  titration: ['burette', 'tap', 'flask', 'indicator', 'tile'],
} as const;
export type DiagramName = keyof typeof DIAGRAMS;

/** Graphs of a function the student can change with sliders. */
export const GRAPHS = ['quadratic', 'linear', 'sine', 'exponential'] as const;
export type GraphFn = (typeof GRAPHS)[number];

/** Small simulations with sliders, worked out on the phone. */
export const SIMULATIONS = {
  transformer: ['np', 'ns', 'vp'],
  'ohms-law': ['v', 'r'],
  pendulum: ['length'],
} as const;
export type SimulationName = keyof typeof SIMULATIONS;

/** 3D models the student can turn with a finger, drawn by the app. */
export const MODELS_3D = ['transformer', 'magnet-coil'] as const;
export type Model3D = (typeof MODELS_3D)[number];

export const CODE_LANGS = ['python', 'javascript'] as const;
export const CALLOUTS = ['real-life', 'tip', 'mistake'] as const;

/* ------------------------------------------------------------------------------------------------ block types */

export type TutorBlock =
  | {
      id: string;
      kind: 'equation';
      latex: string;
      label?: string;
      symbols?: { symbol: string; meaning: string }[];
    }
  | {
      id: string;
      kind: 'steps';
      title?: string;
      steps: { title?: string; body: string }[];
    }
  | {
      id: string;
      kind: 'quiz';
      question: string;
      options: string[];
      answer: number;
      why: string;
    }
  | { id: string; kind: 'cards'; cards: { front: string; back: string }[] }
  | { id: string; kind: 'table'; columns: string[]; rows: string[][] }
  | {
      id: string;
      kind: 'code';
      lang: (typeof CODE_LANGS)[number];
      source: string;
    }
  | {
      id: string;
      kind: 'diagram';
      name: DiagramName;
      title?: string;
      notes?: Record<string, string>;
    }
  | {
      id: string;
      kind: 'graph';
      fn: GraphFn;
      a: number;
      b: number;
      c: number;
      title?: string;
      sliders: boolean;
    }
  | {
      id: string;
      kind: 'chart';
      type: 'bar' | 'line';
      title?: string;
      labels: string[];
      values: number[];
      unit?: string;
    }
  | {
      id: string;
      kind: 'sim';
      model: SimulationName;
      start: Record<string, number>;
    }
  | { id: string; kind: 'model3d'; model: Model3D; title?: string }
  | {
      id: string;
      kind: 'callout';
      tone: (typeof CALLOUTS)[number];
      title?: string;
      text: string;
    }
  /** Key words of the lesson: chips the student taps to read what each one means. */
  | { id: string; kind: 'terms'; terms: { term: string; meaning: string }[] }
  /** What to remember at the end of a lesson; each point can be saved as a revision card (its question on the front). */
  | { id: string; kind: 'recap'; title?: string; points: { point: string; question: string }[] };

export type BlockKind = TutorBlock['kind'];
export const BLOCK_KINDS: BlockKind[] = ['equation', 'steps', 'quiz', 'cards', 'table', 'code', 'diagram', 'graph', 'chart', 'sim', 'model3d', 'callout', 'terms', 'recap'];

/** One line of the lesson outline Ollie announces first. `text` parts are explanations in words. */
export interface PlanItem {
  kind: BlockKind | 'text';
  label: string;
}

/* ------------------------------------------------------------------------------------------------ checking */

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

/** A trimmed string without control characters, or '' when it is not a string. */
function str(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return v
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}
const optStr = (v: unknown, max: number) => str(v, max) || undefined;
function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.find((x) => x === v);

/**
 * Checks one block from the model (or from storage) and returns it cleaned, or null when it cannot be drawn safely.
 * Only the fields listed here survive; strings are cut to size; numbers are kept in range.
 */
export function checkBlock(kind: unknown, props: unknown, id: string): TutorBlock | null {
  if (!isObj(props)) return null;
  const p = props;
  switch (kind) {
    case 'equation': {
      const latex = str(p.latex, 400);
      if (!latex) return null;
      const symbols = Array.isArray(p.symbols)
        ? p.symbols
            .filter(isObj)
            .map((s) => ({
              symbol: str(s.symbol, 40),
              meaning: str(s.meaning, 120),
            }))
            .filter((s) => s.symbol && s.meaning)
            .slice(0, 6)
        : [];
      return {
        id,
        kind,
        latex,
        label: optStr(p.label, 80),
        ...(symbols.length ? { symbols } : {}),
      };
    }
    case 'steps': {
      const steps = (Array.isArray(p.steps) ? p.steps : [])
        .map((s) => (typeof s === 'string' ? { body: str(s, 500) } : isObj(s) ? { title: optStr(s.title, 80), body: str(s.body, 500) } : { body: '' }))
        .filter((s) => s.body)
        .slice(0, 8);
      if (steps.length < 2) return null;
      return { id, kind, title: optStr(p.title, 100), steps };
    }
    case 'quiz': {
      const question = str(p.question, 300);
      const options = (Array.isArray(p.options) ? p.options : [])
        .map((o) => str(o, 160))
        .filter(Boolean)
        .slice(0, 5);
      const answer = typeof p.answer === 'number' ? p.answer : Number(p.answer);
      if (!question || options.length < 2 || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return null;
      if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return null;
      return { id, kind, question, options, answer, why: str(p.why, 400) };
    }
    case 'cards': {
      const cards = (Array.isArray(p.cards) ? p.cards : [])
        .filter(isObj)
        .map((c) => ({ front: str(c.front, 140), back: str(c.back, 400) }))
        .filter((c) => c.front && c.back)
        .slice(0, 5);
      return cards.length ? { id, kind, cards } : null;
    }
    case 'table': {
      const columns = (Array.isArray(p.columns) ? p.columns : []).map((c) => str(c, 40)).slice(0, 5);
      const rows = (Array.isArray(p.rows) ? p.rows : [])
        .filter(Array.isArray)
        .map((r) => (r as unknown[]).slice(0, columns.length).map((c) => str(typeof c === 'number' ? String(c) : c, 120)))
        .filter((r) => r.some(Boolean))
        .slice(0, 10)
        .map((r) => [...r, ...Array(Math.max(0, columns.length - r.length)).fill('')]);
      if (columns.length < 2 || !columns.every(Boolean) || rows.length < 1) return null;
      return { id, kind, columns, rows };
    }
    case 'code': {
      const lang = oneOf(CODE_LANGS, p.lang);
      const source = typeof p.source === 'string' ? p.source.replace(/\r\n/g, '\n').replace(/\s+$/, '').slice(0, 2500) : '';
      if (!lang || !source.trim() || source.split('\n').length > 60) return null;
      return { id, kind, lang, source };
    }
    case 'diagram': {
      const name = oneOf(Object.keys(DIAGRAMS) as DiagramName[], p.name);
      if (!name) return null;
      const parts: readonly string[] = DIAGRAMS[name];
      const notes: Record<string, string> = {};
      if (isObj(p.notes))
        for (const part of parts) {
          const note = str(p.notes[part], 220);
          if (note) notes[part] = note;
        }
      return {
        id,
        kind,
        name,
        title: optStr(p.title, 80),
        ...(Object.keys(notes).length ? { notes } : {}),
      };
    }
    case 'graph': {
      const fn = oneOf(GRAPHS, p.fn);
      if (!fn) return null;
      return {
        id,
        kind,
        fn,
        a: num(p.a, -10, 10, 1),
        b: num(p.b, -20, 20, 0),
        c: num(p.c, -50, 50, 0),
        title: optStr(p.title, 80),
        sliders: p.sliders !== false,
      };
    }
    case 'chart': {
      const type = p.type === 'line' ? 'line' : 'bar';
      const labels = (Array.isArray(p.labels) ? p.labels : []).map((l) => str(typeof l === 'number' ? String(l) : l, 24)).slice(0, 12);
      const values = (Array.isArray(p.values) ? p.values : []).slice(0, labels.length).map((v) => num(v, -1e9, 1e9, NaN));
      if (labels.length < 2 || values.length !== labels.length || values.some((v) => !Number.isFinite(v))) return null;
      return {
        id,
        kind,
        type,
        title: optStr(p.title, 80),
        labels,
        values,
        unit: optStr(p.unit, 16),
      };
    }
    case 'sim': {
      const model = oneOf(Object.keys(SIMULATIONS) as SimulationName[], p.model);
      if (!model) return null;
      const start: Record<string, number> = {};
      if (isObj(p.start))
        for (const key of SIMULATIONS[model] as readonly string[]) {
          const v = Number(p.start[key]);
          if (Number.isFinite(v)) start[key] = v;
        }
      return { id, kind, model, start };
    }
    case 'model3d': {
      const model = oneOf(MODELS_3D, p.model);
      return model ? { id, kind, model, title: optStr(p.title, 80) } : null;
    }
    case 'callout': {
      const tone = oneOf(CALLOUTS, p.tone) ?? 'tip';
      const text = str(p.text, 500);
      return text ? { id, kind, tone, title: optStr(p.title, 80), text } : null;
    }
    case 'terms': {
      const terms = (Array.isArray(p.terms) ? p.terms : [])
        .filter(isObj)
        .map((t) => ({ term: str(t.term, 40), meaning: str(t.meaning, 240) }))
        .filter((t) => t.term && t.meaning)
        .slice(0, 6);
      return terms.length ? { id, kind, terms } : null;
    }
    case 'recap': {
      const points = (Array.isArray(p.points) ? p.points : [])
        .map((x) => (typeof x === 'string' ? { point: str(x, 200), question: '' } : isObj(x) ? { point: str(x.point, 200), question: str(x.question, 160) } : { point: '', question: '' }))
        .filter((x) => x.point)
        .slice(0, 5);
      return points.length >= 2 ? { id, kind, title: optStr(p.title, 80), points } : null;
    }
    default:
      return null;
  }
}

/** Blocks as stored on a message, checked again (storage and the cloud backup are not trusted to be well formed). */
export function checkBlocks(raw: unknown): TutorBlock[] {
  if (!Array.isArray(raw)) return [];
  const out: TutorBlock[] = [];
  for (const b of raw.slice(0, 12)) {
    if (!isObj(b) || typeof b.id !== 'string' || !/^b\d{1,2}$/.test(b.id)) continue;
    const { id, kind, ...props } = b;
    const checked = checkBlock(kind, props, id);
    if (checked) out.push(checked);
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------ text fallbacks */

const DIAGRAM_TITLES: Record<DiagramName, string> = {
  induction: 'Electromagnetic induction',
  transformer: 'A transformer',
  circuit: 'A simple circuit',
  wave: 'A transverse wave',
  atom: 'An atom',
  'animal-cell': 'An animal cell',
  titration: 'Titration set-up',
};

/** The words `blockAsText` adds around what Ollie wrote. English unless the app passes the student's language (src/tutor/words.ts). */
export interface BlockWords {
  quickCheck: string;
  diagramTitle: (name: DiagramName) => string;
  diagram: string;
  part: (part: string) => string;
  graph: string;
  chart: string;
  sim: (model: SimulationName) => string;
  model3d: (model: Model3D, title?: string) => string;
  keyWords: string;
  recap: (n: number) => string;
}
const ENGLISH_WORDS: BlockWords = {
  quickCheck: 'Quick check:',
  diagramTitle: (name) => DIAGRAM_TITLES[name],
  diagram: '(diagram)',
  part: (part) => part,
  graph: 'Graph',
  chart: 'Chart',
  sim: (model) => `(Simulation: ${model.replace('-', ' ')})`,
  model3d: (model, title) => `(3D model: ${title ?? model.replace('-', ' and ')})`,
  keyWords: 'Key words',
  recap: (n) => `Remember these ${n} things`,
};

/** What a block says, in words: used for copy, Listen, revision cards, the chat history sent to Ollie, and as the fallback. */
export function blockAsText(block: TutorBlock, words: BlockWords = ENGLISH_WORDS): string {
  switch (block.kind) {
    case 'equation':
      return [`$$${block.latex}$$`, ...(block.symbols ?? []).map((s) => `- ${s.symbol}: ${s.meaning}`)].join('\n');
    case 'steps':
      return [block.title ? `**${block.title}**` : '', ...block.steps.map((s, i) => `${i + 1}. ${s.title ? `**${s.title}** ` : ''}${s.body}`)].filter(Boolean).join('\n');
    case 'quiz':
      return [`**${words.quickCheck}** ${block.question}`, ...block.options.map((o, i) => `${'ABCDE'[i]}. ${o}`)].join('\n');
    case 'cards':
      return block.cards.map((c) => `- **${c.front}**: ${c.back}`).join('\n');
    case 'table':
      return [`| ${block.columns.join(' | ')} |`, `| ${block.columns.map(() => '---').join(' | ')} |`, ...block.rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
    case 'code':
      return `\`\`\`${block.lang}\n${block.source}\n\`\`\``;
    case 'diagram':
      return [`**${block.title ?? words.diagramTitle(block.name)}** ${words.diagram}`, ...Object.entries(block.notes ?? {}).map(([part, note]) => `- ${words.part(part)}: ${note}`)].join('\n');
    case 'graph':
      return `**${block.title ?? words.graph}**: y = ${graphFormula(block)}`;
    case 'chart':
      return [`**${block.title ?? words.chart}**`, ...block.labels.map((l, i) => `- ${l}: ${block.values[i]}${block.unit ? ` ${block.unit}` : ''}`)].join('\n');
    case 'sim':
      return words.sim(block.model);
    case 'model3d':
      return words.model3d(block.model, block.title);
    case 'callout':
      return `${block.title ? `**${block.title}:** ` : ''}${block.text}`;
    case 'terms':
      return [`**${words.keyWords}**`, ...block.terms.map((t) => `- **${t.term}**: ${t.meaning}`)].join('\n');
    case 'recap':
      return [`**${block.title ?? words.recap(block.points.length)}**`, ...block.points.map((x) => `- ${x.point}`)].join('\n');
  }
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
/** The function behind a graph block, written for reading. */
export function graphFormula(g: { fn: GraphFn; a: number; b: number; c: number }): string {
  const term = (v: number, unit: string, first = false) => {
    if (v === 0) return '';
    const sign = v < 0 ? (first ? '−' : ' − ') : first ? '' : ' + ';
    const size = Math.abs(v);
    return `${sign}${size === 1 && unit ? '' : fmt(size)}${unit}`;
  };
  switch (g.fn) {
    case 'quadratic':
      return term(g.a, 'x²', true) + term(g.b, 'x') + term(g.c, '') || '0';
    case 'linear':
      return term(g.a, 'x', true) + term(g.b, '') || '0';
    case 'sine':
      return `${g.a === 1 ? '' : fmt(g.a)}sin(${g.b === 1 ? '' : fmt(g.b)}x)${term(g.c, '')}`;
    case 'exponential':
      return `${g.a === 1 ? '' : fmt(g.a)}e^(${g.b === 1 ? '' : fmt(g.b)}x)${term(g.c, '')}`;
  }
}

/* ------------------------------------------------------------------------------------------------ the answer text */

/** Where a block sits in the answer text: on a line of its own. */
export const placeholder = (id: string) => `[[ollie:${id}]]`;
const PLACEHOLDER = /\[\[ollie:(b\d{1,2})\]\]/g;

export type Segment = { type: 'text'; text: string } | { type: 'block'; block: TutorBlock };

/** Splits an answer into its text and its blocks, in order. A placeholder whose block is missing is dropped. */
export function segmentsOf(text: string, blocks: TutorBlock[]): Segment[] {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const out: Segment[] = [];
  let at = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    const before = text.slice(at, m.index).replace(/^\s*\n|\n\s*$/g, '');
    if (before.trim()) out.push({ type: 'text', text: before.trim() });
    const block = byId.get(m[1]);
    if (block) out.push({ type: 'block', block });
    at = (m.index ?? 0) + m[0].length;
  }
  const rest = text.slice(at).trim();
  if (rest) out.push({ type: 'text', text: rest });
  return out;
}

/**
 * An answer saved before the app could read every shape of block (key words as a YAML list, say) can still hold the raw
 * tag in its text. Read those now, when it is shown: each new block gets the next free id, and the placeholders already
 * in the text are kept as they are. Nothing changes when there is no closing tag in the text.
 */
export function repairLesson(text: string, blocks: TutorBlock[] | undefined): { text: string; blocks: TutorBlock[] | undefined } {
  if (!/<\s*\/\s*[a-z]/i.test(text)) return { text, blocks };
  const KEEP = '\u2063ollie:';
  const parsed = parseLesson(text.replaceAll('[[ollie:', KEEP), true);
  if (!parsed.blocks.length) return { text, blocks };
  let n = (blocks ?? []).reduce((m, b) => Math.max(m, Number(b.id.slice(1)) || 0), 0);
  const ids = new Map<string, string>();
  const extra = parsed.blocks.map((b) => {
    n += 1;
    ids.set(b.id, `b${n}`);
    return { ...b, id: `b${n}` } as TutorBlock;
  });
  const out = parsed.text.replace(PLACEHOLDER, (_, id: string) => placeholder(ids.get(id) ?? id)).replaceAll(KEEP, '[[ollie:');
  return { text: out, blocks: [...(blocks ?? []), ...extra] };
}

/** The answer as plain Markdown, each block written out in words (copy, Listen, cards, history for Ollie). */
export function answerAsText(text: string, blocks: TutorBlock[] | undefined, words?: BlockWords): string {
  if (!text.includes('[[ollie:')) return text;
  const byId = new Map((blocks ?? []).map((b) => [b.id, b]));
  return text
    .replace(PLACEHOLDER, (_, id: string) => {
      const b = byId.get(id);
      return b ? blockAsText(b, words) : '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* ------------------------------------------------------------------------------------------------ reading the model */

const tryJson = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
};
/** Signs that LaTeX was written with single backslashes and JSON read them as escapes: "\frac" -> form feed + "rac". */
const MISREAD_LATEX = /[\f\b\v]|\t[a-z]|\r[a-z]|\n(?:eq|abla|ot|u\b|e\b|i\b|ewline)/;

/**
 * JSON from the model, forgiving the usual slips: a code fence around it, and LaTeX written with single backslashes
 * (doubled before parsing). Code is read as written, since "\n" followed by a word is a real new line there.
 */
export function parseJsonLoose(body: string, kind?: string): unknown {
  const clean = body
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  const strict = tryJson(clean);
  if (strict !== undefined && (kind === 'code' || !MISREAD_LATEX.test(collectStrings(strict)))) return strict;
  const latexSafe = tryJson(clean.replace(/(?<!\\)\\(?=[a-zA-Z]{2,})/g, '\\\\'));
  return latexSafe ?? strict ?? null;
}

/** Every string inside a parsed value, joined: what the misread-LaTeX check looks at. */
function collectStrings(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(collectStrings).join(' ');
  if (isObj(v)) return Object.values(v).map(collectStrings).join(' ');
  return '';
}

const PLAN_KINDS = new Set<string>([...BLOCK_KINDS, 'text']);
function parsePlan(body: string): PlanItem[] {
  const items: PlanItem[] = [];
  for (const line of body.split('\n')) {
    const [rawKind, ...rest] = line.split('|');
    const kind = rawKind?.trim().toLowerCase();
    const label = str(rest.join('|'), 32);
    if (kind && PLAN_KINDS.has(kind) && label) items.push({ kind: kind as PlanItem['kind'], label });
    if (items.length === 10) break;
  }
  return items;
}

export interface ParsedLesson {
  /** The answer so far, with a placeholder line where each block sits. Only ever grows as more arrives. */
  text: string;
  blocks: TutorBlock[];
  plan: PlanItem[] | null;
  /** Blocks the model wrote that could not be used (shown nowhere; counted for the server log). */
  dropped: number;
}

const OPEN = new RegExp(`<\\s*(plan|block|follow[-_ ]?ups?|${BLOCK_KINDS.join('|')})\\b`, 'gi');

/**
 * What a shorthand tag such as <callout> or <sim> holds, when the model forgets the <block type="…"> form: JSON, JSON
 * without its braces, or "key: value" lines. Null when it is none of these (an HTML lesson's own <table>, say).
 */
/**
 * A block written as a YAML-style list, the way the model sometimes writes key words:
 * `terms:` then `- term: primary coil` / `  meaning: the input coil`. Only that shape: top-level `key: value` lines and
 * one-level lists of scalars or of small `key: value` items. Anything else gives null.
 */
function yamlishBody(body: string, kind: string): Raw | null {
  const scalar = (v: string): unknown => {
    const t = v.trim().replace(/,$/, '').trim();
    const j = /^[[{"0-9-]/.test(t) ? parseJsonLoose(t, kind) : undefined;
    return j ?? t.replace(/^"(.*)"$/s, '$1').replace(/^'(.*)'$/s, '$1');
  };
  const out: Raw = {};
  let listKey: string | null = null;
  let list: unknown[] = [];
  let item: Raw | null = null;
  const closeItem = () => {
    if (item) list.push(item);
    item = null;
  };
  const closeList = () => {
    closeItem();
    if (listKey) out[listKey] = list;
    listKey = null;
    list = [];
  };
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    const dash = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (dash && listKey) {
      closeItem();
      const kv = /^"?([a-z][a-z0-9_]*)"?\s*:\s*(.+)$/i.exec(dash[1]);
      if (kv) item = { [kv[1]]: scalar(kv[2]) };
      else list.push(scalar(dash[1]));
      continue;
    }
    const kv = /^\s*"?([a-z][a-z0-9_]*)"?\s*:\s*(.*)$/i.exec(line);
    if (!kv) return null;
    const [, key, value] = kv;
    // Inside a list item, every `key: value` line belongs to that item (the model does not always indent them).
    if (item && value.trim()) {
      (item as Raw)[key] = scalar(value);
      continue;
    }
    closeList();
    if (value.trim()) out[key] = scalar(value);
    else listKey = key;
  }
  closeList();
  return Object.keys(out).length ? out : null;
}

function shorthandBody(body: string, kind: string): unknown {
  const json = parseJsonLoose(body, kind);
  if (isObj(json)) return json;
  const braced = parseJsonLoose(`{${body}}`, kind);
  if (isObj(braced)) return braced;
  if (/^\s*[-*•]\s/m.test(body)) {
    const listed = yamlishBody(body, kind);
    if (listed) return listed;
  }
  const out: Raw = {};
  let key: string | null = null;
  for (const line of body.split('\n')) {
    const m = /^\s*"?([a-z][a-z0-9_]*)"?\s*:\s*(.*)$/i.exec(line);
    if (m) {
      key = m[1];
      out[key] = m[2].trim();
    } else if (key && line.trim()) out[key] = `${out[key] as string}\n${line.trim()}`;
  }
  for (const [k, v] of Object.entries(out)) {
    const value = (v as string).replace(/,$/, '').trim();
    const parsed = parseJsonLoose(value, kind);
    out[k] = parsed ?? value.replace(/^"(.*)"$/s, '$1');
  }
  return Object.keys(out).length ? out : null;
}
const MAX_BLOCKS = 8;

/**
 * Reads the model's answer, whole or so far. While it is still arriving (`final` false), anything that might be the start
 * of a tag is held back, so the text never shows half a tag and never has to be taken back. Everything from the
 * follow-up block on is left out (the server reads that separately).
 */
export function parseLesson(raw: string, final: boolean): ParsedLesson {
  let text = '';
  const blocks: TutorBlock[] = [];
  let plan: PlanItem[] | null = null;
  let dropped = 0;
  let at = 0;
  for (;;) {
    OPEN.lastIndex = at;
    const open = OPEN.exec(raw);
    if (!open) {
      let tail = raw.slice(at);
      if (!final) {
        // "<blo" at the very end may become a tag: wait for it.
        const lt = tail.lastIndexOf('<');
        if (lt !== -1 && tail.length - lt < 14) tail = tail.slice(0, lt);
      }
      text += tail;
      break;
    }
    text += raw.slice(at, open.index);
    const name = open[1].toLowerCase();
    if (name.startsWith('follow')) break;
    const openEnd = raw.indexOf('>', open.index);
    if (openEnd === -1) break; // The tag is still being written.
    const close = new RegExp(`<\\s*/\\s*${name}\\s*>`, 'i');
    const rest = raw.slice(openEnd + 1);
    const closeMatch = close.exec(rest);
    const shorthand = (BLOCK_KINDS as string[]).includes(name);
    if (shorthand) {
      // <callout>…</callout> and the like: a block only if what is inside reads as one; otherwise it is the answer's own words.
      if (!closeMatch) {
        if (final) text += raw.slice(open.index);
        break;
      }
      const end = openEnd + 1 + closeMatch.index + closeMatch[0].length;
      const id = `b${blocks.length + 1}`;
      const block = blocks.length < MAX_BLOCKS ? checkBlock(name, shorthandBody(rest.slice(0, closeMatch.index), name), id) : null;
      if (block) {
        blocks.push(block);
        text += `\n\n${placeholder(id)}\n\n`;
      } else text += raw.slice(open.index, end);
      at = end;
      continue;
    }
    if (!closeMatch) {
      if (final && name === 'plan') {
        // A finished answer whose plan was never closed: skip the outline lines and keep the rest of the answer.
        const lines = /^(?:[ \t]*(?:[a-z0-9]+[ \t]*\|[^\n]*)?\n)*/i.exec(rest)?.[0] ?? '';
        if (!plan) plan = parsePlan(lines);
        at = openEnd + 1 + lines.length;
        continue;
      }
      if (final && name === 'block') dropped++;
      break; // Still arriving (or, when final, never finished: dropped).
    }
    const body = rest.slice(0, closeMatch.index);
    if (name === 'plan') {
      if (!plan) plan = parsePlan(body);
    } else {
      const type = /type\s*=\s*["']?([a-z0-9-]+)/i.exec(raw.slice(open.index, openEnd))?.[1]?.toLowerCase();
      const id = `b${blocks.length + 1}`;
      const block = blocks.length < MAX_BLOCKS ? checkBlock(type, parseJsonLoose(body, type), id) : null;
      if (block) {
        blocks.push(block);
        text += `\n\n${placeholder(id)}\n\n`;
      } else dropped++;
    }
    at = openEnd + 1 + closeMatch.index + closeMatch[0].length;
  }
  if (final && !blocks.length && !text.trim()) {
    // Last resort, so a finished answer is never lost to a malformed tag: its words, with every tag taken out.
    const cut = raw.search(/<\s*follow/i);
    text = (cut === -1 ? raw : raw.slice(0, cut)).replace(/<\s*plan\b[\s\S]*?<\s*\/\s*plan\s*>/gi, '').replace(/<\/?\s*[a-z][^>]*>/gi, '');
  }
  return {
    text: text.replace(/\n{3,}/g, '\n\n').replace(/^\s+/, ''),
    blocks,
    plan,
    dropped,
  };
}

/* ------------------------------------------------------------------------------------------------ the instructions */

/** Added to Ollie's instructions when the app can draw blocks (`blocks: true` on the request). */
export const BLOCKS_INSTRUCTION = `LESSON BLOCKS. This app can draw rich pieces inside your answer. Use them when they genuinely help understanding; a short factual answer or a quick chat needs none.

Start an explanation or lesson with a plan of its parts, one per line as "kind | label" (label under 24 characters):
<plan>
text | The idea
diagram | The set-up
equation | Faraday's law
quiz | Check yourself
</plan>
Then write the answer in Markdown as usual, and put each block where it belongs, on its own line, as JSON inside a tag:
<block type="KIND">{ ...JSON... }</block>

Kinds and their JSON (only these fields):
- equation: {"latex": "\\\\varepsilon = -N\\\\frac{d\\\\Phi}{dt}", "label": "Faraday's law", "symbols": [{"symbol": "N", "meaning": "number of turns"}]}
- steps: {"title": "Solve x^2 - 5x + 6 = 0", "steps": [{"title": "Name a, b, c", "body": "$a = 1$, $b = -5$, $c = 6$"}, ...]} (2 to 8 steps; a worked example revealed one step at a time)
- quiz: {"question": "...", "options": ["...", "...", "...", "..."], "answer": 1, "why": "one-sentence reason"} (answer is the 0-based index of the right option; 3 or 4 options; one quiz at the end of a lesson)
- cards: {"cards": [{"front": "term or question", "back": "what to remember"}]} (2 to 4 revision cards)
- table: {"columns": ["", "AC", "DC"], "rows": [["Direction", "Reverses", "One way"]]}
- code: {"lang": "python" | "javascript", "source": "for n in range(1, 4):\\n    print(n)"} (short, runnable, uses print for output, no input())
- diagram: {"name": NAME, "title": "...", "notes": {PART: "what this part does here"}} where NAME and its PARTs are one of: ${Object.entries(DIAGRAMS)
  .map(([n, parts]) => `${n} (${parts.join(', ')})`)
  .join('; ')}
- graph: {"fn": "quadratic" | "linear" | "sine" | "exponential", "a": 1, "b": -5, "c": 6, "title": "Where it crosses zero", "sliders": true} (quadratic a x^2 + b x + c; linear a x + b; sine a sin(b x) + c; exponential a e^(b x) + c)
- chart: {"type": "bar" | "line", "title": "...", "labels": ["2019", "2020"], "values": [12, 15], "unit": "%"} (only real, well-known figures; never invent data)
- sim: {"model": "transformer" | "ohms-law" | "pendulum", "start": {...}} (transformer start: np, ns, vp; ohms-law: v, r; pendulum: length in metres)
- model3d: {"model": "transformer" | "magnet-coil", "title": "..."} (a 3D model the student can turn)
- callout: {"tone": "real-life" | "tip" | "mistake", "title": "In real life", "text": "..."}
- terms: {"terms": [{"term": "magnetic flux", "meaning": "how much magnetic field passes through the coil, B × A"}]} (2 to 4 key words of the lesson, right after the first explanation)
- recap: {"points": [{"point": "Only a changing flux induces an e.m.f.", "question": "What must happen to the flux to induce an e.m.f.?"}]} (3 short things to remember, each with a question that it answers; the last block of a full lesson, after the quiz)

Rules:
- Maths inside JSON strings goes between dollar signs like the text ("why": "$V_s = 240 \\\\times 0.2 = 48$ V"); only the equation block's latex field is bare LaTeX.
- Valid JSON only, with every backslash in LaTeX doubled ("\\\\frac"). No \\begin{...} environments anywhere.
- Never repeat in the text what a block already shows: a formula in an equation block is not written again in the text, a worked example in steps is not also written out.
- The plan is for the app: never mention it in the text ("Here is the plan" is wrong). Start the text with the explanation itself.
- Titles and labels are a few words, not formulas.
- A lesson on transformers, Ohm's law or the simple pendulum must include the matching sim block (put it after the explanation and before the quiz): students learn these by moving the sliders. A lesson on a quadratic, straight-line, sine or exponential graph includes a graph block.
- When the student wants to try, experiment or see what happens, and a sim or graph fits, use it.
- A full lesson (the student asked to learn, understand or be taught a topic) has a terms block after the first explanation and ends with a quiz then a recap. A short answer or follow-up needs neither.
- At most 8 blocks per answer. Only use a diagram, sim or model3d from the lists above; if none fits, explain in words. Never write HTML, links or code outside these forms.`;
