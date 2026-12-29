import type { Language } from '@/store/settings';

import { inviteLink, withDash } from './code';

/** What a student sends to a friend. Written in the friend's language, whatever language the app is in. */

export const CARD_WORDS: Record<Language, { line: string; days: string }> = {
  en: { line: 'Revise with me', days: '3 days each' },
  fr: { line: 'Révise avec moi', days: '3 jours chacun' },
};

/** The message, with the student's own exam in it. The link is added when it is sent, so it cannot be typed away. */
export function inviteWords(language: Language, exam: string, code: string): string {
  const shown = withDash(code);
  return language === 'fr'
    ? `Je révise pour l’examen ${exam} avec BoshPlus. Inscris-toi avec mon code ${shown} et termine une leçon. On gagne tous les deux 3 jours de Premium.`
    : `I revise for ${exam} with BoshPlus. Sign up with my code ${shown} and finish one lesson. We both get 3 days of Premium.`;
}

export const withLink = (words: string, code: string) => `${words.trim()}\n\n${inviteLink(code)}`;

/** Opens WhatsApp with the message ready; the student still chooses who gets it. */
export const whatsAppUrl = (message: string) => `https://wa.me/?text=${encodeURIComponent(message)}`;
