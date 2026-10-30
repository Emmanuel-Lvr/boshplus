import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import { images, widgetScenes } from '@/assets';

import type { WidgetPose, WidgetScene } from './snapshot';

/** Bump when Ollie's artwork changes, so the widget picks up the new files. */
const VERSION = 3;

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

/** Bump when the scene pictures change, so the widget picks up the new files. */
const SCENE_VERSION = 1;

/** Puts one of the widget's scene pictures (a size and a scene) in the folder the widget can read, and gives its file URL. */
export async function prepareSceneImage(size: 'small' | 'medium', scene: WidgetScene, directory: string): Promise<string | undefined> {
  try {
    const name = `${size}-${scene}` as keyof typeof widgetScenes;
    const target = new File(directory, `scene-v${SCENE_VERSION}-${name}.jpg`);
    if (target.exists) return target.uri;
    const asset = Asset.fromModule(widgetScenes[name]);
    await asset.downloadAsync();
    if (!asset.localUri) return undefined;
    new File(asset.localUri).copy(target);
    return target.uri;
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not copy a scene for the widget:', error);
    return undefined;
  }
}
