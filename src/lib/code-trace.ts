import type { OutputLine } from '@/studytools/code/runner';

/**
 * Step-by-step runs of Python code (a lesson's, or a student's own in slow motion). The code really runs, in the same sandbox as
 * Run, under Python's own tracer (sys.settrace): before each line it prints a marked line with the line number and the variables
 * in scope, and one more when a function gives its answer back. The marked lines become steps; the other lines are the
 * program's own output, in order.
 */

const MARK = '@@ollie-step@@';
/** A loop that never ends still stops being traced here; the program itself runs on to the sandbox's time limit. */
export const MAX_STEPS = 300;

/** The student's code wrapped in the tracer. Its own line numbers are kept (it is compiled on its own as "<lesson>"). */
export function tracedPython(source: string): string {
  return [
    'import sys as _ollie_sys, json as _ollie_json',
    `_ollie_src = ${JSON.stringify(source)}`,
    '_ollie_n = [0]',
    'def _ollie_depth(frame):',
    '    d = 0',
    '    while frame is not None:',
    '        d += 1',
    '        frame = frame.f_back',
    '    return d',
    'def _ollie_trace(frame, event, arg):',
    "    if frame.f_code.co_filename != '<lesson>':",
    '        return None',
    "    if event == 'line' or event == 'return':",
    "        if event == 'line':",
    '            _ollie_n[0] += 1',
    `        if _ollie_n[0] > ${MAX_STEPS}:`,
    '            _ollie_sys.settrace(None)',
    '            return None',
    "        names = {k: repr(v)[:40] for k, v in frame.f_locals.items() if not k.startswith('_') and not callable(v) and type(v).__name__ != 'module'}",
    "        mark = {'l': frame.f_lineno if event == 'line' else 0, 'f': frame.f_code.co_name, 'v': names, 'd': _ollie_depth(frame)}",
    "        if event == 'return':",
    "            mark['r'] = repr(arg)[:40]",
    `        print('${MARK}' + _ollie_json.dumps(mark))`,
    '    return _ollie_trace',
    '_ollie_sys.settrace(_ollie_trace)',
    'try:',
    "    exec(compile(_ollie_src, '<lesson>', 'exec'), {'__name__': '__main__'})",
    'finally:',
    '    _ollie_sys.settrace(None)',
  ].join('\n');
}

export type TraceVars = [name: string, value: string][];

/** A function (or the whole program) that finished: what it gave back, and its variables at that moment. */
export interface TraceReturn {
  depth: number;
  value: string;
  vars: TraceVars;
}

export interface TraceStep {
  /** The line about to run (1-based), or 0 for "finished". */
  line: number;
  /** The function it is in ("" at the top level). */
  fn: string;
  /** Variables in scope and their values, as Python writes them. */
  vars: TraceVars;
  /** The program's output so far. */
  out: OutputLine[];
  /** How many calls deep it is. */
  depth?: number;
  /** What finished right after this line, innermost first. */
  returns?: TraceReturn[];
}

/** The steps of a traced run, ending with a "finished" step that has all the output. */
export function parseTrace(lines: OutputLine[]): { steps: TraceStep[]; cut: boolean } {
  const steps: TraceStep[] = [];
  const out: OutputLine[] = [];
  let final: TraceVars | undefined;
  /** Something printed with no new line yet (`end=" "`): the mark that comes next lands on the same line. */
  let open = '';
  const soFar = (): OutputLine[] => (open === '' ? [...out] : [...out, { stream: 'out', text: open }]);
  for (const line of lines) {
    const at = line.stream === 'out' ? line.text.indexOf(MARK) : -1;
    if (at >= 0) {
      open += line.text.slice(0, at);
      try {
        const data = JSON.parse(line.text.slice(at + MARK.length)) as { l?: unknown; f?: unknown; v?: unknown; d?: unknown; r?: unknown };
        const vars = data.v && typeof data.v === 'object' ? Object.entries(data.v as Record<string, unknown>).map(([k, v]) => [k, String(v)] as [string, string]) : [];
        const depth = typeof data.d === 'number' ? data.d : undefined;
        const last = steps.at(-1);
        if (typeof data.r === 'string') {
          if (data.f === '<module>') final = vars;
          if (last && depth !== undefined) last.returns = [...(last.returns ?? []), { depth, value: data.r, vars }];
        } else steps.push({ line: typeof data.l === 'number' ? data.l : 0, fn: typeof data.f === 'string' && data.f !== '<module>' ? data.f : '', vars, out: soFar(), ...(depth === undefined ? {} : { depth }) });
      } catch {
        // A broken mark is skipped.
      }
      continue;
    }
    out.push(open !== '' && line.stream === 'out' ? { ...line, text: open + line.text } : line);
    if (line.stream === 'out') open = '';
  }
  const last = steps.at(-1);
  steps.push({ line: 0, fn: '', vars: final ?? last?.vars ?? [], out: soFar() });
  return { steps, cut: steps.length > MAX_STEPS };
}
