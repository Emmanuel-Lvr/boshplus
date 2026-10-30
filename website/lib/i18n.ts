/**
 * The site's languages. English lives at the plain URLs (/, /support …) and French under /fr (/fr, /fr/support …).
 * proxy.ts maps both onto the app/[lang] routes, so every page is built once per language.
 */

export const LANGS = ['en', 'fr'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'en';

export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);

/** "/support" → "/fr/support", "/#faq" → "/fr#faq", "/" → "/fr" in French; unchanged in English. Leaves mailto:, https: etc. alone. */
export function localize(lang: Lang, href: string): string {
  if (lang === DEFAULT_LANG || !href.startsWith('/') || href.startsWith('//')) return href;
  if (href === '/') return `/${lang}`;
  if (href.startsWith('/#') || href.startsWith('/?')) return `/${lang}${href.slice(1)}`;
  return `/${lang}${href}`;
}

/**
 * The language a path belongs to, and the path without its language prefix ("/fr/support" → fr, "/support").
 * Also takes the internal "/en/…" route that usePathname() returns while a page is prerendered, so the server and
 * the browser (which sees "/support") get the same answer.
 */
export function splitPath(pathname: string): { lang: Lang; path: string } {
  for (const lang of LANGS) {
    if (pathname === `/${lang}`) return { lang, path: '/' };
    if (pathname.startsWith(`/${lang}/`)) return { lang, path: pathname.slice(lang.length + 1) };
  }
  return { lang: DEFAULT_LANG, path: pathname || '/' };
}

/** Fills `{name}` slots in a string from the dictionary: fill('Hi {name}', { name: 'Ada' }). */
export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

/** BCP 47 tags for <html lang>, Open Graph and hreflang. */
export const HTML_LANG: Record<Lang, string> = { en: 'en', fr: 'fr' };
