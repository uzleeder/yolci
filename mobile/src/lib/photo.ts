/**
 * A document photo from the camera or gallery, made at most 2000 px a side as JPEG (the API takes
 * up to 2048 px and 1.5 MB). Permission is asked only at the moment the driver taps the button.
 */
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export async function pickDocumentPhoto(source: "camera" | "library"): Promise<Blob | null> {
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
  return (await fetch(saved.uri)).blob();
}
