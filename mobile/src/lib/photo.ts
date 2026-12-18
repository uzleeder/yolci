/**
 * A document photo from the camera or gallery, made at most 2000 px a side as JPEG (the API takes
 * up to 2048 px and 1.5 MB). Permission is asked only at the moment the driver taps the button.
 */
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

/**
 * The same photo, but with the file URI kept so a screen can show it before anything is sent.
 *
 * The design has the driver check the picture before it goes anywhere, which only works if
 * picking and uploading are two steps. `pickDocumentPhoto` below is the one-step version the
 * older screen uses, and it is written in terms of this one so there is a single pipeline.
 */
export async function pickDocumentPhotoPreview(source: "camera" | "library"): Promise<{ blob: Blob; uri: string } | null> {
  const permission =
    source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const launch = source === "camera" ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const result = await launch({ mediaTypes: ["images"], quality: 1 });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  let context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > 2000) {
    context = asset.width >= asset.height ? context.resize({ width: 2000 }) : context.resize({ height: 2000 });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return { blob: await (await fetch(saved.uri)).blob(), uri: saved.uri };
}

export async function pickDocumentPhoto(source: "camera" | "library"): Promise<Blob | null> {
  return (await pickDocumentPhotoPreview(source))?.blob ?? null;
}

/** Centre crop before encoding so the preview matches the saved, metadata-free JPEG. */
export async function pickProfilePhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1,
  });
  if (result.canceled) return null;
  const { uri, width, height } = result.assets[0];
  const side = Math.min(width, height);
  const image = await ImageManipulator.manipulate(uri)
    .crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side })
    .resize({ width: 320, height: 320 })
    .renderAsync();
  const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG, base64: true });
  if (!saved.base64) throw new Error("Photo encoding failed");
  return "data:image/jpeg;base64," + saved.base64;
}
