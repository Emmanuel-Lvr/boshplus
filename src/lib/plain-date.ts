import type { Language } from '@/store/settings';

/** Dates in words, the same on every phone (some Android phones have no French names of their own). */

const MONTHS: Record<Language, readonly string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
};
const DAYS: Record<Language, readonly string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  fr: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
};

const parts = (day: string) => day.slice(0, 10).split('-').map(Number) as [number, number, number];
const weekday = (day: string) => {
  const [y, m, d] = parts(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** "1 January", "1er janvier" (`day` is YYYY-MM-DD). */
export function longDate(day: string, language: Language): string {
  const [, m, d] = parts(day);
  return `${language === 'fr' && d === 1 ? '1er' : d} ${MONTHS[language][m - 1]}`;
}

/** "Sunday 11 April", "dimanche 11 avril". */
export const fullDate = (day: string, language: Language) => `${DAYS[language][weekday(day)]} ${longDate(day, language)}`;

/** "Sunday", "dimanche". */
export const dayName = (day: string, language: Language) => DAYS[language][weekday(day)];

/** "Sun", "dim". */
export const shortDay = (day: string, language: Language) => dayName(day, language).slice(0, 3);

export const monthName = (day: string, language: Language) => MONTHS[language][parts(day)[1] - 1];
export const dayNumber = (day: string) => parts(day)[2];
