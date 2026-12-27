import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";

// plenty for the backend, which makes its own sizes
const JPEG_QUALITY = 0.85;

/** lets them pick a picture, as a form ready to send, or null if they changed their mind. needs no photo permission. */
export async function pickPicture(square: boolean): Promise<FormData | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: JPEG_QUALITY,
    allowsEditing: square,
    aspect: square ? [1, 1] : undefined,
  });
  if (picked.canceled) return null;
  const form = new FormData();
  form.append("file", new File(picked.assets[0].uri));
  return form;
}
