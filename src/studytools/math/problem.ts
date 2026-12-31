import type { StringKey, Translate } from '@/i18n';

/** What is wrong with a sum, in two short lines: what happened, and what to do. The engine's own message says which case it is. */
const CASES: readonly [RegExp, string][] = [
  [/divide by zero/i, 'zero'],
  [/too large|too long/i, 'big'],
  [/without a matching/i, 'close'],
  [/not closed|needs brackets/i, 'open'],
  [/Two numbers need|between variables/i, 'between'],
  [/ends too soon|needs a number before/i, 'missing'],
  [/variable x/i, 'x'],
  [/needs \d+ value|"," only/i, 'values'],
  [/not a known|Unexpected/i, 'word'],
  [/went wrong|Type an expression/i, 'other'],
];

export function sumProblem(message: string, t: Translate): { title: string; hint: string } {
  // Everything else the engine says is about a value a function cannot take (√ of a negative, tan 90°…).
  const kind = CASES.find(([re]) => re.test(message))?.[1] ?? 'domain';
  return { title: t(`tl.sum.${kind}` as StringKey), hint: t(`tl.sum.${kind}Do` as StringKey) };
}
