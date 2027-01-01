import type { Challenge, ChallengeTest } from './challenges';
import { prepareCpp, type Unsupported } from './cppCheck';
import { describeError, hintFor, type RunError, type RunResult, type TableResult } from './runner';

/** What one test found, in words a student can act on. */
export interface TestOutcome {
  /** What was run: `is_even(4)`, or `name Amina` for a program that reads its input. */
  label: string;
  expected: string;
  passed: boolean;
  /** What the code printed (empty when it stopped with an error before printing). */
  got: string;
  /** Plain-words description of why it stopped, when it did. */
  problem?: string;
  /** A tip for that problem, when there is one. */
  tip?: string;
  /** The same trouble as data, for a screen that words it in the student's language: the error, the function that is not there, or a feature that can't run here. */
  error?: RunError;
  missing?: string;
  unsupported?: Unsupported;
}

export interface CheckReport {
  outcomes: TestOutcome[];
  passed: number;
  total: number;
  solved: boolean;
  /** Set when the code ran too long, so the remaining tests were not run. */
  stoppedEarly: boolean;
}

/** Compares output ignoring trailing spaces on a line and blank lines at the ends. */
export const normalizeOutput = (text: string): string =>
  text
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '');

export const testLabel = (t: ChallengeTest): string => t.expr ?? t.label ?? 'a run';

/** A result table as plain text: one row a line, columns joined by `|`, NULL for a missing value. */
export const formatTable = (table: TableResult): string => table.rows.map((r) => r.map((v) => (v === null || v === undefined ? 'NULL' : String(v))).join('|')).join('\n');

/** The text a test compares: what was printed, or for SQL the rows of the last table the query returned. */
function outputOf(challenge: Challenge, test: ChallengeTest, result: RunResult): string {
  if (challenge.language === 'sql') {
    const table = (result.tables ?? []).slice(-1)[0];
    const text = table ? formatTable(table) : '';
    // Rows in any order unless the task asks for an order.
    return test.ordered ? text : text.split('\n').sort().join('\n');
  }
  return result.lines.filter((l) => l.stream !== 'err').map((l) => l.text).join('\n');
}

/** The program to run for one test: the student's code, then what prints the answer (or, for SQL, the data goes first). */
export function programFor(challenge: Challenge, test: ChallengeTest, code: string): { code: string; stdin: string } {
  const text = code.replace(/\s+$/, '');
  if (challenge.language === 'sql') return { code: `${test.setup ?? challenge.setup ?? ''}\n${text}\n`, stdin: '' };
  if (test.expr === undefined) return { code: text, stdin: test.stdin ?? '' };
  if (challenge.language === 'cpp') {
    const before = test.before ? `    ${test.before}\n` : '';
    return { code: `${text}\n\nint main() {\n${before}    cout << (${test.expr}) << endl;\n    return 0;\n}\n`, stdin: test.stdin ?? '' };
  }
  const call = challenge.language === 'python' ? `print(${test.expr})` : `console.log(${test.expr})`;
  return { code: `${text}\n${call}\n`, stdin: test.stdin ?? '' };
}

/** What the function was supposed to be called, for a "your code needs a ..." tip: the name before the first "(" in a test. */
const wantedName = (t: ChallengeTest): string | undefined => (t.expr ? /^([A-Za-z_]\w*)\(/.exec(t.expr)?.[1] : undefined);

function problemFor(challenge: Challenge, test: ChallengeTest, error: RunError): { problem: string; tip?: string; missing?: string } {
  const name = wantedName(test);
  const missing =
    name !== undefined &&
    ((challenge.language === 'python' && error.name === 'NameError' && error.message.includes(`'${name}'`)) ||
      (challenge.language === 'javascript' && error.name === 'ReferenceError' && error.message.includes(name)));
  if (missing) return { missing: name, problem: `Your code does not define ${name}.`, tip: `The task needs a function called ${name}. Check the spelling and that its line starts with ${challenge.language === 'python' ? 'def' : 'function'}.` };
  return { problem: describeError(error), tip: hintFor(error, challenge.language) ?? undefined };
}

/**
 * Runs every test of `challenge` against `code`, one run each. `run` is the editor's runner (any function that runs a program
 * and says what it printed). A program that runs too long ends the check: the other tests would only wait the same time.
 */
export async function checkChallenge(
  challenge: Challenge,
  code: string,
  run: (job: { code: string; stdin: string }) => Promise<RunResult>,
  onProgress?: (done: number, total: number) => void,
): Promise<CheckReport> {
  const outcomes: TestOutcome[] = [];
  let stoppedEarly = false;
  const codeLines = code.replace(/\s+$/, '').split('\n').length;
  for (const [i, test] of challenge.tests.entries()) {
    onProgress?.(i, challenge.tests.length);
    let program = programFor(challenge, test, code);
    if (challenge.language === 'cpp') {
      // The same translation the editor applies (new / delete / nullptr), and the same plain-words refusal for what it cannot run.
      const prepared = prepareCpp(program.code);
      if (prepared.problem) {
        outcomes.push({ label: testLabel(test), expected: test.expected, got: '', passed: false, problem: prepared.problem.message, unsupported: prepared.problem });
        continue;
      }
      program = { ...program, code: prepared.code };
    }
    const result = await run(program);
    const got = outputOf(challenge, test, result);
    const expected = challenge.language === 'sql' && !test.ordered ? test.expected.split('\n').sort().join('\n') : test.expected;
    if (result.ok) {
      outcomes.push({ label: testLabel(test), expected: test.expected, got: normalizeOutput(got), passed: normalizeOutput(got) === normalizeOutput(expected) });
    } else {
      // A line number past the end of the student's code belongs to the line that prints the test, which they never see.
      const error = result.error && { ...result.error, line: result.error.line && result.error.line <= codeLines ? result.error.line : undefined };
      const { problem, tip, missing } = error ? problemFor(challenge, test, error) : { problem: 'The program did not finish.', tip: undefined, missing: undefined };
      outcomes.push({ label: testLabel(test), expected: test.expected, got: normalizeOutput(got), passed: false, problem, tip, error: error || undefined, missing });
    }
    if (result.timedOut) {
      stoppedEarly = true;
      break;
    }
  }
  const passed = outcomes.filter((o) => o.passed).length;
  return { outcomes, passed, total: challenge.tests.length, solved: !stoppedEarly && passed === challenge.tests.length, stoppedEarly };
}
