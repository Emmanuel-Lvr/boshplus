import type { Metadata } from 'next';

import { LANGS, localize, type Lang } from './i18n';

/** Canonical URL for this language, plus hreflang links to the same page in every language. `path` is the English path. */
export function alternatesFor(lang: Lang, path: string): NonNullable<Metadata['alternates']> {
  return {
    canonical: localize(lang, path),
    languages: { ...Object.fromEntries(LANGS.map((l) => [l, localize(l, path)])), 'x-default': path },
  };
}
