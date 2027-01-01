import type { Language } from '@/store/settings';

import { CODE_TOPICS_FR, CPP_LIMITS_FR, EXAMPLES_FR, KEYS_FR, TASKS_FR, TEST_LABELS_FR } from '../fr/code';

import { testLabel } from './challengeCheck';
import { LEVEL_NAME, type Challenge, type ChallengeLevel, type ChallengeTest } from './challenges';
import type { Unsupported } from './cppCheck';
import type { Example } from './examples';
import { getLanguage, type LanguageId } from './languages';

/** The words of BoshPlus Codes in the student's language. The data stays English; its French sits in `fr/code.ts`. */

export const languageName = (id: LanguageId, lang: Language): string => (id === 'web' && lang === 'fr' ? 'Page web' : (getLanguage(id)?.name ?? id));

/** Three or four words on what a language is for, as the computer shows them when its cartridge goes in. */
const NOTE: Record<LanguageId, readonly [string, string]> = {
  python: ['Easy to read', 'Facile à lire'],
  javascript: ['The language of the web', 'Le langage du web'],
  web: ['Your own page', 'Ta propre page'],
  c: ['Close to the machine', 'Proche de la machine'],
  cpp: ['C with more tools', 'Le C, en plus riche'],
  sql: ['Questions for a table', 'Interroger une table'],
};
export const languageNote = (id: LanguageId, lang: Language): string => NOTE[id][lang === 'fr' ? 1 : 0];

const LIMITS_FR: Partial<Record<LanguageId, string>> = {
  c: 'Les bases fonctionnent. Les structs, les fichiers et le reste de la bibliothèque standard ne sont pas disponibles.',
  cpp: 'Les bases fonctionnent. Les classes, struct, string et vector ne sont pas encore disponibles.',
  sql: 'Chaque essai commence avec une base SQLite vide : crée tes tables et ajoute tes lignes dans le même fichier.',
};
/** What a language can't do here, when there is something to know. */
export const languageLimits = (id: LanguageId, lang: Language): string | undefined => (lang === 'fr' ? (LIMITS_FR[id] ?? getLanguage(id)?.limits) : getLanguage(id)?.limits);

export function exampleIn(e: Example, lang: Language): Example {
  const fr = lang === 'fr' ? EXAMPLES_FR[e.id] : undefined;
  return fr ? { ...e, title: fr[0], about: fr[1] } : e;
}

export const codeTopic = (topic: string, lang: Language): string => (lang === 'fr' ? (CODE_TOPICS_FR[topic] ?? topic) : topic);

/** A task in the student's language. One Ollie wrote is already in the language it was asked for in. */
export function challengeIn(c: Challenge, lang: Language): Challenge {
  const fr = lang === 'fr' ? TASKS_FR[c.id] : undefined;
  return { ...c, topic: codeTopic(c.topic, lang), ...(fr ? { title: fr[0], brief: fr[1], hint: fr[2] } : {}) };
}

const LEVEL_FR: Record<ChallengeLevel, string> = { 1: 'Débutant', 2: 'Ça avance', 3: 'Défi' };
export const levelName = (level: ChallengeLevel, lang: Language): string => (lang === 'fr' ? LEVEL_FR[level] : LEVEL_NAME[level]);

/** What one test is called: the code it runs, or a few words. */
export function testName(test: ChallengeTest, lang: Language): string {
  const label = testLabel(test);
  return lang === 'fr' && test.expr === undefined ? (TEST_LABELS_FR[label] ?? label) : label;
}

export const cppProblem = (problem: Unsupported, lang: Language): string => (lang === 'fr' ? (CPP_LIMITS_FR[problem.feature] ?? problem.message) : problem.message);

/** A key above the keyboard, as a screen reader says it. */
export const keyName = (name: string, lang: Language): string => (lang === 'fr' ? (KEYS_FR[name] ?? name) : name);
