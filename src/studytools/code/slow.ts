import type { TraceStep, TraceVars } from '@/lib/code-trace';
import type { Translate } from '@/i18n';

/**
 * Slow motion: a traced run turned into pictures to step through. Each one is a line that has just run, the boxes (variables) after
 * it, what has been printed, and one sentence on what happened. Everything shown comes from the real run; only the sentence is
 * worked out here, and a line this file does not understand simply says that Python ran it.
 */

export interface SlowBox {
  name: string;
  value: string;
  /** Put in the box by this very line. */
  fresh: boolean;
}

export interface SlowFrame {
  line: number;
  /** The function it is in ("" at the top level). */
  fn: string;
  boxes: SlowBox[];
  out: string[];
  say: string;
}

const isPlain = (v: string) => /^-?\d+(\.\d+)?$/.test(v) || v === 'True' || v === 'False' || (/^'[^']{0,10}'$/.test(v));

/** An expression with each name swapped for the value in its box (long values such as lists keep their name). */
export function withValues(expr: string, vars: TraceVars): string {
  const values = new Map(vars);
  return expr.replace(/"[^"]*"|'[^']*'|\.?[A-Za-z_]\w*(\s*[([])?/g, (m) => {
    if (/^["'.]/.test(m) || /[([]$/.test(m)) return m;
    const v = values.get(m);
    return v !== undefined && isPlain(v) ? v : m;
  });
}

/** The line without its comment and the spaces around it. */
export const bare = (row: string): string => {
  let quote = '';
  for (let i = 0; i < row.length; i += 1) {
    if (quote) {
      if (row[i] === quote) quote = '';
    } else if (row[i] === '"' || row[i] === "'") quote = row[i];
    else if (row[i] === '#') return row.slice(0, i).trim();
  }
  return row.trim();
};

const indent = (row: string): number => /^\s*/.exec(row)?.[0].replace(/\t/g, '    ').length ?? 0;

interface Moment {
  before: TraceVars;
  after: TraceVars;
  /** What this line printed. */
  printed: string[];
  /** The line that runs next (0 when the program is over). */
  next: number;
  /** The line that ran before it. */
  previous: number;
  /** The function this line has just gone into, if it did. */
  into?: string;
  /** What the function gave back, if this line ended it. */
  gives?: string;
  fn: string;
}

