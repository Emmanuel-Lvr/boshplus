import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import type { WidgetPose } from './snapshot';

/** Ollie's poses and the logo, as the files in `assets/widgets/`. Every `require` is static so Metro bundles them. */
const ASSETS = {
  cheering: require('../../assets/widgets/ollie_cheering.png'),
  studying: require('../../assets/widgets/ollie_studying.png'),
  thinking: require('../../assets/widgets/ollie_thinking.png'),
  celebrating: require('../../assets/widgets/ollie_celebrating.png'),
  sleeping: require('../../assets/widgets/ollie_sleeping.png'),
  encouraging: require('../../assets/widgets/ollie_encouraging.png'),
  streak: require('../../assets/widgets/ollie_streak.png'),
  trophy: require('../../assets/widgets/ollie_trophy.png'),
  peeking: require('../../assets/widgets/ollie_peeking.png'),
  logo: require('../../assets/widgets/boshplus_logo.png'),
} as const;

export type WidgetAsset = WidgetPose | 'logo';

/** Bump when the artwork changes, so the widget picks up the new files. */
const VERSION = 4;

/**
 * Puts one of the widget pictures into the folder the app shares with its widget (the widget cannot read the app's own files), and
 * gives the file's URL. The pictures are the app's own Ollie artwork, resized, not redrawn.
 */
export async function prepareWidgetAsset(asset: WidgetAsset, directory: string): Promise<string | undefined> {
  try {
    const target = new File(directory, `v${VERSION}-${asset}.png`);
    if (target.exists) return target.uri;
    const file = Asset.fromModule(ASSETS[asset]);
    await file.downloadAsync();
    if (!file.localUri) return undefined;
    new File(file.localUri).copy(target);
    return target.uri;
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not copy a picture for the widget:', error);
    return undefined;
  }
}
