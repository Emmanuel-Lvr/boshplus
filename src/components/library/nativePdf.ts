import type { ComponentType } from 'react';

/** react-native-pdf's view. Native only: the web build gets `nativePdf.web.ts` instead (Metro picks it by platform). */
export function loadNativePdf(): ComponentType<any> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- only loaded where its native code exists
    return (require('react-native-pdf') as { default: ComponentType<any> }).default;
  } catch {
    return null;
  }
}
