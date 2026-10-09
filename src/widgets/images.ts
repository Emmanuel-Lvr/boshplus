import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import { images } from '@/assets';

import type { WidgetPose } from './snapshot';

/** Bump when Ollie's artwork changes, so the widget picks up the new files. */
const VERSION = 1;

/**
 * Puts one of Ollie's existing pictures into the folder the app shares with its widget (the widget cannot read the app's own
 * files), and gives the file's URL. The pictures are the app's own artwork, copied as they are.
 */
export async function prepareOllieImage(pose: WidgetPose, directory: string): Promise<string | undefined> {
  try {
    const target = new File(directory, `ollie-v${VERSION}-${pose}.png`);
    if (target.exists) return target.uri;
    const asset = Asset.fromModule(images[pose]);
    await asset.downloadAsync();
    if (!asset.localUri) return undefined;
    new File(asset.localUri).copy(target);
    return target.uri;
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not copy Ollie for the widget:', error);
    return undefined;
  }
}
