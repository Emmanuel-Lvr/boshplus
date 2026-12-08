/**
 * The site's words, per language: content/en.ts (English, the reference) and content/fr.ts (French).
 * Server components read the current language's dictionary with `dict()` (lib/dict.ts); client components with
 * `useDict()` (components/providers/LangProvider.tsx).
 */
import type { Lang } from '@/lib/i18n';

import { isPublished } from '@/lib/published';

import { en, type Dict } from './en';
import { fr } from './fr';

export type { BlogPost, Dict, Img, LegalDoc, LegalSection, Screen, Subject, Tone } from './en';
export { en };

const DICTS: Record<Lang, Dict> = { en, fr };

export const getDict = (lang: Lang): Dict => DICTS[lang];

/**
 * Language-neutral: true once a store link is set in content/en.ts → site.stores. For server components only; client
 * components use `isPublished(useDict().site.stores)` (lib/published.ts), since importing this module from the browser
 * ships both dictionaries with every page.
 */
export const appIsPublished = isPublished(en.site.stores);

/**
 * The parts of the dictionary that client components read (components/providers/LangProvider.tsx). Only the current
 * language's words are sent to the browser, once per page. Server-only parts (legal text, page meta, the stats labels,
 * which are functions) stay out.
 */
export type ClientDict = Pick<Dict, 'lang' | 'images' | 'site' | 'nav' | 'forms' | 'faq' | 'showcase' | 'subjects' | 'tutor' | 'gamification' | 'ui'> & {
  support: Omit<Dict['support'], 'otherWays'>;
};

export const pickClientDict = (d: Dict): ClientDict => ({
  lang: d.lang,
  images: d.images,
  site: d.site,
  nav: d.nav,
  forms: d.forms,
  faq: d.faq,
  showcase: d.showcase,
  subjects: d.subjects,
  tutor: d.tutor,
  gamification: d.gamification,
  // The ways to give (server-rendered) hold details still to be filled in; the browser never needs them.
  support: Object.fromEntries(Object.entries(d.support).filter(([k]) => k !== 'otherWays')) as ClientDict['support'],
  ui: d.ui,
});
