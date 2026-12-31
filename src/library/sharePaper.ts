import * as Sharing from 'expo-sharing';

import type { LocalPaper } from './db';
import { libraryManager } from './runtime';

/** Sends a free paper on this phone to another app (to print it, say). A Premium paper stays inside BoshPlus. */
export async function sharePaper(local: LocalPaper): Promise<void> {
  if (local.paper.access !== 'free' || !(await Sharing.isAvailableAsync())) return;
  const m = await libraryManager();
  if (!m.fileExists(local.fileName)) return;
  await Sharing.shareAsync(m.uri(local.fileName), { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: local.paper.title });
}
