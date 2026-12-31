import type { Language } from '@/store/settings';

import { describeError, type RunError } from './runner';

/** What BoshPlus Codes sends to the tutor. Plain text, so it reads naturally in the chat. */

const MAX_CODE = 3000;

const fence = (language: string, code: string): string => {
  const clipped = code.length > MAX_CODE ? `${code.slice(0, MAX_CODE)}\n... (cut)` : code;
  return `\`\`\`${language}\n${clipped.replace(/\s+$/, '')}\n\`\`\``;
};

export function explainPrompt(languageName: string, code: string, lang: Language = 'en'): string {
  if (lang === 'fr') return `Explique-moi ce code ${languageName} ligne par ligne, comme à un élève qui prépare ses examens :\n\n${fence('', code)}`;
  return `Please explain this ${languageName} code to me line by line, as you would to a GCE student:\n\n${fence('', code)}`;
}

export function errorPrompt(languageName: string, code: string, error: RunError, lang: Language = 'en'): string {
  if (lang === 'fr') return `Mon programme ${languageName} s’est arrêté avec cette erreur :\n\n${describeError(error)}\n\nQue veut-elle dire et où dois-je regarder ? Guide-moi vers la correction sans me donner toute la réponse.\n\nMon code :\n\n${fence('', code)}`;
  return `My ${languageName} program stopped with this error:\n\n${describeError(error)}\n\nWhat does it mean and where should I look? Please guide me to the fix without just giving the whole answer.\n\nMy code:\n\n${fence('', code)}`;
}

export interface FailedTest {
  label: string;
  expected: string;
  got: string;
  problem?: string;
}

/** A coding challenge the student is stuck on: the task, their code and what failed, asking for a nudge, not the answer. */
export function challengePrompt(languageName: string, brief: string, code: string, failed: FailedTest[], lang: Language = 'en'): string {
  const fr = lang === 'fr';
  const shown = failed
    .slice(0, 3)
    .map((f) => {
      if (f.problem) return fr ? `- ${f.label} : ${f.problem}` : `- ${f.label}: ${f.problem}`;
      return fr ? `- ${f.label} : il faudrait ${f.expected}, mon code a affiché ${f.got === '' ? 'rien' : f.got}` : `- ${f.label}: expected ${f.expected}, my code printed ${f.got === '' ? 'nothing' : f.got}`;
    })
    .join('\n');
  if (fr) return `Je travaille sur cet exercice de code en ${languageName} :\n\n${brief}${failed.length > 0 ? `\n\nCes tests n’ont pas réussi :\n${shown}` : ''}\n\nDonne-moi un indice qui me fait avancer, sans écrire toute la réponse à ma place.\n\nMon code pour l’instant :\n\n${fence('', code)}`;
  const results = failed.length > 0 ? `\n\nThese tests did not pass:\n${shown}` : '';
  return `I am working on this ${languageName} coding challenge:\n\n${brief}${results}\n\nPlease give me a hint that moves me forward without writing the whole answer for me.\n\nMy code so far:\n\n${fence('', code)}`;
}
