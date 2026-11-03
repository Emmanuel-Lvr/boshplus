import { useCallback } from 'react';

import { useSettingsStore, type Language } from '@/store/settings';
import { STRINGS, type StringKey } from './strings';

export type { StringKey } from './strings';

/** A `t`-shaped function. Pure code that builds labels takes one, so it never reads the language itself. */
export type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

/** Looks a string up in a language, filling `{name}` placeholders. Falls back to English. */
export function translate(language: Language, key: StringKey, vars?: Record<string, string | number>): string {
  const text = STRINGS[language][key] ?? STRINGS.en[key];
  return vars ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`)) : text;
}

/** English, whatever the student's language: the default for pure code whose callers have not passed `t` yet. */
export const english: Translate = (key, vars) => translate('en', key, vars);

/** `t('tutor.title')` in the student's chosen language; re-renders when the language changes. */
export function useT() {
  const language = useSettingsStore((s) => s.language);
  return useCallback((key: StringKey, vars?: Record<string, string | number>) => translate(language, key, vars), [language]);
}

/** For code outside React (alerts and the like). */
export const t = (key: StringKey, vars?: Record<string, string | number>) => translate(useSettingsStore.getState().language, key, vars);
