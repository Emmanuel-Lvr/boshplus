import type { Dict } from '@/content';

/**
 * True once a store link is set in content/en.ts → site.stores. Client components pass `useDict().site.stores`; this file
 * holds no words, so importing it does not ship the dictionaries (content/index.ts) to the browser.
 */
export const isPublished = (stores: Dict['site']['stores']): boolean => Boolean(stores.appStore || stores.googlePlay);
