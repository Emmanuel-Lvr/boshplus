import type { Challenge, ChallengeTest } from './challenges';
import { describeError, hintFor, type RunError, type RunResult } from './runner';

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

/** The program to run for one test: the student's code, then a line that prints the expression. */
export function programFor(challenge: Challenge, test: ChallengeTest, code: string): { code: string; stdin: string } {
  const text = code.replace(/\s+$/, '');
  if (test.expr === undefined) return { code: text, stdin: test.stdin ?? '' };
  const call = challenge.language === 'python' ? `print(${test.expr})` : `console.log(${test.expr})`;
  return { code: `${text}\n${call}\n`, stdin: test.stdin ?? '' };
}

/** What the function was supposed to be called, for a "your code needs a ..." tip: the name before the first "(" in a test. */
const wantedName = (t: ChallengeTest): string | undefined => (t.expr ? /^([A-Za-z_]\w*)\(/.exec(t.expr)?.[1] : undefined);

function problemFor(challenge: Challenge, test: ChallengeTest, error: RunError): { problem: string; tip?: string } {
  const name = wantedName(test);
  const missing =
    name !== undefined &&
    ((challenge.language === 'python' && error.name === 'NameError' && error.message.includes(`'${name}'`)) ||
      (challenge.language === 'javascript' && error.name === 'ReferenceError' && error.message.includes(name)));
  if (missing) return { problem: `Your code does not define ${name}.`, tip: `The task needs a function called ${name}. Check the spelling and that its line starts with ${challenge.language === 'python' ? 'def' : 'function'}.` };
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
    const result = await run(programFor(challenge, test, code));
    const got = result.lines.filter((l) => l.stream !== 'err').map((l) => l.text).join('\n');
    if (result.ok) {
      outcomes.push({ label: testLabel(test), expected: test.expected, got: normalizeOutput(got), passed: normalizeOutput(got) === normalizeOutput(test.expected) });
    } else {
      // A line number past the end of the student's code belongs to the line that prints the test, which they never see.
      const error = result.error && { ...result.error, line: result.error.line && result.error.line <= codeLines ? result.error.line : undefined };
      const { problem, tip } = error ? problemFor(challenge, test, error) : { problem: 'The program did not finish.', tip: undefined };
      outcomes.push({ label: testLabel(test), expected: test.expected, got: normalizeOutput(got), passed: false, problem, tip });
    }
    if (result.timedOut) {
      stoppedEarly = true;
      break;
    }
  }
  const passed = outcomes.filter((o) => o.passed).length;
  return { outcomes, passed, total: challenge.tests.length, solved: !stoppedEarly && passed === challenge.tests.length, stoppedEarly };
}
