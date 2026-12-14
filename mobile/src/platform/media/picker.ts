import * as ImagePicker from 'expo-image-picker';

export type PickedImage = {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize?: number;
};

export type PickResult =
  | { status: 'picked'; asset: PickedImage }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string };

function normalizeAsset(asset: ImagePicker.ImagePickerAsset): PickedImage {
  const mimeType = asset.mimeType || 'image/jpeg';
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const fileName = asset.fileName || `lesion-${Date.now()}.${ext}`;
  return {
    uri: asset.uri,
    fileName,
    mimeType,
    fileSize: asset.fileSize ?? undefined,
  };
}

export async function pickFromCamera(): Promise<PickResult> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    return {
      status: 'denied',
      message: 'Chưa có quyền truy cập máy ảnh. Bạn vẫn có thể chọn ảnh từ thư viện.',
    };
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: true,
  });
  if (result.canceled || !result.assets?.[0]) {
    return { status: 'cancelled' };
  }
  return { status: 'picked', asset: normalizeAsset(result.assets[0]) };
}

export async function pickFromLibrary(): Promise<PickResult> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return {
      status: 'denied',
      message: 'Chưa có quyền truy cập thư viện ảnh.',
    };
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: true,
  });
  if (result.canceled || !result.assets?.[0]) {
    return { status: 'cancelled' };
  }
  return { status: 'picked', asset: normalizeAsset(result.assets[0]) };
}
