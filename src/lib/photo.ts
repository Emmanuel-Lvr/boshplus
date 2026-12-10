import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type * as ImagePicker from 'expo-image-picker';

/** Photos are shrunk before upload: a phone photo is 3-5 MB, but about 1400 px wide is plenty to read printed or handwritten text. */
const MAX_WIDTH = 1400;

/** A picked or taken photo, made small enough to send and read: a JPEG and its base64. */
export async function preparePhoto(asset: ImagePicker.ImagePickerAsset): Promise<{ uri: string; base64: string }> {
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const rendered = await context.renderAsync();
  const out = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  if (!out.base64) throw new Error('no data');
  return { uri: out.uri, base64: out.base64 };
}
