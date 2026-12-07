import { Asset } from 'expo-asset';
import { Directory, File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Dimensions, PixelRatio } from 'react-native';

import { images, widgetScenes } from '@/assets';

import type { WidgetScene } from './snapshot';

/** Bump when the scene pictures change, so the widget picks up the new files (old copies are deleted). */
const SCENE_VERSION = 2;

type CardSize = 'small' | 'medium';
type Pixels = { width: number; height: number };

/**
 * How big, in pixels, each home-screen card is on a phone of this width (points, portrait) and screen scale. iOS gives a small card
 * about 0.4 and a medium card about 0.85 of the screen's width (148 to 170 points tall); the factors here round slightly UP, so a
 * picture is never stretched, and stop at the biggest card iOS makes (an iPad's).
 */
export function cardPixels(size: CardSize, screenWidth: number, scale: number): Pixels {
  const side = Math.min(176, Math.ceil(screenWidth * 0.42));
  const width = size === 'small' ? side : Math.min(380, Math.ceil(screenWidth * 0.88));
  return { width: Math.round(width * scale), height: Math.round(side * scale) };
}

/**
 * The part of a picture to keep, and the size to shrink it to, so it fills a card exactly: the middle of the picture, cut to the
 * card's shape (what the widget's "fill" would show anyway), then made no bigger than the card (and never bigger than the picture).
 */
export function fitToCard(source: Pixels, card: Pixels): { crop: { originX: number; originY: number; width: number; height: number }; resize: Pixels } {
  const shape = card.width / card.height;
  const width = Math.min(source.width, Math.round(source.height * shape));
  const height = Math.min(source.height, Math.round(source.width / shape));
  const crop = { originX: Math.floor((source.width - width) / 2), originY: Math.floor((source.height - height) / 2), width, height };
  const shrink = Math.min(1, card.width / width);
  return { crop, resize: { width: Math.round(width * shrink), height: Math.round(height * shrink) } };
}

/** This phone's card sizes in pixels. */
function cardsHere(): Record<CardSize, Pixels> {
  const { width, height } = Dimensions.get('screen');
  const portrait = Math.min(width, height);
  const scale = PixelRatio.get();
  return { small: cardPixels('small', portrait, scale), medium: cardPixels('medium', portrait, scale) };
}

const fileName = (name: string, card?: Pixels) => (card ? `scene-v${SCENE_VERSION}-${name}-${card.width}x${card.height}.jpg` : `scene-v${SCENE_VERSION}-${name}.jpg`);

/**
 * The widget only ever needs this version's pictures at this phone's sizes. Older copies (earlier versions, the earlier Ollie poses,
 * another phone's sizes after a backup is restored) are deleted once per launch, so the folder shared with the widget stays small.
 */
let tidied = false;
function tidy(directory: string, cards: Record<CardSize, Pixels>) {
  if (tidied) return;
  tidied = true;
  try {
    const keep = new Set(Object.keys(widgetScenes).flatMap((name) => [fileName(name), fileName(name, cards[name.startsWith('small') ? 'small' : 'medium'])]));
    for (const item of new Directory(directory).list()) {
      if (item instanceof File && /^(ollie|scene)-v\d+-/.test(item.name) && !keep.has(item.name)) item.delete();
    }
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not tidy the widget folder:', error);
  }
}

/**
 * Puts one of the widget's scene pictures (a card size and a scene) in the folder the widget can read, and gives its file URL.
 * The picture is cut and shrunk to the card's exact size on this phone, once: the widget then decodes no more pixels than it shows
 * (a widget has little memory, and iOS refuses to draw a picture much bigger than the widget). If that fails, the full picture is
 * copied as it is, which the widget can still show.
 */
export async function prepareSceneImage(size: CardSize, scene: WidgetScene, directory: string): Promise<string | undefined> {
  try {
    const cards = cardsHere();
    tidy(directory, cards);
    const name = `${size}-${scene}` as keyof typeof widgetScenes;
    const card = cards[size];
    const fitted = new File(directory, fileName(name, card));
    if (fitted.exists) return fitted.uri;
    const asset = Asset.fromModule(widgetScenes[name]);
    await asset.downloadAsync();
    if (!asset.localUri) return undefined;
    try {
      // The picture's own size, from the bundle's notes about it, or else by opening it.
      const source = asset.width && asset.height ? { width: asset.width, height: asset.height } : await ImageManipulator.manipulate(asset.localUri).renderAsync();
      const { crop, resize } = fitToCard({ width: source.width, height: source.height }, card);
      const rendered = await ImageManipulator.manipulate(asset.localUri).crop(crop).resize(resize).renderAsync();
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
      await new File(saved.uri).move(fitted, { overwrite: true });
      return fitted.uri;
    } catch (error) {
      if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not fit a scene to the card, using it as it is:', error);
      const whole = new File(directory, fileName(name));
      if (!whole.exists) await new File(asset.localUri).copy(whole);
      return whole.uri;
    }
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not copy a scene for the widget:', error);
    return undefined;
  }
}

/** Ollie's poses on the Revision, Exam countdown and question widgets. */
export type WidgetMascot = 'reading' | 'exam' | 'thinking';

/** Bump when a pose picture changes. */
const MASCOT_VERSION = 1;
/** Drawn at most about 136 points tall: 3x that is all the widget ever shows. */
const MASCOT_PIXELS = 408;

/**
 * Puts one of Ollie's poses (a transparent PNG, shrunk to what the widget draws) in the folder the widget can read, once, and gives
 * its file URL. Undefined when it could not: the widget then simply leaves Ollie out.
 */
export async function prepareMascotImage(pose: WidgetMascot, directory: string): Promise<string | undefined> {
  try {
    const target = new File(directory, `mascot-v${MASCOT_VERSION}-${pose}.png`);
    if (target.exists) return target.uri;
    const asset = Asset.fromModule(images[pose]);
    await asset.downloadAsync();
    if (!asset.localUri) return undefined;
    const rendered = await ImageManipulator.manipulate(asset.localUri).resize({ height: MASCOT_PIXELS }).renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.PNG });
    await new File(saved.uri).move(target, { overwrite: true });
    return target.uri;
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not copy Ollie for a widget:', error);
    return undefined;
  }
}
