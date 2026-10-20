import 'server-only';

import { lang as langParam } from 'next/root-params';

import { getDict } from '@/content';

import { DEFAULT_LANG, isLang, type Lang } from './i18n';

/** The language of the page being rendered (the [lang] root segment; proxy.ts makes sure it is "en" or "fr"). */
export async function currentLang(): Promise<Lang> {
  const l = await langParam();
  return isLang(l) ? l : DEFAULT_LANG;
}

/** The current page's dictionary, for server components: `const { hero } = await dict();` */
export async function dict() {
  return getDict(await currentLang());
}
