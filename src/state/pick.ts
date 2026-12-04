import * as ImagePicker from 'expo-image-picker';

/** Opens the photo library for one image. Returns its URI, or null if the user cancelled. */
export async function pickPhotoFromLibrary(): Promise<string | null> {
  // The system photo picker needs no library permission on iOS 14+ / Android 13+.
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: false, quality: 1, selectionLimit: 1 });
  if (res.canceled || !res.assets?.length) return null;
  return res.assets[0].uri;
}

/** Takes one photo with the camera. Returns its URI, or null if cancelled or camera access was denied. */
export async function takePhotoWithCamera(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: 'images', allowsEditing: false, quality: 1 });
  if (res.canceled || !res.assets?.length) return null;
  return res.assets[0].uri;
}