function sentence(rows: string[], line: number, m: Moment, t: Translate): string {
  const src = bare(rows[line - 1] ?? '');
  // Inside means its own block: an `else` in between belongs to the same `if`, but it is the other way.
  const inside = m.next > line && rows.slice(line, m.next).every((r) => bare(r) === '' || indent(r) > indent(rows[line - 1] ?? ''));
  const cameBack = m.previous > line && indent(rows[m.previous - 1] ?? '') > indent(rows[line - 1] ?? '');
  const now = new Map(m.after);
  const was = new Map(m.before);

  if (m.into) return t('tl.code.slow.into', { fn: m.into });
  const def = /^(?:def|class)\s+(\w+)/.exec(src);
  if (def) return t('tl.code.slow.def', { fn: def[1] });
  if (/^return\b/.test(src) && m.fn) return m.gives && m.gives !== 'None' ? t('tl.code.slow.gives', { fn: m.fn, value: m.gives }) : t('tl.code.slow.leaves', { fn: m.fn });

  const loop = /^for\s+(\w+)\s+in\s+.+:$/.exec(src);
  if (loop) {
    const value = now.get(loop[1]);
    if (!inside || value === undefined) return t('tl.code.slow.noMore');
    return t(cameBack ? 'tl.code.slow.again' : 'tl.code.slow.first', { name: loop[1], value });
  }
  const test = /^(while|if|elif)\s+(.+):$/.exec(src);
  if (test) {
    const cond = withValues(test[2], m.before);
    if (test[1] === 'while') return t(inside ? 'tl.code.slow.goRound' : 'tl.code.slow.loopEnds', { cond });
    return t(inside ? 'tl.code.slow.yes' : 'tl.code.slow.no', { cond });
  }
  if (/^print\s*\(/.test(src)) return m.printed.length > 0 && m.printed.some((p) => p.trim() !== '') ? t('tl.code.slow.prints', { text: m.printed.join(' ').trim() }) : t('tl.code.slow.blank');
  if (src === 'break') return t('tl.code.slow.break');
  if (src === 'continue') return t('tl.code.slow.continue');

  const set = /^([A-Za-z_]\w*)\s*(\+|-|\*\*|\*|\/\/|\/|%)?=(?!=)\s*(.+)$/.exec(src);
  if (set) {
    const [, name, op, expr] = set;
    const value = now.get(name);
    if (value !== undefined) {
      const sum = op ? `${was.get(name) ?? name} ${op} ${withValues(expr, m.before)}` : withValues(expr, m.before);
      const worked = /[-+*/%]/.test(sum.replace(/^-/, '').replace(/"[^"]*"|'[^']*'/g, '')) && sum.length <= 34 && sum !== value;
      if (worked) return t('tl.code.slow.becomes', { name, sum, value });
      return t(was.has(name) ? 'tl.code.slow.isNow' : 'tl.code.slow.starts', { name, value });
    }
  }
  const changed = m.after.find(([k, v]) => was.get(k) !== v);
  if (changed) return t('tl.code.slow.isNow', { name: changed[0], value: changed[1] });
  return t('tl.code.slow.ran', { n: line });
}

const boxesOf = (before: TraceVars, after: TraceVars): SlowBox[] => {
  const was = new Map(before);
  return after.map(([name, value]) => ({ name, value, fresh: was.get(name) !== value }));
};

const texts = (step: Pick<TraceStep, 'out'>): string[] => step.out.filter((l) => l.stream === 'out').map((l) => l.text);

/** What `after` has that `before` did not (the last line may have grown rather than a new one started). */
function printedBetween(before: string[], after: string[]): string[] {
  const fresh = after.slice(before.length);
  const last = before.length - 1;
  if (last >= 0 && after[last] !== before[last] && after[last]?.startsWith(before[last])) return [after[last].slice(before[last].length), ...fresh];
  return fresh;
}

export function slowFrames(source: string, traced: TraceStep[], t: Translate): SlowFrame[] {
  const rows = source.split('\n');
  // A list built on one line ([n * 2 for n in ...]) runs in a hidden function of its own: it is one step to a student.
  const steps: TraceStep[] = [];
  for (const step of traced) {
    const kept = steps.at(-1);
    if (!step.fn.startsWith('<')) steps.push({ ...step });
    else if (kept && step.returns) kept.returns = [...(kept.returns ?? []), ...step.returns.filter((r) => r.depth <= (kept.depth ?? 1))];
  }
  const frames: SlowFrame[] = [];
  const waiting: TraceStep[] = [];
  let previous = 0;
  for (let i = 0; i < steps.length - 1; i += 1) {
    const a = steps[i];
    const b = steps[i + 1];
    const depth = a.depth ?? 1;
    const over = b.line === 0;
    const own = a.returns?.find((r) => r.depth === depth);
    const deeper = !over && (b.depth ?? 1) > depth;
    const after = own?.vars ?? (deeper ? a.vars : b.vars);
    const outBefore = texts(a);
    const outAfter = texts(b);
    // The lines that were waiting for a function, and can carry on now that it has given its answer.
    const back: TraceStep[] = [];
    if (own) {
      while (waiting.length > 0 && (over || (waiting[waiting.length - 1].depth ?? 1) >= (b.depth ?? 1))) back.push(waiting.pop() as TraceStep);
    }
    const shown = back.length > 0 ? outBefore : outAfter;
    frames.push({
      line: a.line,
      fn: a.fn,
      boxes: boxesOf(a.vars, after),
      out: shown,
      say: sentence(rows, a.line, { before: a.vars, after, printed: printedBetween(outBefore, shown), next: over || own ? 0 : b.line, previous, into: deeper ? b.fn : undefined, gives: own?.value, fn: a.fn }, t),
    });
    previous = a.line;
    if (deeper) waiting.push(a);
    back.forEach((w, k) => {
      const ended = a.returns?.find((r) => r.depth === (w.depth ?? 1));
      const last = k === back.length - 1;
      const vars = ended?.vars ?? (last ? b.vars : w.vars);
      const out = last ? outAfter : outBefore;
      frames.push({
        line: w.line,
        fn: w.fn,
        boxes: boxesOf(w.vars, vars),
        out,
        say: `${t('tl.code.slow.back', { n: w.line })} ${sentence(rows, w.line, { before: w.vars, after: vars, printed: last ? printedBetween(outBefore, outAfter) : [], next: over || ended ? 0 : b.line, previous: 0, gives: ended?.value, fn: w.fn }, t)}`,
      });
      previous = w.line;
    });
  }
  return frames;
}
