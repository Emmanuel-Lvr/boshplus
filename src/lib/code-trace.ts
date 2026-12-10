import type { OutputLine } from '@/studytools/code/runner';

/**
 * Step-by-step runs of a lesson's Python code. The student's code really runs, in the same sandbox as Run, under
 * Python's own tracer (sys.settrace): before each line it prints a marked line with the line number and the variables
 * in scope. The marked lines become steps; the other lines are the program's own output, in order.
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
    'def _ollie_trace(frame, event, arg):',
    "    if frame.f_code.co_filename != '<lesson>':",
    '        return None',
    "    if event == 'line':",
    '        _ollie_n[0] += 1',
    `        if _ollie_n[0] > ${MAX_STEPS}:`,
    '            _ollie_sys.settrace(None)',
    '            return None',
    "        names = {k: repr(v)[:40] for k, v in frame.f_locals.items() if not k.startswith('_') and not callable(v) and type(v).__name__ != 'module'}",
    `        print('${MARK}' + _ollie_json.dumps({'l': frame.f_lineno, 'f': frame.f_code.co_name, 'v': names}))`,
    '    return _ollie_trace',
    '_ollie_sys.settrace(_ollie_trace)',
    'try:',
    "    exec(compile(_ollie_src, '<lesson>', 'exec'), {'__name__': '__main__'})",
    'finally:',
    '    _ollie_sys.settrace(None)',
  ].join('\n');
}

export interface TraceStep {
  /** The line about to run (1-based), or 0 for "finished". */
  line: number;
  /** The function it is in ("" at the top level). */
  fn: string;
  /** Variables in scope and their values, as Python writes them. */
  vars: [string, string][];
  /** The program's output so far. */
  out: OutputLine[];
}

/** The steps of a traced run, ending with a "finished" step that has all the output. */
export function parseTrace(lines: OutputLine[]): { steps: TraceStep[]; cut: boolean } {
  const steps: TraceStep[] = [];
  const out: OutputLine[] = [];
  for (const line of lines) {
    if (line.stream === 'out' && line.text.startsWith(MARK)) {
      try {
        const data = JSON.parse(line.text.slice(MARK.length)) as { l?: unknown; f?: unknown; v?: unknown };
        const vars = data.v && typeof data.v === 'object' ? Object.entries(data.v as Record<string, unknown>).map(([k, v]) => [k, String(v)] as [string, string]) : [];
        steps.push({ line: typeof data.l === 'number' ? data.l : 0, fn: typeof data.f === 'string' && data.f !== '<module>' ? data.f : '', vars, out: [...out] });
      } catch {
        // A broken mark is skipped.
      }
      continue;
    }
    out.push(line);
  }
  const last = steps.at(-1);
  steps.push({ line: 0, fn: '', vars: last?.vars ?? [], out: [...out] });
  return { steps, cut: steps.length > MAX_STEPS };
}
