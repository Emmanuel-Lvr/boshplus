import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import { PixelRatio, Platform, type HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** A share card is laid out at this size in points and saved at 1080 × 1920, the size of a WhatsApp or Instagram status. */
export const CARD_W = 360;
export const CARD_H = 640;

/** The website a card points to. Printed on the picture, so it stays short. */
export const CARD_SITE = 'boshplus.vercel.app';

/** The browser build has no way to turn a view into a picture, so the share buttons are left out there. */
export const canShareCards = Platform.OS !== 'web';

/** Takes a picture of the card under `ref` and opens the phone's share sheet with it. */
export async function shareCard(ref: RefObject<HostInstance | null>, dialogTitle: string) {
  // iOS reads the size in points and multiplies it by the screen's scale; Android reads it in pixels.
  const unit = Platform.OS === 'ios' ? PixelRatio.get() : 1;
  // A JPEG, a few hundred kB: a PNG of the gradient is over 10 MB, too heavy to send on mobile data.
  const uri = await captureRef(ref, { format: 'jpg', quality: 0.9, width: 1080 / unit, height: 1920 / unit, result: 'tmpfile' });
  await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle });
}

/** Shares a smaller picture laid out at `size` points, saved about 1300 pixels wide. */
export async function sharePicture(ref: RefObject<HostInstance | null>, size: { w: number; h: number }, dialogTitle: string) {
  const unit = Platform.OS === 'ios' ? PixelRatio.get() : 1;
  const uri = await captureRef(ref, { format: 'jpg', quality: 0.92, width: (size.w * 4) / unit, height: (size.h * 4) / unit, result: 'tmpfile' });
  await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle });
}
