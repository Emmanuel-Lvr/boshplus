import type { ComponentType } from 'react';

/** There is no native PDF view on the web. */
export function loadNativePdf(): ComponentType<any> | null {
  return null;
}
