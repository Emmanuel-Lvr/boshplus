import type { Translate } from '@/i18n';

const quoted = (message: string) => /"([^"]+)"/.exec(message)?.[1] ?? '';

/** What is wrong with a formula or an equation, in the student's language and in few words. */
export function chemProblem(message: string, t: Translate): string {
  if (/arrow between|one arrow|Enter an equation/.test(message)) return t('tl.chem.err.arrow');
  if (/Both sides/.test(message)) return t('tl.chem.err.sides');
  if (/"\+" with nothing/.test(message)) return t('tl.chem.err.plus');
  if (/independent way/.test(message)) return t('tl.chem.err.two');
  if (/too large|too complex|larger than|more than \d+ substances/.test(message)) return t('tl.chem.err.large');
  if (/bracket|not closed/.test(message) && !/not after/.test(message)) return t('tl.chem.err.bracket');
  if (/not an element|lower-case/.test(message)) return t('tl.chem.err.symbol', { x: quoted(message) });
  if (/number|dot|multiplier|count after|coefficient/.test(message)) return t('tl.chem.err.number');
  if (/Charges/.test(message)) return t('tl.chem.err.charge');
  if (/not allowed/.test(message)) return t('tl.chem.err.sign', { x: quoted(message) });
  return t('tl.chem.err.other');
}

/** No numbers can balance it: an element is on one side only, or the formulas do not fit together. */
export const cannotBalance = (message: string) => /appears only on|cannot be balanced: no set|cannot take part/.test(message);
